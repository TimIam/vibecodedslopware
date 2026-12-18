import { makeRound } from './arena.js';

// Both peers are on the same versioned channel. Send the fighter schema once
// in the application instead of twice in every frame. The host retains full precision.
const fields = Object.keys(makeRound(1, false).p[0]);
const round = (n) => Math.round(n * 10000) / 10000;
function roundDeep(value) {
  if (typeof value === 'number') return round(value);
  if (Array.isArray(value)) return value.map(roundDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = roundDeep(v);
    return out;
  }
  return value;
}
function field(p, k) {
  const value = p[k];
  if (typeof value === 'number') return round(value);
  // Preserve the fracture threshold even when rounding accumulated stress.
  if (k === 'bones' && value) return value.map((v) => (v === 100 ? v : Math.floor(v * 100) / 100));
  if (Array.isArray(value)) return value.map(round);
  if (value && typeof value === 'object') return roundDeep(value);
  return value;
}
export function packState(g) {
  return [
    g.boutId,
    g.round,
    round(g.time),
    g.winner,
    g.event ? roundDeep(g.event) : null,
    g.serial,
    g.score,
    g.inputAck,
    g.p.map((p) => fields.map((k) => field(p, k))),
    Array.isArray(g.loot) ? g.loot.map(roundDeep) : g.loot
  ];
}
export function unpackState(data) {
  if (!Array.isArray(data) || data.length !== 10) return null;
  const [boutId, round, time, winner, event, serial, score, inputAck, players, loot] = data;
  if (
    !Array.isArray(players) ||
    players.length !== 2 ||
    !players.every((p) => Array.isArray(p) && p.length === fields.length)
  )
    return null;
  return {
    boutId,
    round,
    time,
    winner,
    event,
    serial,
    score,
    inputAck,
    loot,
    solo: false,
    scouting: false,
    p: players.map((row) => Object.fromEntries(fields.map((key, i) => [key, row[i]])))
  };
}
