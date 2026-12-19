// The table host: runs one table's game. On a table against the computer it runs in your page;
// online it runs in the page of whoever has been at the table longest, and everyone else just
// draws the state it sends. No DOM: runs under Node for tests.
import { newTable, fillBots, seatHuman, removeSeat, anteIfNeeded, applyResult, nextTurn, drawLetter, say, pickBot, SEATS } from './rules.js';
import { simulate } from './physics.js';

export class TableHost {
  // send(kind, data, to) delivers to everyone at the table, this page included.
  constructor(t, send, { now = () => Date.now(), rand = Math.random, botDelay = [900, 1900], humanTimeout = 30000, fast = false } = {}) {
    this.t = t; this.send = send; this.now = now; this.rand = rand;
    this.botDelay = botDelay; this.humanTimeout = humanTimeout; this.fast = fast;
    this.pending = []; this.spinEnd = 0; this.waitUntil = 0; this.botAt = 0; this.deadline = 0;
    if (t.phase === 'spinning') { this.spinEnd = now() + 2500; }
    fillBots(t, rand);
  }
  static create(stake, code, send, opts) { return new TableHost(newTable(stake, code), send, opts); }

  push() { this.t.rev++; this.send('state', this.t); }

  onMsg(from, k, d) {
    const t = this.t, seat = t.seats.findIndex(s => s && s.id === from);
    if (k === 'hello') this.send('state', t, from);
    else if (k === 'sit') { if (seat < 0 && !this.pending.some(p => p.id === from)) this.pending.push({ id: from, name: String(d.name || 'Guest').slice(0, 16), stack: Math.max(0, Math.floor(d.stack || 0)), skin: d.skin, pub: d.pub }); }
    else if (k === 'spin') { if (t.phase === 'turn' && seat >= 0 && seat === t.turn && t.await === seat) this.doSpin(Number(d.power) || 0); }
    else if (k === 'rebuy') { if (seat >= 0 && t.seats[seat].out) { t.seats[seat].stack = Math.max(0, Math.floor(d.stack || 0)); t.seats[seat].out = t.seats[seat].stack <= 0; say(t, `${t.seats[seat].name} buys back in for ${t.seats[seat].stack}.`, 'join'); this.push(); } }
    else if (k === 'skin') { if (seat >= 0) { t.seats[seat].skin = String(d.skin || 'maple'); this.push(); } }
    else if (k === 'leave') { if (seat >= 0) this.leave(from); }
  }

  leave(id) {
    const t = this.t, i = t.seats.findIndex(s => s && s.id === id);
    this.pending = this.pending.filter(p => p.id !== id);
    if (i < 0) return;
    const wasTurn = i === t.turn;
    removeSeat(t, id, this.rand);
    if (wasTurn && t.phase === 'turn') { t.await = -1; this.botAt = 0; this.deadline = 0; }
    this.push();
  }
  // Presence changed: drop seats of humans who are gone.
  members(ids) {
    for (const s of this.t.seats) if (s && !s.bot && !ids.includes(s.id)) this.leave(s.id);
  }

  tick() {
    const t = this.t, now = this.now();
    if (t.phase === 'spinning') { if (now >= this.spinEnd) this.resolve(); return; }
    if (now < this.waitUntil) return;
    let changed = false;
    if (this.pending.length) {
      for (const p of this.pending.splice(0)) { if (seatHuman(t, p) >= 0) changed = true; }
    }
    // Bots who went broke get up; a fresh one sits down.
    for (let i = 0; i < SEATS; i++) {
      const s = t.seats[i];
      if (s && s.bot && s.out) { say(t, `${s.name} heads home with empty pockets.`); t.seats[i] = pickBot(t, this.rand); say(t, `${t.seats[i].name} pulls up a chair.`, 'join'); changed = true; }
    }
    const live = t.seats.filter(s => s && !s.out && s.stack > 0).length;
    if (live < 2) { if (changed) this.push(); this.waitUntil = now + 1000; return; }
    const paid = anteIfNeeded(t);
    if (paid) { this.push(); this.waitUntil = now + (this.fast ? 0 : 1100); return; }
    const cur = t.seats[t.turn];
    if (!cur || cur.out || cur.stack <= 0) { nextTurn(t); t.await = -1; changed = true; }
    if (t.await !== t.turn) {
      t.await = t.turn;
      const s = t.seats[t.turn];
      this.botAt = s.bot ? now + (this.fast ? 0 : this.botDelay[0] + this.rand() * (this.botDelay[1] - this.botDelay[0])) : 0;
      this.deadline = s.bot ? 0 : now + this.humanTimeout;
      changed = true;
    }
    if (changed) this.push();
    const s = t.seats[t.turn];
    if (s.bot && now >= this.botAt) this.doSpin(0.25 + this.rand() * 0.75);
    else if (!s.bot && now >= this.deadline) { say(t, `${s.name} took too long; Bubbe spins for them.`); this.doSpin(0.3 + this.rand() * 0.4); }
  }

  doSpin(power) {
    const t = this.t, now = this.now();
    const seed = Math.floor(this.rand() * 2 ** 31) || 1, letter = drawLetter();
    const p = Math.max(0, Math.min(1, power));
    const sim = this.fast ? { duration: 0 } : simulate(seed, p);
    t.spin = { id: (t.spin ? t.spin.id : 0) + 1, seat: t.turn, seed, power: p, letter, skin: t.seats[t.turn].skin };
    t.phase = 'spinning'; t.await = -1;
    this.spinEnd = now + sim.duration * 1000 + (this.fast ? 0 : 900);
    this.send('spin', t.spin);
    this.push();
  }

  resolve() {
    const t = this.t, sp = t.spin;
    const moved = applyResult(t, sp.seat, sp.letter);
    t.last = { id: sp.id, seat: sp.seat, letter: sp.letter, moved };
    t.phase = 'turn';
    nextTurn(t);
    t.await = -1;
    this.waitUntil = this.now() + (this.fast ? 0 : 1500);
    this.push();
  }
}
