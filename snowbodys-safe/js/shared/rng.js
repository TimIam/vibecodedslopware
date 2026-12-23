// Seeded randomness. Integer maths only, so every browser and Node give the same numbers.

// mulberry32. `next.state` is the whole memory of the generator: save it, and `rng(saved)` carries on
// exactly where it stopped (host migration needs that).
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Object.defineProperty(next, 'state', { get: () => s, set: (v) => { s = v >>> 0; } });
  return next;
}

const finish = (h) => {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};
const mix = (h, k) => {
  k = Math.imul(k, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  h ^= Math.imul(k, 0x1b873593);
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
};

// Murmur3-style hash of any number of integers -> uint32
export function hash(...ints) {
  let h = 0x9747b28c | 0;
  for (let i = 0; i < ints.length; i++) h = mix(h, ints[i] | 0);
  return finish(h ^ ints.length);
}

// The same idea for exactly four integers without allocating: the wind calls this a lot.
export function hash4(a, b, c, d) {
  return finish(mix(mix(mix(mix(0x9747b28c | 0, a | 0), b | 0), c | 0), d | 0));
}
