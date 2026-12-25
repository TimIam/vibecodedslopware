// The whole server, simulated at 20 ticks a second. It knows who is really cheating;
// the page only ever shows what a moderator could see. Same seed, same players, same crimes.
import { World, B, W, isAir, isOre, rng, TOWN, ARENA, SHAFTS, POSTS, GROUND, MINE_Y } from './world.js';
import { Bag } from './bags.js';
import { NAMES, LOOKS, REPORT, CHATTER, COMPLAIN, FREEZE, WARNED, RIOT } from './cast.js';

export const TPS = 20, DT = 1 / TPS, SHIFT = 480, LEGAL = 5.6, REACH = 3;
export const NP = 8, NM = 5, NE = NP + NM + 1, STRIDE = 8, PHANTOM = NP + NM;
export const CHEATS = { xray: 'X-ray', aura: 'Kill aura', speed: 'Speed' };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class Sim {
  constructor(seed) {
    this.seed = seed >>> 0; this.r = rng(this.seed); this.world = new World(this.seed);
    this.tick = 0; this.t = 0; this.over = false;
    this.rec = new Float32Array((SHIFT + 5) * TPS * NE * STRIDE);
    this.events = []; this.moments = []; this.clips = []; this.edits = []; this.reports = [];
    this.baits = 4; this.phantoms = 5; this.hps = Array.from({ length: NP }, () => [[0, 20]]);
    this.cast(); this.mobs = [];
    for (let k = 0; k < NM; k++) this.mobs.push(this.ent(NP + k, ARENA.x + this.r.range(-4, 4), GROUND + 1, ARENA.z + this.r.range(-4, 4), { mob: true, hp: 12, wander: 0 }));
    this.phantom = this.ent(PHANTOM, 0, -50, 0, { mob: true, hp: 1, active: 0 });
    this.planReports();
    this.record();
  }
  ent(id, x, y, z, o) { return { id, x, y, z, sx: x, sy: y, sz: z, yaw: 0, pitch: 0, swing: 0, hurt: 0, here: 1, cd: 0, ...o }; }

  cast() {
    const r = this.r, names = r.shuffle(NAMES).slice(0, NP), looks = r.shuffle(LOOKS), roles = r.shuffle(['miner', 'miner', 'miner', 'fighter', 'fighter', 'fighter', 'runner', 'runner']);
    // Two to four cheaters. Every trade keeps at least one honest player who looks guilty.
    const pool = r.shuffle(['xray', 'xray', 'aura', 'aura', 'speed']), first = r.pick([2, 3, 3, 4]);
    const want = pool.slice(0, first), trade = { xray: 'miner', aura: 'fighter', speed: 'runner' };
    let shaft = 0, plot = 0, fight = 0; const shafts = r.shuffle([0, 1, 2]);
    this.players = roles.map((role, id) => {
      const p = this.ent(id, TOWN.x + r.range(-4, 4), GROUND + 1, TOWN.z + 3 + r.range(-1, 2), {
        name: names[id], look: looks[id], role, cheat: null, trait: null, online: true, hp: 20, heat: 0, frozen: false, verdict: null, reason: null, kicks: 0, warns: 0,
        ping: r.int(24, 90), basePing: 0, asked: {}, stall: -1, stats: { stone: 0, coal: 0, iron: 0, diamond: 0, swings: 0, hits: 0, kills: 0, deaths: 0, metres: 0 }, on: false, back: 0,
      });
      p.basePing = p.ping;
      if (role === 'miner') p.shaft = shafts[shaft++];
      if (role === 'runner') p.plot = plot++;
      if (role === 'fighter') p.slot = fight++;
      return p;
    });
    for (const c of want) r.pick(this.players.filter(p => p.role === trade[c] && !p.cheat)).cheat = c;
    const honest = role => this.players.filter(p => p.role === role && !p.cheat);
    r.pick(honest('miner')).trait = 'lucky'; r.pick(honest('fighter')).trait = 'pro'; r.pick(honest('runner')).trait = 'laggy';
    for (const p of this.players) {
      if (p.trait === 'laggy') p.basePing = r.int(380, 520);
      if (p.cheat === 'speed' && r.chance(.6)) p.basePing = r.int(130, 210);
      p.main = this.main(p);
    }
    const own = rng(this.seed ^ 0xba65); for (const p of this.players) p.bag = new Bag(p, own, this, this.world.plots[p.plot]);
    this.nephew = r.int(0, NP - 1);
    // The lucky miner's straight-line plan happens to cross a rich seam.
    const l = this.players.find(p => p.trait === 'lucky'), sh = SHAFTS[l.shaft];
    for (let k = 0; k < 14; k++) this.world.addVein(sh.hub.x + sh.d * (5 + k * 4), sh.z + r.pick([-5, -4, 4, 5]));
  }
  main(p) {
    const P = { miner: () => this.miner(p), fighter: () => this.fighter(p), runner: () => this.runner(p) }[p.role]();
    p.resume = null; return P;
  }
  planReports() {
    const r = this.r, list = [], add = (kind, p, real) => list.push({ kind, about: p.id, real });
    for (const p of this.players) {
      if (p.cheat && r.chance(.8)) add(p.cheat, p, true);
      if (p.trait) add({ lucky: 'xray', pro: 'aura', laggy: 'speed' }[p.trait], p, false);
    }
    while (list.length < 8) add('silly', r.pick(this.players), false);
    this.queue = r.shuffle(list).map((q, k) => ({ ...q, at: 8 + k * 34 + r.range(0, 12) }));
    this.queue.push({ nephew: true, at: 70 });
  }

  // ---- what the page listens to
  emit(type, data) { this.events.push({ type, t: this.t, ...data }); }
  say(p, text) { this.emit('chat', { from: p ? p.id : -1, text }); }
  moment(p, kind, t0, t1, extra) { this.moments.push({ pid: p.id, kind, t0, t1, ...extra }); }
  setBlock(x, y, z, v, by = -1) {
    const w = this.world, was = w.get(x, y, z); w.set(x, y, z, v);
    if (v === B.AIR && by >= 0) w.dugBy[w.i(x, y, z)] = by;
    this.edits.push({ t: this.t, x, y, z, v, was, by });
  }

  // ---- time
  step() {
    if (this.over) return;
    this.tick++; this.t = this.tick * DT; const r = this.r;
    for (const p of this.players) {
      p.swing = Math.max(0, p.swing - DT * 4); p.hurt = Math.max(0, p.hurt - DT * 3); p.heat = Math.max(0, p.heat - DT); p.cd -= DT;
      if (!p.online) { if (p.back && this.t >= p.back) this.rejoin(p); continue; }
      if (!p.frozen) {
        const ox = p.x, oz = p.z;
        if (p.dead > 0) { p.dead -= DT; if (p.dead <= 0) this.respawn(p); }
        else if (p.main.next().done) p.main = this.main(p);
        p.stats.metres += p.dead > 0 ? 0 : Math.hypot(p.x - ox, p.z - oz);
      }
      this.net(p);
    }
    for (const m of this.mobs) this.mob(m);
    const g = this.phantom;
    if (g.active > 0) {
      g.active -= DT; const p = this.players[g.near];
      g.x = p.sx - Math.sin(p.yaw) * 1.9; g.z = p.sz - Math.cos(p.yaw) * 1.9; g.y = p.sy; g.yaw = p.yaw;
      if (!p.online) g.active = 0;
      if (g.active <= 0) { g.y = -50; this.emit('phantomEnd', { pid: g.near }); }
      g.sx = g.x; g.sy = g.y; g.sz = g.z;
    }
    while (this.queue.length && this.queue.some(q => q.at <= this.t)) {
      const k = this.queue.findIndex(q => q.at <= this.t), q = this.queue.splice(k, 1)[0];
      if (q.nephew) { this.emit('owner', { text: `hey. ${this.players[this.nephew].name} is my nephew. just so you know. no pressure` }); continue; }
      const a = this.players[q.about]; if (a.verdict === 'ban') continue;
      const by = r.pick(this.players.filter(p => p.online && p !== a)); if (!by) continue;
      const rep = { id: this.reports.length, by: by.id, about: a.id, kind: q.kind, text: r.pick(REPORT[q.kind]).replace('{a}', a.name), t: this.t };
      this.reports.push(rep); this.emit('report', { report: rep });
    }
    if (r.chance(DT / 13)) { const p = r.pick(this.players.filter(p => p.online)); if (p) this.say(p, r.pick(this.t > 120 && this.players.some(q => q.cheat && q.online) && r.chance(.25) ? COMPLAIN : CHATTER)); }
    this.record();
    if (this.t >= SHIFT) this.end();
  }
  end() { if (!this.over) { this.over = true; this.emit('end', {}); } }
  // What the server sees. A laggy player freezes, then lands where they should have been.
  net(p) {
    const r = this.r;
    if (this.tick % 10 === 0) p.ping = Math.round(p.basePing * r.range(.85, 1.2) + (p.stall > 0 ? 300 : 0));
    if (p.trait === 'laggy') {
      if (p.stall > 0) { p.stall -= DT; if (p.stall > 0) return; p.stall = -r.range(.7, 2.6); }
      else { p.stall += DT; if (p.stall >= 0) p.stall = r.range(.5, 1.2); }
    }
    p.sx = p.x; p.sy = p.y; p.sz = p.z;
  }
  record() {
    for (const p of this.players) { const h = this.hps[p.id], v = Math.max(0, p.hp); if (h[h.length - 1][1] !== v) h.push([this.t, v]); }
    let o = this.tick * NE * STRIDE; const R = this.rec;
    for (const e of [...this.players, ...this.mobs, this.phantom]) {
      R[o] = e.sx; R[o + 1] = e.sy; R[o + 2] = e.sz; R[o + 3] = e.yaw; R[o + 4] = e.pitch; R[o + 5] = e.swing; R[o + 6] = e.hurt;
      R[o + 7] = e.id < NP ? (e.online && !(e.dead > 0) ? 1 : 0) : e.id === PHANTOM ? (e.active > 0 ? 1 : 0) : e.dead > 0 ? 0 : 1; o += STRIDE;
    }
  }
  // Hearts as they were. Only fighters ever lose any.
  hpAt(id, t) { const h = this.hps[id]; for (let k = h.length - 1; k >= 0; k--) if (h[k][0] <= t) return h[k][1]; return 20; }
  // Speeds seen over the last few seconds, oldest first, one per quarter second.
  speeds(id, t = this.t, secs = 12) {
    const out = [], end = Math.min(this.tick, Math.round(t * TPS));
    for (let k = secs * 4; k > 0; k--) {
      const a = end - k * 5, b = a + 5; if (a < 0) { out.push(0); continue; }
      const i = (a * NE + id) * STRIDE, j = (b * NE + id) * STRIDE, R = this.rec;
      const d = Math.hypot(R[j] - R[i], R[j + 2] - R[i + 2]) * 4; out.push(R[i + 7] && R[j + 7] && d < 60 ? d : 0);
    }
    return out;
  }

  // ---- body
  spawnAt(p) { p.x = TOWN.x + this.r.range(-4, 4); p.z = TOWN.z + 3 + this.r.range(-1, 2); p.y = GROUND + 1; p.sx = p.x; p.sy = p.y; p.sz = p.z; p.hp = 20; p.on = false; p.main = this.main(p); }
  respawn(p) { p.dead = 0; this.spawnAt(p); }
  rejoin(p) { p.back = 0; p.online = true; this.spawnAt(p); p.heat = 60; this.emit('join', { pid: p.id }); }
  face(e, yaw, rate) { const d = wrap(yaw - e.yaw), m = rate * DT; e.yaw = wrap(e.yaw + Math.max(-m, Math.min(m, d))); return Math.abs(d); }
  *wait(p, secs) { for (let t = 0; t < secs; t += DT) yield; }
  *walk(p, path, speed) {
    if (!path) return;
    const v = () => (typeof speed === 'function' ? speed() : speed) * DT; let left = v();
    for (const q of path) {
      for (;;) {
        const dx = q[0] - p.x, dz = q[2] - p.z, d = Math.hypot(dx, dz);
        if (d <= left) { left -= d; p.x = q[0]; p.z = q[2]; p.y = q[1]; break; }
        this.face(p, Math.atan2(dx, dz), 11); p.pitch *= .8;
        p.x += dx / d * left; p.z += dz / d * left; p.y += (q[1] - p.y) * Math.min(1, left / d * 1.6); yield; left = v();
      }
    }
    yield;
  }
  go(p, x, z) { return this.world.route(p.x, p.z, x, z); }

  // ---- miners
  *miner(p) {
    const r = this.r, w = this.world, sh = SHAFTS[p.shaft];
    yield* this.wait(p, r.range(0, 3));
    yield* this.walk(p, this.go(p, sh.x, sh.z), 5.2);
    yield* this.walk(p, w.stairs(sh, true), 4.4);
    if (p.workAt) yield* this.walk(p, w.tunnelRoute(sh.hub.x, sh.z, ...p.workAt), 4.6);
    const quit = this.t + r.range(150, 230), dir = p.dir || [sh.d, 0]; p.dir = dir;
    let decoy = p.cheat ? r.int(6, 14) : Infinity;
    while (this.t < quit) {
      if (p.cheat && p.heat <= 0 && decoy <= 0) { yield* this.home(p); decoy = r.int(6, 24); p.dir = r.pick(DIRS); }
      else decoy -= yield* this.strip(p);
    }
    const at = [Math.floor(p.x), Math.floor(p.z)]; p.workAt = at;
    yield* this.walk(p, w.tunnelRoute(at[0], at[1], sh.hub.x, sh.z), 4.8);
    yield* this.walk(p, w.stairs(sh, false), 4);
    yield* this.walk(p, this.go(p, TOWN.x + r.int(-3, 3), TOWN.z + 4), 5.2);
    this.say(p, r.pick(['back from the mines', 'my pick is crying', p.stats.diamond > 5 ? `${p.stats.diamond} diamonds lets gooo` : 'so much coal. so little joy']));
    yield* this.wait(p, r.range(6, 12));
  }
  *dig(p, x, y, z, slow = 1) {
    const w = this.world, b = w.get(x, y, z); if (isAir(b)) { if (b === B.TORCH) { this.setBlock(x, y, z, B.AIR); p.bag.add('torch'); } return; }
    const dx = x + .5 - p.x, dz = z + .5 - p.z, yaw = Math.atan2(dx, dz), pitch = Math.atan2(y + .5 - p.y - 1.5, Math.max(.4, Math.hypot(dx, dz)));
    for (let t = 0; t < .42 * slow || Math.abs(wrap(yaw - p.yaw)) > .3; t += DT) { this.face(p, yaw, 9); p.pitch += (pitch - p.pitch) * .3; if (p.swing <= 0) p.swing = 1; yield; }
    const now = w.get(x, y, z); if (isAir(now)) return;
    this.setBlock(x, y, z, B.AIR, p.id); this.emit('break', { pid: p.id, x, y, z, b: now }); p.bag.wear(0); p.bag.add({ [B.COAL]: 'coal', [B.IRON]: 'iron', [B.DIAMOND]: 'diamond' }[now] || 'cobble');
    const vein = now === B.DIAMOND && w.veins.find(v => v.cells.some(c => c[0] === x && c[1] === y && c[2] === z));
    if (vein) vein.cells = vein.cells.filter(c => !(c[0] === x && c[1] === y && c[2] === z));
    if (vein && vein.bait) { this.emit('bait', { pid: p.id }); this.alertClip(p, 'bait'); return; }
    const k = now === B.COAL ? 'coal' : now === B.IRON ? 'iron' : now === B.DIAMOND ? 'diamond' : 'stone'; p.stats[k]++;
  }
  // Step into the next block of tunnel, digging it out if it is solid.
  *advance(p, x, z) {
    yield* this.dig(p, x, MINE_Y + 1, z); yield* this.dig(p, x, MINE_Y, z);
    if (isAir(this.world.get(x, MINE_Y - 1, z))) { this.setBlock(x, MINE_Y - 1, z, B.COBBLE); p.bag.take('cobble'); }
    yield* this.walk(p, [[x + .5, MINE_Y, z + .5]], 4);
    p.sinceTorch = (p.sinceTorch || 0) + 1;
    if (p.sinceTorch > 6) { p.sinceTorch = 0; p.torch = [x, z]; }
    else if (p.torch && (p.torch[0] !== x || p.torch[1] !== z)) { if (this.world.get(p.torch[0], MINE_Y, p.torch[1]) === B.AIR && p.bag.take('torch')) this.setBlock(p.torch[0], MINE_Y, p.torch[1], B.TORCH); p.torch = null; }
  }
  // Take every ore an honest player could see from here.
  *grab(p, only) {
    const w = this.world, cx = Math.floor(p.x), cz = Math.floor(p.z);
    for (let guard = 0; guard < 14; guard++) {
      let hit = null;
      for (let dz = -2; dz <= 2 && !hit; dz++) for (let dx = -2; dx <= 2 && !hit; dx++) for (let y = MINE_Y; y <= MINE_Y + 3 && !hit; y++) {
        const x = cx + dx, z = cz + dz, b = w.get(x, y, z); if (!isOre(b) || (only && b !== only) || Math.abs(dx) + Math.abs(dz) > 2) continue;
        if ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, c, e]) => isAir(w.get(x + a, y + c, z + e)))) hit = [x, y, z];
      }
      if (!hit) return; yield* this.dig(p, ...hit, 1.3);
    }
  }
  inside(x, z) { return x > 3 && z > 3 && x < W - 4 && z < W - 4; }
  // Four blocks of main tunnel, then a seven-block branch on each side.
  *strip(p) {
    let [dx, dz] = p.dir; let x = Math.floor(p.x), z = Math.floor(p.z);
    if (!this.inside(x + dx * 4, z + dz * 4)) { p.dir = this.inside(x - dz * 6, z + dx * 6) ? [-dz, dx] : [dz, -dx]; [dx, dz] = p.dir; }
    for (let k = 0; k < 4; k++) { x += dx; z += dz; if (!this.inside(x, z)) return 4; yield* this.advance(p, x, z); yield* this.grab(p); }
    if (p.cheat) return 4;
    for (const s of [1, -1]) {
      let k = 0;
      for (; k < 7; k++) { const X = x - dz * s * (k + 1), Z = z + dx * s * (k + 1); if (!this.inside(X, Z)) break; yield* this.advance(p, X, Z); yield* this.grab(p); }
      const back = []; for (let j = k - 1; j >= 0; j--) back.push([x - dz * s * j + .5, MINE_Y, z + dx * s * j + .5]);
      yield* this.walk(p, back, 5);
    }
    return 4;
  }
  // X-ray: walk straight through the rock to diamonds nobody could know about.
  *home(p) {
    const w = this.world, r = this.r; let x = Math.floor(p.x), z = Math.floor(p.z), best = null, bd = 1e9;
    for (const v of w.veins) { if (!v.cells.length) continue; const c = v.cells[0], d = Math.abs(c[0] - x) + Math.abs(c[2] - z) - (v.bait ? 9 : 0); if (d < bd) { bd = d; best = v; } }
    if (!best) { yield* this.strip(p); return; }
    const [tx, , tz] = best.cells[0], t0 = this.t; let axis = Math.abs(tx - x) > Math.abs(tz - z) ? 0 : 1, run = 0;
    while (Math.abs(tx - x) + Math.abs(tz - z) > 1) {
      if (p.heat > 0) return;
      const ax = tx - x, az = tz - z;
      if ((axis === 0 && !ax) || (axis === 1 && !az) || (run > 3 && ax && az && r.chance(.3))) { axis = 1 - axis; run = 0; }
      if (axis === 0) x += Math.sign(ax); else z += Math.sign(az); run++;
      yield* this.advance(p, x, z);
      if (r.chance(.12)) yield* this.grab(p); // sometimes remembers to look normal
    }
    for (const c of best.cells.slice()) if (Math.abs(c[0] - x) + Math.abs(c[2] - z) < 4) yield* this.dig(p, ...c, 1.2);
    best.cells = best.cells.filter(c => w.get(...c) === B.DIAMOND && Math.abs(c[0] - x) + Math.abs(c[2] - z) >= 4);
    this.moment(p, 'xray', t0, this.t, { to: [tx, MINE_Y, tz] });
    yield* this.wait(p, r.range(.3, 1.4));
  }

  // ---- fighters
  *fighter(p) {
    const r = this.r; yield* this.wait(p, r.range(0, 4));
    yield* this.walk(p, this.go(p, ARENA.x, ARENA.z - 6), 5.2);
    yield* this.walk(p, [[ARENA.x + p.slot * 2 - 2, GROUND + 1, ARENA.z - 3]], 4.5);
    const quit = this.t + r.range(110, 190); let strafe = 1, sw = 0; p.onT = 0;
    const skill = p.trait === 'pro' ? { turn: 13, acc: .95, cd: .5 } : { turn: 5.5, acc: .7, cd: .62 };
    while (this.t < quit) {
      if (p.cheat) { p.onT -= DT; if (p.onT <= 0) { p.on = !p.on; p.onT = p.on ? r.range(10, 18) : r.range(4, 8); } if (p.heat > 0) p.on = false; }
      if ((sw -= DT) <= 0) { strafe = -strafe; sw = r.range(.7, 2); }
      if (p.on) this.aura(p, strafe); else this.duel(p, skill, strafe);
      this.pen(p); yield;
    }
    p.on = false;
    yield* this.walk(p, [[ARENA.x + .5, GROUND + 1, ARENA.z - 5.5]], 4.5);
    yield* this.walk(p, this.go(p, TOWN.x + r.int(-3, 3), TOWN.z + 4), 5.2);
    if (p.hp < 20) p.bag.take('bread'); p.hp = 20; yield* this.wait(p, r.range(5, 10));
  }
  pen(p) { const dx = p.x - ARENA.x, dz = p.z - ARENA.z, d = Math.hypot(dx, dz); if (d > ARENA.r) { p.x = ARENA.x + dx / d * ARENA.r; p.z = ARENA.z + dz / d * ARENA.r; } }
  inPen(e) { return Math.hypot(e.x - ARENA.x, e.z - ARENA.z) < ARENA.r + .3 && e.y > GROUND; }
  foes(p) { return [...this.mobs.filter(m => !(m.dead > 0)), ...this.players.filter(q => q !== p && q.online && !(q.dead > 0) && !q.frozen && q.role === 'fighter' && this.inPen(q))]; }
  duel(p, k, strafe) {
    const foes = this.foes(p); let q = p.target;
    if (!q || q.dead > 0 || !foes.includes(q) || this.r.chance(DT / 4)) q = p.target = foes.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!q) return;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, off = this.face(p, Math.atan2(dx, dz), k.turn);
    const f = d > 2.5 ? 4.3 : d < 1.5 ? -2.6 : 0, s = strafe * 1.7;
    p.x += (dx / d * f - dz / d * s) * DT; p.z += (dz / d * f + dx / d * s) * DT; p.pitch *= .8;
    if (p.cd <= 0 && off < .4 && d < REACH + .4) { p.cd = k.cd * this.r.range(.85, 1.25); p.swing = 1; p.stats.swings++; if (d < REACH && this.r.chance(k.acc)) this.hit(p, q); }
  }
  // Kill aura: the feet go for a stroll, the client hits whatever comes close, front or back.
  aura(p, strafe) {
    const a = Math.atan2(p.x - ARENA.x, p.z - ARENA.z), want = a + strafe * 1.75 + (Math.hypot(p.x - ARENA.x, p.z - ARENA.z) > 4 ? strafe * .5 : -strafe * .4);
    this.face(p, want, 3.2); p.x += Math.sin(p.yaw) * 3.1 * DT; p.z += Math.cos(p.yaw) * 3.1 * DT; p.pitch *= .8;
    if (p.cd > 0) return;
    const near = q => Math.hypot(q.x - p.x, q.z - p.z) < 3.4; let q = this.phantom.active > 0 && near(this.phantom) ? this.phantom : this.foes(p).filter(near).sort((a, b) => (a.lastBy === p.id ? a.lastT : 0) - (b.lastBy === p.id ? b.lastT : 0))[0];
    if (!q) return;
    p.cd = .4; p.swing = 1; p.stats.swings++; this.hit(p, q);
  }
  hit(p, q) {
    const ang = Math.abs(wrap(Math.atan2(q.sx - p.sx, q.sz - p.sz) - p.yaw));
    p.bag.wear(0); if (q.bag) this.scuff(q);
    p.stats.hits++; q.lastBy = p.id; q.lastT = this.t; q.hurt = 1;
    this.emit('hit', { pid: p.id, q: q.id, ang, x: q.x, y: q.y, z: q.z });
    if (p.on && ang > 1.25) this.moment(p, 'aura', this.t - .2, this.t + .2, { q: q.id, ang });
    if (q === this.phantom) { this.emit('phantom', { pid: p.id }); this.alertClip(p, 'phantom'); this.phantom.active = .01; return; }
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1; q.x += (q.x - p.x) / d * .35; q.z += (q.z - p.z) / d * .35; if (this.inPen(p)) this.pen(q);
    q.hp -= q.mob ? 4 : 2;
    if (q.hp <= 0) { p.stats.kills++; if (q.mob) p.bag.add('mold'); q.dead = q.mob ? 2.5 : 3; q.on = false; if (!q.mob) { q.stats.deaths++; this.emit('kill', { pid: p.id, q: q.id }); if (this.r.chance(.4)) this.say(q, this.r.pick(['ow', 'HOW', 'reported', 'my controller died', 'i was lagging'])); } }
  }
  scuff(q) { for (let k = 37; k < 40; k++) q.bag.wear(k); }
  mob(m) {
    m.swing = Math.max(0, m.swing - DT * 4); m.hurt = Math.max(0, m.hurt - DT * 3); m.cd -= DT;
    if (m.dead > 0) { m.dead -= DT; if (m.dead <= 0) { m.dead = 0; m.hp = 12; m.x = ARENA.x + this.r.range(-5, 5); m.z = ARENA.z + this.r.range(-1, 5); } }
    else {
      const foes = this.players.filter(p => p.online && !(p.dead > 0) && !p.frozen && this.inPen(p)).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)), q = foes[0];
      if (q) {
        const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz) || 1; this.face(m, Math.atan2(dx, dz), 4);
        if (d > 1.4) { m.x += dx / d * 1.7 * DT; m.z += dz / d * 1.7 * DT; } else if (m.cd <= 0) { m.cd = 1.6; m.swing = 1; q.hurt = 1; q.hp -= 1; this.scuff(q); if (q.hp <= 0) { q.dead = 3; q.on = false; q.stats.deaths++; } }
      } else { m.wander -= DT; if (m.wander <= 0) { m.wander = this.r.range(1, 4); m.want = this.r.range(-3, 3); } this.face(m, m.want || 0, 2); m.x += Math.sin(m.yaw) * .6 * DT; m.z += Math.cos(m.yaw) * .6 * DT; }
      for (const o of this.mobs) if (o !== m && !(o.dead > 0)) { const dx = m.x - o.x, dz = m.z - o.z, d = Math.hypot(dx, dz) || 1; if (d < .9) { m.x += dx / d * .03; m.z += dz / d * .03; } }
      this.pen(m);
    }
    m.sx = m.x; m.sy = m.y; m.sz = m.z;
  }

  // ---- couriers
  *runner(p) {
    const r = this.r; yield* this.wait(p, r.range(0, 3)); let last = -1;
    for (let n = 0; ; n++) {
      let k; do k = r.int(0, POSTS.length - 1); while (k === last); last = k;
      yield* this.leg(p, POSTS[k].x, POSTS[k].z); yield* this.poke(p, POSTS[k].x + 1.5, POSTS[k].z + 1.5, r.range(1, 2.4)); p.bag.take('crate');
      if (n % 2) { yield* this.leg(p, TOWN.x + 2, TOWN.z + 4); yield* this.poke(p, TOWN.x + 3.5, TOWN.z + 3.5, r.range(1.5, 3)); while (p.bag.count('crate') < 4) p.bag.add('crate'); }
      else {
        const pl = this.world.plots[p.plot]; if (pl.next >= pl.list.length) continue;
        yield* this.leg(p, pl.x, pl.z + 4);
        for (let j = 0; j < 9 && pl.next < pl.list.length; j++) { const [x, y, z, b] = pl.list[pl.next++], id = p.bag.block(b); p.bag.pick(p.bag.s.findIndex(i => i && i.id === id)); yield* this.poke(p, x + .5, z + .5, .32); this.setBlock(x, y, z, b); p.bag.take(id); this.emit('place', { pid: p.id, x, y, z, b }); }
        p.bag.pick(0);
      }
    }
  }
  *poke(p, x, z, secs) { for (let t = 0; t < secs; t += DT) { this.face(p, Math.atan2(x - p.x, z - p.z), 9); if (p.swing <= 0) p.swing = 1; yield; } }
  *leg(p, x, z) {
    const r = this.r; let fast = p.cheat === 'speed' && r.chance(.78);
    const path = this.go(p, x, z), t0 = this.t; if (!path) { yield; return; }
    let mark = null;
    yield* this.walk(p, path, () => {
      const on = fast && p.heat <= 0;
      if (on && mark === null) mark = this.t;
      if (!on && mark !== null) { if (this.t - mark > .5) this.moment(p, 'speed', mark, this.t, {}); mark = null; }
      return on ? 9 : LEGAL - .15;
    });
    if (mark !== null && this.t - mark > .5) this.moment(p, 'speed', mark, this.t, {});
  }

  // ---- moderator
  // Cheaters go straight for a while once they know someone is watching them.
  spook(p, secs) { p.heat = Math.max(p.heat, secs); }
  bait(id) {
    if (!this.baits) return 'No bait left this shift.';
    const p = this.players[id], w = this.world; if (!p.online) return `${p.name} is offline.`;
    if (p.y > 10) return `${p.name} is not underground. Bait only works in the mine.`;
    const px = Math.floor(p.x), pz = Math.floor(p.z); let best = null, score = 1e9;
    for (let z = pz - 15; z <= pz + 15; z++) for (let x = px - 15; x <= px + 15; x++) {
      const d = Math.abs(x - px) + Math.abs(z - pz); if (d < 8 || d > 17 || !this.inside(x, z)) continue;
      // keep it out of the honest miners' planned tunnels, so taking it always means something
      if (this.players.some(q => { if (q.role !== 'miner' || q.cheat) return false; const s = SHAFTS[q.shaft]; return Math.abs(z - s.z) < 11; })) continue;
      let ok = true; for (let a = -2; a <= 2 && ok; a++) for (let c = -2; c <= 2 && ok; c++) for (let y = MINE_Y; y < MINE_Y + 3; y++) if (isAir(w.get(x + a, y, z + c)) || w.get(x + a, y, z + c) === B.DIAMOND) { ok = false; break; }
      if (ok && d < score) { score = d; best = [x, MINE_Y + 1, z]; }
    }
    if (!best) return 'No untouched rock close enough. Try again when they move.';
    this.setBlock(...best, B.DIAMOND); w.veins.push({ cells: [best], bait: true }); this.baits--; this.emit('baited', { pid: id, at: best }); return null;
  }
  haunt(id) {
    if (!this.phantoms) return 'No phantoms left this shift.';
    if (this.phantom.active > 0) return 'A phantom is already out.';
    const p = this.players[id]; if (!p.online || p.dead > 0) return `${p.name} is not in the world right now.`;
    this.phantoms--; this.phantom.active = 12; this.phantom.near = id; this.emit('haunt', { pid: id }); return null;
  }
  clip(id) { const c = { pid: id, t0: Math.max(0, this.t - 10), t1: this.t, src: 'you' }; this.clips.push(c); this.emit('clip', { pid: id, n: this.clips.filter(k => k.pid === id).length }); return c; }
  alertClip(p, src) { this.clips.push({ pid: p.id, t0: Math.max(0, this.t - 10), t1: this.t + .5, src }); }
  freeze(id) { const p = this.players[id]; if (!p.online || p.frozen) return; p.frozen = true; p.on = false; this.spook(p, 70); this.say(p, this.r.pick(FREEZE)); }
  unfreeze(id) { this.players[id].frozen = false; }
  // Cheaters inflate the one number you can check. Honest players are close, and rude about it.
  ask(id, q) {
    const p = this.players[id], s = p.stats, r = this.r; if (p.asked[q]) return p.asked[q];
    const near = n => Math.max(0, Math.round(n * r.range(.93, 1.07))), lie = n => Math.round((n + 60) * r.range(1.7, 2.4));
    let a;
    if (q === 'work') {
      const stone = p.cheat === 'xray' ? lie(s.stone) : near(s.stone), m = p.cheat === 'speed' ? Math.round(s.metres * .5) : near(s.metres);
      a = p.role === 'miner' ? `mining. i've dug like ${stone} blocks of stone today` : p.role === 'runner' ? `deliveries. i've run about ${m} metres since i logged on` : `the arena. i've got ${p.cheat ? Math.max(0, Math.round(s.kills * .4)) : near(s.kills)} kills, look it up`;
    } else if (q === 'cheat') a = r.pick(p.cheat ? ['no?? i just play a lot', 'never. i would never. what gives it away. i mean no', 'bro im on a school laptop'] : ['no?? i just play a lot', 'are you SERIOUS', 'no but thank you, honestly', 'is this because of the roof thing']);
    else a = r.pick({ lucky: ['i just go in straight lines, i dont know what to tell you'], pro: ['its called aiming. you should try it'], laggy: ['my brother is downloading something. he is always downloading something'] }[p.trait] || (p.cheat ? ['skill', 'good gaming chair', 'i watched a tutorial'] : ['explain WHAT', 'i am mid at this game and you know it']));
    p.asked[q] = a; this.say(p, a); return a;
  }
  judge(id, verdict, reason = null) {
    const p = this.players[id]; if (p.verdict === 'ban') return;
    p.verdict = verdict; p.reason = reason; p.frozen = false; p.judgedAt = this.t;
    this.emit('verdict', { pid: id, verdict, reason });
    if (verdict === 'warn') { p.warns++; this.spook(p, 75); this.say(p, this.r.pick(WARNED)); }
    if (verdict === 'kick') { p.kicks++; p.online = false; p.on = false; p.back = this.t + 25; }
    if (verdict === 'ban') {
      p.online = false; p.back = 0; p.on = false;
      const alive = this.players.filter(q => q.online); if (alive.length) this.say(this.r.pick(alive), this.r.pick(RIOT).replace('{a}', p.name)); if (alive.length > 1) this.say(this.r.pick(alive), this.r.pick(RIOT).replace('{a}', p.name));
    }
  }
  proven(id) { return this.clips.some(c => c.pid === id && this.moments.some(m => m.pid === id && m.t0 <= c.t1 && m.t1 >= c.t0)); }

  results() {
    const rows = this.players.map(p => {
      const v = p.verdict, c = p.cheat, proof = this.proven(p.id); let pts = 0, note;
      if (c) {
        if (v === 'ban') { pts = 60 + (p.reason === c ? 20 : 0) + (proof ? 40 : 0); note = p.reason !== c ? 'Right player, wrong cheat.' : proof ? 'Caught, with proof.' : 'Right call, but nothing in the file. Their appeal got awkward.'; }
        else if (v === 'kick') { pts = 20; note = 'Kicked. They came straight back.'; }
        else if (v === 'warn') { pts = 5; note = 'Warned. They laughed, then kept going.'; }
        else if (v === 'clear') { pts = -50; note = 'You cleared a cheater.'; }
        else { pts = -30; note = 'Got away with it.'; }
      } else if (v === 'ban') { pts = -90; note = 'Innocent. Their friends have written a very long post.'; }
      else if (v === 'kick') { pts = -30; note = 'Innocent, and kicked for it.'; }
      else if (v === 'warn') { pts = -10; note = 'Innocent, and warned for it.'; }
      else if (v === 'clear') { pts = 20; note = p.trait ? 'Cleared, though it looked bad.' : 'Correctly cleared.'; }
      else { pts = 5; note = 'Innocent, and left alone.'; }
      return { p, pts, note, proof, truth: c ? CHEATS[c] : { lucky: 'Honest, just lucky', pro: 'Honest, just good', laggy: 'Honest, terrible internet' }[p.trait] || 'Honest' };
    });
    const g = this.players.filter(p => p.cheat).length, max = g * 120 + (NP - g) * 20, score = rows.reduce((s, r) => s + r.pts, 0), k = score / max;
    const grade = k >= .97 ? 'S' : k >= .8 ? 'A' : k >= .6 ? 'B' : k >= .38 ? 'C' : k >= .1 ? 'D' : 'F';
    const n = this.players[this.nephew];
    const owner = n.verdict === 'ban' ? (n.cheat ? `You banned the owner's nephew. He was cheating. Thanksgiving will be quiet.` : `You banned the owner's innocent nephew. The owner would like a word.`) : n.cheat ? `The owner's nephew was cheating the whole time. The owner says "kids, huh".` : `The owner's nephew had a lovely time.`;
    return { rows, score, max, grade, owner, cheaters: g, caught: rows.filter(r => r.p.cheat && r.p.verdict === 'ban').length };
  }
  // The clip to show for each player once the shift is over.
  best(id) {
    const p = this.players[id], ms = this.moments.filter(m => m.pid === id);
    if (ms.length) { const m = p.cheat === 'aura' ? ms.reduce((a, b) => b.ang > a.ang ? b : a) : p.cheat === 'speed' ? ms.reduce((a, b) => b.t1 - b.t0 > a.t1 - a.t0 ? b : a) : ms.reduce((a, b) => Math.abs(b.t1 - b.t0 - 11) < Math.abs(a.t1 - a.t0 - 11) ? b : a); return p.cheat === 'aura' ? { t0: Math.max(0, m.t0 - 4), t1: m.t1 + 3, m } : { t0: Math.max(0, m.t0 - 1), t1: Math.min(this.t, Math.min(m.t1, m.t0 + 16) + 1), m }; }
    const hits = this.events.filter(e => (e.type === 'hit' || (e.type === 'break' && e.b === B.DIAMOND)) && e.pid === id), t = hits.length ? hits[Math.floor(hits.length / 2)].t : p.role === 'runner' ? 30 : 60;
    return { t0: Math.max(0, Math.min(t, this.t) - 7), t1: Math.min(this.t, t + 3), m: null };
  }
}
