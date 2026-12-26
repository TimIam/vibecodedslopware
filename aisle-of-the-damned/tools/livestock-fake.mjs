// A stand-in for the farm calls (js/farm-play.js, aotd.farm_*), for tools only: the same rules, from js/farming.js, with a
// clock that can be moved. Nothing the game ships imports this file.
import { FARM, newFarm, yardCap, animalState, fedAt, collectedAt, freeSlot, inYard, isFeed } from '../js/farming.js';

export function fakeFarm(G, { grid = [20, 18], start = 1.8e12, delay = 0 } = {}) {
  const F = { t: start, last: -1e15, calls: [], ...newFarm(), grid }; let n = 0, t0 = G.time;
  const bag = () => G.char.bag, take = id => { const i = bag().slots.findIndex(s => s?.id === id); if (i < 0) return false; const s = bag().slots[i]; if ((s.qty || 1) > 1) s.qty--; else bag().slots[i] = null; return true; };
  G.farmNow = () => F.t + (G.time - t0) * 1000;
  const no = reason => { G.say(reason, 'warn'); return { ok: false, reason }; };
  const publish = (got = []) => {
    const cap = yardCap(F.grid); for (const a of F.animals) a.resting = a.state === 'yard' && !inYard(cap, 'animal', a.slot);
    const data = G.farm = { now: G.farmNow(), yard: { property: 'p', grid: F.grid, ...cap }, plots: [], animals: F.animals.map(a => ({ ...a })), got };
    return { ok: true, data };
  };
  const by = id => F.animals.find(a => a.id === id);
  const calls = {
    state: () => publish(),
    catch(kind) {
      if (F.animals.some(a => a.state === 'led')) return no('You already lead an animal.');
      if (G.farmNow() - F.last < FARM.catchSecs * 1000) return no('Give the herd a minute.');
      if (!take('livestock_lead')) return no('You need a Livestock Lead.');
      F.last = G.farmNow(); F.animals.push({ id: 'an' + ++n, kind, name: null, state: 'led', slot: null, fed_until: 0, ready_at: null }); return publish();
    },
    house(id, name) {
      const a = by(id), slot = freeSlot(yardCap(F.grid), F, 'animal'); if (!a || a.state !== 'led') return no('Nothing on the lead.'); if (slot < 0) return no('The pasture is full.');
      Object.assign(a, { name: name || FARM.animals[a.kind].name, state: 'yard', slot }, fedAt(a, G.farmNow())); return publish();
    },
    feed(id, item) { const a = by(id); if (!a || !isFeed(item)) return no('It will not eat that.'); if (!take(item)) return no('You have none.'); Object.assign(a, fedAt(a, G.farmNow())); return publish(); },
    collect(id) { const a = by(id), K = FARM.animals[a.kind]; if (!animalState(a, G.farmNow()).ready) return no('Not ready yet.'); Object.assign(a, collectedAt(a, G.farmNow())); G.say(`${K.verb}: 1 ${K.makes}`, 'loot'); return publish([{ def: K.makes, qty: 1 }]); },
    rename(id, name) { by(id).name = name; return publish(); },
    release(id) { F.animals.splice(F.animals.findIndex(a => a.id === id), 1); return publish(); },
  };
  G.farmCall = async (name, ...args) => { F.calls.push([name, ...args]); if (delay) await new Promise(r => setTimeout(r, delay)); return calls[name](...args); };
  F.house = (kind, name) => { const cap = yardCap(F.grid), slot = freeSlot(cap, F, 'animal'), a = { id: 'an' + ++n, kind, name, state: 'yard', slot }; Object.assign(a, fedAt(a, G.farmNow())); F.animals.push(a); publish(); return a.id; };
  G.farmStep?.(0); G.farmLoad = async () => publish();      // js/farm-play.js drops the farm when the character is new, then asks: it gets this one
  F.publish = publish; publish();
  return F;
}
