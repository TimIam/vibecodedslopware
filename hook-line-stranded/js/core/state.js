// The save file and every rule that changes it. Nothing else writes state.data directly (sea/ may write
// data.modules, data.materials and data.boat; tournament may write data.trophies, data.flags.tournament and
// data.flags.ending).
import { GEAR, GEAR_BY_ID, START_GEAR } from '../data/gear.js';
import { ISLANDS, ISLAND_BY_ID } from '../data/islands.js';
import { FISH_BY_ID } from '../data/fish.js';
import { clamp } from './util.js';

const KEY = 'hook-line-stranded-v1';
const fresh = () => ({
  v: 1, money: 0, island: 'castaway', phase: 1, unlocked: ['castaway'],
  owned: [...Object.values(START_GEAR)], equipped: { ...START_GEAR },
  cooler: [], log: {}, hunger: 100,
  materials: { wood: 0, metal: 0, cloth: 0, plastic: 0 }, modules: [], trophies: [], boat: null,
  stats: { casts: 0, catches: 0, junk: 0, biggest: 0, earned: 0, time: 0 }, flags: {},
  settings: { volume: 0.8, music: 0.6, quality: 'high', sens: 1 },
});

export function createState(events, { persist = true } = {}) {
  let data = fresh();
  if (persist) try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.v === 1) data = { ...fresh(), ...s, settings: { ...fresh().settings, ...s.settings }, materials: { ...fresh().materials, ...s.materials }, stats: { ...fresh().stats, ...s.stats } };
  } catch { /* first visit or blocked storage */ }
  let saveT = 0;
  const api = {
    get data() { return data; },
    get hasSave() { return data.stats.casts > 0 || data.money > 0; },
    save() { if (persist) try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* full or blocked */ } },
    reset() { const settings = data.settings; data = fresh(); data.settings = settings; api.save(); events.emit('reset'); events.emit('money', { delta: 0 }); events.emit('inventory'); events.emit('gear'); },
    earn(n) { data.money += Math.round(n); if (n > 0) data.stats.earned += Math.round(n); events.emit('money', { delta: n }); api.save(); },
    spend(n) { if (data.money < n) return false; data.money -= Math.round(n); events.emit('money', { delta: -n }); api.save(); return true; },

    owns: id => data.owned.includes(id),
    gear: kind => GEAR_BY_ID[data.equipped[kind]],
    equip(id) { const g = GEAR_BY_ID[id]; if (!g || !data.owned.includes(id)) return false; data.equipped[g.kind] = id; events.emit('gear'); api.save(); return true; },
    buyGear(id) {
      const g = GEAR_BY_ID[id];
      if (!g) return { ok: false, reason: 'No such thing' };
      if (data.owned.includes(id)) return { ok: false, reason: 'Already yours' };
      if (!api.spend(g.price)) return { ok: false, reason: 'Not enough money' };
      data.owned.push(id); api.equip(id); events.emit('sfx', { name: 'buy' }); return { ok: true };
    },
    // what still stands between the player and the boat off this island
    passageStatus(islandId = data.island) {
      const isl = ISLAND_BY_ID[islandId];
      if (!isl) return null;
      const needs = GEAR.filter(g => g.at === isl.index && g.best);
      const missing = needs.filter(g => !data.owned.includes(g.id));
      const done = data.unlocked.includes(isl.passage.to);
      return { ...isl.passage, needs, missing, done, affordable: data.money >= isl.passage.price, ready: !missing.length && data.money >= isl.passage.price };
    },
    buyPassage() {
      const p = api.passageStatus();
      if (!p) return { ok: false, reason: 'Nowhere to go' };
      if (!p.done) {
        if (p.missing.length) return { ok: false, reason: 'Buy the best rod, reel and bait here first' };
        if (!api.spend(p.price)) return { ok: false, reason: 'Not enough money' };
        data.unlocked.push(p.to);
        if (p.to === 'open') { data.phase = 2; data.boat = 'raft'; }
      }
      api.save(); events.emit('passage:bought', { to: p.to, boat: p.boat });
      return { ok: true, to: p.to };
    },
    setLocation(id) { data.island = id; api.save(); },

    coolerCap() { return 12 + data.unlocked.length * 2 + (data.modules.includes('livewell') ? 16 : 0) + (data.modules.includes('cold_hold') ? 30 : 0); },
    // every landed fish goes in the log, kept or not
    record(c) {
      if (c.kind !== 'fish') { data.stats.junk++; for (const [k, n] of Object.entries(c.materials || {})) data.materials[k] += n; api.save(); return { newSpecies: false, record: false }; }
      const e = data.log[c.id], newSpecies = !e;
      const record = !newSpecies && c.kg > e.kg;
      data.log[c.id] = { n: (e?.n || 0) + 1, kg: Math.max(e?.kg || 0, c.kg), m: Math.max(e?.m || 0, c.m), where: c.where };
      data.stats.catches++; data.stats.biggest = Math.max(data.stats.biggest, c.kg);
      events.emit('log'); api.save();
      return { newSpecies, record };
    },
    addCatch(c) {
      if (data.cooler.length >= api.coolerCap()) return { ok: false, reason: 'Cooler is full' };
      data.cooler.push({ kind: c.kind, id: c.id, name: c.name, kg: c.kg, m: c.m, value: c.value, rarity: c.rarity });
      events.emit('inventory'); api.save(); return { ok: true };
    },
    coolerValue: () => data.cooler.reduce((s, c) => s + c.value, 0),
    sell(i) { const [c] = data.cooler.splice(i, 1); if (!c) return 0; api.earn(c.value); events.emit('inventory'); events.emit('sfx', { name: 'sell' }); return c.value; },
    sellAll() { const v = api.coolerValue(); if (!data.cooler.length) return 0; data.cooler = []; api.earn(v); events.emit('inventory'); events.emit('sfx', { name: 'sell' }); return v; },
    eat(i) {
      const c = data.cooler[i];
      if (!c || c.kind !== 'fish') return false;
      data.cooler.splice(i, 1);
      api.feed(18 + clamp(c.kg * 12, 0, 62)); events.emit('inventory'); return true;
    },
    feed(n) { data.hunger = clamp(data.hunger + n, 0, 100); events.emit('hunger'); events.emit('sfx', { name: 'eat' }); api.save(); },
    buyFood() {
      const f = ISLAND_BY_ID[data.island]?.food;
      if (!f) return { ok: false, reason: 'Nothing for sale' };
      if (!api.spend(f.price)) return { ok: false, reason: 'Not enough money' };
      api.feed(f.restore); return { ok: true };
    },
    get starving() { return data.hunger < 20; },
    // survival clock: about twelve minutes from full to empty. Never kills, only weakens (fishing reads `starving`).
    tick(dt) {
      data.stats.time += dt;
      const before = Math.ceil(data.hunger);
      data.hunger = clamp(data.hunger - dt * (data.modules.includes('galley') ? 0.07 : 0.135), 0, 100);
      if (Math.ceil(data.hunger) !== before) events.emit('hunger');
      saveT += dt; if (saveT > 10) { saveT = 0; api.save(); }
    },
    fishInfo: id => FISH_BY_ID[id],
    islands: ISLANDS,
  };
  return api;
}
