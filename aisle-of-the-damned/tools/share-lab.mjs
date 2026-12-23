// Whole games in one process, a group in one dungeon: a wire of their own with delay, loss and reordering, on a clock of
// their own. For tools/share.test.mjs and tools/share-jobs.test.mjs.
import { after } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { closeChannel } from '../js/online.js';
import { rng } from '../js/rng.js';
after(() => closeChannel?.());

const DT = 1 / 60;
// lab: the clock, the group's channel and the direct lines. net: { loss, delay: [lo, hi], direct: are there direct lines }
export function lab(net = {}) {
  const o = { loss: 0.08, delay: [15, 70], relay: [30, 120], relayLoss: 0.02, direct: true, ...net }, r = rng(99), Q = [], L = { t: 1000, o, players: [], taps: [], cut: new Set() };
  const later = (ms, f) => { Q.push({ at: L.t + ms, f }); };
  const wait = ([a, b]) => a + (b - a) * r();
  const down = (a, b) => L.cut.has(a) || L.cut.has(b);
  L.tick = ms => { L.t += ms; const due = Q.filter(q => q.at <= L.t).sort((a, b) => a.at - b.at); for (const q of due) Q.splice(Q.indexOf(q), 1); for (const q of due) q.f(); };
  const subs = new Map();                 // id -> [f]
  const channel = id => ({ on: (ev, f) => { if (!subs.has(id)) subs.set(id, []); subs.get(id).push(f); },
    send: (ev, p) => { const s = JSON.stringify({ ...p, c: id }); L.taps.forEach(f => f(id, JSON.parse(s), s.length, 'relay')); for (const [k, l] of subs) if (k !== id && !down(k, id) && r() >= o.relayLoss) later(wait(o.relay), () => l.forEach(f => f(JSON.parse(s)))); } });
  L.wire = id => { subs.delete(id); return channel(id); };      // a new group's channel
  L.shout = (id, p) => channel(id).send('dun', p);
  const ends = new Map();
  const direct = me => ({ caller, signal, onData, onState, peer }) => {
    const end = { onData, up: false }; ends.set(me + '>' + peer, end);
    const open = () => { end.up = true; onState(true); };
    if (caller) later(5, () => signal({ sdp: { type: 'offer' } }));
    return {
      signal(d) { if (d.sdp?.type === 'offer') { signal({ sdp: { type: 'answer' } }); open(); } else if (d.sdp) open(); },
      send(s) { L.taps.forEach(f => f(me, JSON.parse(s), s.length, 'direct')); const other = ends.get(peer + '>' + me); if (!down(me, peer) && r() >= o.loss) later(wait(o.delay), () => { if (other?.up) other.onData(s); }); return true; },
      close() { end.up = false; },
    };
  };
  L.join = async (id, name, cls = 'bouncer', level = 12) => {
    const p = { id, name, on: true }; L.players.push(p);
    const G = p.G = createGame({ seed: 5 + L.players.length, share: { now: () => L.t, timers: false, direct: o.direct ? direct(id) : null,
      plug: { me: () => id, channel: () => p.ch, inGroup: x => !p.lonely && L.players.some(q => q.id === x && !q.lonely), name: x => L.players.find(q => q.id === x)?.name } } });
    p.ch = channel(id);
    await G.start({ name, race: 'hearthfolk', cls, ruleset: 'pve' });
    G.char.level = level; G.rebuildHero(); G.hero.hp = G.hero.maxHp;
    return p;
  };
  L.run = (secs, f, stop) => { const n = Math.round(secs * 60); for (let i = 0; i < n; i++) { L.tick(1000 * DT); for (const p of L.players) if (p.on) { f?.(p, p.G); p.G.share.pump(); p.G.step(DT); } if (stop?.()) return (i + 1) / 60; } return stop ? null : secs; };
  return L;
}
export const mon = (G, nid) => G.world.ents.find(e => e.nid === nid && e.alive), living = G => G.world.ents.filter(e => e.kind === 'monster' && e.alive).map(e => e.nid).sort((a, b) => a - b);
export const inRun = G => G.share.players.map(p => p.id).sort().join();
export const at = (G, x, z) => { G.hero.x = x; G.hero.z = z; };
export const heal = G => { G.hero.hp = G.hero.maxHp; };
export const strong = (G, k = 1) => { G.hero.maxHp = 60000; G.hero.hp = 60000; };
export const errs = [], warn = console.warn; console.warn = (...a) => { errs.push(a.join(' ')); warn(...a); };

export async function party(net, n = 2, dungeon = 'dun_root_cellar') {
  const L = lab(net), P = [];
  for (let i = 0; i < n; i++) P.push(await L.join('abc'[i], ['Ann', 'Bob', 'Cat'][i], ['bouncer', 'mender', 'hexer'][i]));
  L.run(0.5); const home = [P[1].G.hero.x, P[1].G.hero.z];
  P[0].G.enter('dungeon', { dungeon }); L.run(6, null, () => P.slice(1).every(p => p.G.share.offers().length));
  for (const p of P.slice(1)) { const off = p.G.share.offers(); assert.equal(off.length, 1, `${p.name} hears of the run`); p.G.share.join(off[0].run); }
  L.run(2.5);
  return { L, P, home, G: P.map(p => p.G) };
}
