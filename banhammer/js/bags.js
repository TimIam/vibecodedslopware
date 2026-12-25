// What every player is carrying. 36 slots (the first nine are the hotbar) and four of gear.
// Every change is logged, so a replay can show the bag as it was at that moment.
import { B } from './world.js';
export const HOT = 9, GEAR = 36, SLOTS = 40;
export const ITEMS = {
  pick: { name: 'pickaxe' }, sword: { name: 'sword' }, chest: { name: 'chestplate' }, legs: { name: 'leggings' }, boots: { name: 'boots' }, hat: { name: 'Hat' },
  cobble: { name: 'Cobblestone', block: B.COBBLE }, coal: { name: 'Coal' }, iron: { name: 'Raw iron' }, diamond: { name: 'Diamond' }, torch: { name: 'Torch' },
  plank: { name: 'Planks', block: B.PLANK }, glass: { name: 'Glass', block: B.GLASS }, brick: { name: 'Bricks', block: B.BRICK }, red: { name: 'Red roof planks', block: B.RED }, blue: { name: 'Blue roof planks', block: B.BLUE },
  crate: { name: 'Parcel', block: B.CHEST }, mold: { name: 'Mold sample' }, bread: { name: 'Bread' },
  string: { name: 'String' }, feather: { name: 'Feather' }, door: { name: "Somebody's door" }, flower: { name: 'Flower' }, letter: { name: 'Unsent letter' }, rock: { name: 'My rock' }, fish: { name: 'Old fish' },
};
const BY_BLOCK = Object.fromEntries(Object.entries(ITEMS).filter(([, v]) => v.block).map(([k, v]) => [v.block, k]));
const HATS = { cap: 'Baseball cap', crown: 'Crown', chef: "Chef's hat", horns: 'Horns', bucket: 'Bucket', top: 'Top hat', band: 'Headband' };
export const TIER = { leather: '#9a6238', iron: '#cfd6de', diamond: '#5fe0dc' };
// Rude names from the anvil. Handed out at random, so they prove nothing.
const NAMED = ['Definitely Legit', 'NOT STOLEN', 'Property of Kevin', "Mom's Spoon", 'Big Regret', 'Tax Refund', 'Stabby Two', 'xX_poker_Xx'];
const cap = s => s[0].toUpperCase() + s.slice(1);
export const itemName = i => i.id === 'hat' ? HATS[i.hat] : i.tier ? `${cap(i.tier)} ${ITEMS[i.id].name}` : ITEMS[i.id].name;

export class Bag {
  // `r` is its own dice, so what people carry never changes what they do.
  constructor(p, r, clock, plot) {
    this.clock = clock; this.s = Array(SLOTS).fill(null); this.sel = 0; this.log = []; this.held = [];
    const tool = (id, tier, max) => { const i = { id, n: 1, tier, max, left: Math.round(max * r.range(.76, 1)) }; if (r.chance(.3)) i.label = r.pick(NAMED); return i; };
    const gear = (id, tier) => ({ id, n: 1, tier, max: tier === 'diamond' ? 1600 : 1000, left: Math.round((tier === 'diamond' ? 1600 : 1000) * r.range(.7, 1)) }), metal = () => r.chance(.35) ? 'diamond' : 'iron', S = this.s;
    if (p.look.hat !== 'none') S[36] = { id: 'hat', n: 1, hat: p.look.hat };
    if (p.role === 'miner') { S[0] = tool('pick', metal(), 1200); S[1] = { id: 'torch', n: 64 }; S[2] = { id: 'torch', n: r.int(20, 50) }; S[8] = { id: 'bread', n: r.int(3, 12) }; if (r.chance(.5)) S[37] = gear('chest', 'leather'); S[39] = gear('boots', r.pick(['leather', 'iron'])); }
    if (p.role === 'fighter') { S[0] = tool('sword', metal(), 1200); S[8] = { id: 'bread', n: r.int(8, 24) }; S[37] = gear('chest', metal()); S[38] = gear('legs', metal()); S[39] = gear('boots', metal()); }
    if (p.role === 'runner') {
      S[0] = { id: 'crate', n: 4 }; const need = {}; for (const c of plot.list) need[c[3]] = (need[c[3]] || 0) + 1;
      Object.entries(need).forEach(([b, n], k) => S[1 + k] = { id: BY_BLOCK[b], n }); S[8] = { id: 'bread', n: r.int(3, 12) }; S[39] = gear('boots', r.pick(['leather', 'leather', 'iron'])); if (r.chance(.4)) S[38] = gear('legs', 'leather');
    }
    for (const id of r.shuffle(['string', 'feather', 'door', 'flower', 'letter', 'rock', 'fish']).slice(0, r.int(2, 4))) S[r.pick([...S.keys()].filter(k => k >= 18 && k < GEAR && !S[k]))] = { id, n: id === 'string' || id === 'feather' ? r.int(1, 9) : 1 };
    this.first = S.map(i => i && { ...i }); this.hold();
  }
  put(k, item) { this.s[k] = item; this.log.push({ t: this.clock.t, k, item: item && { ...item } }); if (k === this.sel) this.hold(); }
  hold() { const i = this.s[this.sel], key = i ? i.id : null, last = this.held[this.held.length - 1]; if (!last || last.id !== key) this.held.push({ t: this.clock.t, id: key, tier: i?.tier }); }
  pick(k) { if (k === this.sel) return; this.sel = k; this.log.push({ t: this.clock.t, sel: k }); this.hold(); }
  count(id) { return this.s.reduce((n, i) => n + (i && i.id === id ? i.n : 0), 0); }
  // Top up a stack, or start one: main rows first, as the hotbar is where the tools live.
  add(id, n = 1) {
    let k = this.s.findIndex(i => i && i.id === id && i.n < 64);
    if (k < 0) { k = this.s.findIndex((i, j) => !i && j >= HOT && j < GEAR); if (k < 0) k = this.s.findIndex((i, j) => !i && j < HOT); if (k < 0) return; }
    this.put(k, { ...(this.s[k] || { id, n: 0 }), n: (this.s[k]?.n || 0) + n });
  }
  take(id) { for (let k = GEAR - 1; k >= 0; k--) { const i = this.s[k]; if (i && i.id === id) { this.put(k, i.n > 1 ? { ...i, n: i.n - 1 } : null); return true; } } return false; }
  wear(k) { const i = this.s[k]; if (i && i.max) this.put(k, { ...i, left: Math.max(1, i.left - 1) }); }
  block(b) { return BY_BLOCK[b]; }
  // The bag as it was at time t.
  at(t) {
    if (t >= this.clock.t) return { s: this.s, sel: this.sel }; const s = this.first.slice(); let sel = 0;
    for (const e of this.log) { if (e.t > t) break; if (e.sel !== undefined) sel = e.sel; else s[e.k] = e.item; }
    return { s, sel };
  }
  heldAt(t) { for (let k = this.held.length - 1; k >= 0; k--) if (this.held[k].t <= t) return this.held[k]; return this.held[0]; }
}
