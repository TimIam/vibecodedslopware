// Aisle of the Damned audio: ambience. Each place has a profile: looping beds (wind, leaves, water, cave air,
// shop hum ...) and a scatter of one-shots (birds by day, crickets and owls by night, drips, steam, the store's
// public address). The loops and one-shots are cues in js/audio-sfx.js; this file says where each belongs and
// keeps them mixed as the scenery clock turns and as you walk toward water or a market.
//   beds: { name: gain }; a 'd:' or 'n:' prefix makes a bed day-only or night-only (they cross-fade with the clock)
//   day / night: weighted one-shots [cue, weight, ...]; every: [least, most] seconds between them
const P = (beds, day = [], night = day, every = [3, 9]) => ({ beds, day, night, every });
const BIRDS = ['bird1', 4, 'bird2', 3, 'bird3', 2, 'crow', 1, 'gust', 1, 'woodpecker', 1], NIGHT = ['owl', 3, 'gust', 2, 'wolf', 1];
export const PROFILES = {
  none: P({}),
  // ---- by zone theme (js/scenery-themes.js)
  farm: P({ wind: 0.3, 'd:leaves': 0.25, 'n:crickets': 0.5 }, BIRDS, NIGHT, [2.5, 7]),
  downs: P({ wind: 0.3, 'd:leaves': 0.3, 'n:crickets': 0.5, 'n:frogs': 0.15 }, BIRDS, NIGHT, [2.5, 7]),
  wood: P({ wind: 0.22, leaves: 0.34, 'n:crickets': 0.45 }, BIRDS, NIGHT, [2, 6]),
  ridge: P({ wind: 0.34, wind_high: 0.3, 'n:crickets': 0.3 }, ['crow', 3, 'gust', 3, 'bird3', 1], ['wolf', 2, 'owl', 2, 'gust', 3], [4, 11]),
  glowwood: P({ wind: 0.14, leaves: 0.16, crickets: 0.16 }, ['bloop', 4, 'chime', 4, 'plop', 2, 'owl', 1], ['bloop', 4, 'chime', 4, 'plop', 2, 'owl', 2], [1.8, 5]),
  thicket: P({ wind: 0.16, leaves: 0.22, crickets: 0.14 }, ['bloop', 4, 'chime', 3, 'plop', 2, 'owl', 1, 'creak', 1], undefined, [2, 6]),
  bog: P({ wind: 0.2, water: 0.2, frogs: 0.3, 'n:crickets': 0.3 }, ['fly', 3, 'plop', 4, 'bloop', 2, 'crow', 1], ['plop', 3, 'bloop', 2, 'owl', 2, 'fly', 1], [2, 6]),
  terraces: P({ cogs: 0.34, wind_high: 0.18, wind: 0.15 }, ['steam', 4, 'clank', 4, 'crow', 1, 'gust', 1], ['steam', 3, 'clank', 2, 'owl', 1], [2.5, 7]),
  slag: P({ cogs: 0.2, wind_high: 0.28, wind: 0.24, fire: 0.1 }, ['steam', 3, 'clank', 3, 'pebbles', 2, 'gust', 2, 'crow', 1], undefined, [3, 8]),
  mines: P({ cave: 0.3, wind_high: 0.26, cogs: 0.12 }, ['pebbles', 4, 'drip', 3, 'clank', 2, 'creak', 2, 'gust', 1], undefined, [2.5, 7]),
  lots: P({ wind: 0.32, hum: 0.14 }, ['cart', 3, 'beep_far', 2, 'crow', 2, 'gust', 2, 'pa', 1], ['beep_far', 2, 'gust', 2, 'pa', 1, 'creak', 1], [4, 10]),
  megastore: P({ void: 0.5, hum: 0.36, wind: 0.12 }, ['pa', 3, 'beep_far', 4, 'whisper', 3, 'creak', 2, 'cart', 1], undefined, [3, 8]),
  steppe: P({ wind: 0.44, 'd:leaves': 0.26, 'n:crickets': 0.45 }, ['bird3', 3, 'crow', 2, 'gust', 3, 'bird1', 1], ['wolf', 3, 'owl', 2, 'gust', 3], [3, 9]),
  barrows: P({ wind: 0.4, 'd:leaves': 0.2, 'n:crickets': 0.4 }, ['crow', 3, 'gust', 3, 'bird3', 2, 'whisper', 1], ['wolf', 2, 'owl', 3, 'gust', 2, 'whisper', 1], [3, 9]),
  mesa: P({ wind: 0.42, wind_high: 0.24, 'n:crickets': 0.3 }, ['crow', 3, 'gust', 4, 'pebbles', 2], ['wolf', 3, 'gust', 3, 'pebbles', 1], [4, 11]),
  isle: P({ sea: 0.5, wind: 0.24, 'n:crickets': 0.2 }, ['gull', 5, 'plop', 2, 'chime', 2, 'gust', 1], ['chime', 4, 'plop', 2, 'gust', 2], [3, 8]),
  moonisle: P({ sea: 0.46, wind: 0.22, crickets: 0.14 }, ['chime', 4, 'plop', 2, 'gull', 1, 'owl', 1], undefined, [3, 8]),
  reef: P({ sea: 0.56, wind: 0.26, water: 0.16 }, ['gull', 5, 'plop', 4, 'gust', 1], ['plop', 3, 'chime', 2, 'gust', 2], [2.5, 7]),
  grey: P({ wind: 0.46, wind_high: 0.14 }, ['crow', 3, 'gust', 3, 'creak', 2, 'whisper', 2], ['owl', 2, 'whisper', 3, 'gust', 3], [4, 11]),
  tollroad: P({ wind: 0.4, 'd:leaves': 0.14 }, ['crow', 3, 'gust', 3, 'cart', 2, 'creak', 1, 'whisper', 1], ['owl', 2, 'whisper', 2, 'gust', 3, 'wolf', 1], [4, 11]),
  salt: P({ wind: 0.5, wind_high: 0.12 }, ['gust', 5, 'gull', 1, 'pebbles', 1], ['gust', 4, 'wolf', 1], [5, 13]),
  orchard: P({ wind: 0.36, leaves: 0.18 }, ['crow', 4, 'creak', 3, 'gust', 2, 'whisper', 2], ['owl', 3, 'whisper', 3, 'creak', 2], [3, 9]),
  frost: P({ wind_high: 0.4, wind: 0.34 }, ['icecrack', 4, 'gust', 4, 'crow', 1], ['icecrack', 3, 'gust', 3, 'wolf', 2], [4, 10]),
  icebox: P({ wind_high: 0.46, wind: 0.36, hum: 0.08 }, ['icecrack', 4, 'gust', 4, 'creak', 1, 'beep_far', 1], ['icecrack', 3, 'gust', 4, 'wolf', 2], [4, 10]),
  glacier: P({ wind_high: 0.5, wind: 0.36 }, ['icecrack', 5, 'gust', 4, 'chime', 1], ['icecrack', 4, 'gust', 4, 'wolf', 1], [4, 10]),
  ruins: P({ wind: 0.4, leaves: 0.08 }, ['gust', 4, 'pebbles', 3, 'crow', 2, 'creak', 2], ['gust', 3, 'pebbles', 2, 'owl', 2, 'whisper', 1], [4, 10]),
  mire: P({ wind: 0.2, water: 0.22, frogs: 0.34, 'n:crickets': 0.25 }, ['fly', 4, 'plop', 4, 'bloop', 2, 'creak', 1], ['plop', 3, 'bloop', 3, 'owl', 1, 'whisper', 1], [2, 6]),
  ash: P({ wind: 0.34, fire: 0.3 }, ['ember', 5, 'gust', 3, 'pebbles', 2, 'creak', 1], undefined, [2, 6]),
  shadow: P({ void: 0.28, wind: 0.26 }, ['whisper', 5, 'creak', 3, 'chime', 1, 'gust', 2], undefined, [3, 8]),
  crater: P({ wind: 0.34, wind_high: 0.2, fire: 0.12 }, ['chime', 3, 'ember', 3, 'gust', 3, 'pebbles', 2, 'icecrack', 1], undefined, [3, 8]),
  // ---- by mode
  town: P({ market: 0.4, wind: 0.14, 'd:leaves': 0.12, 'n:crickets': 0.3 }, ['bird1', 3, 'bird2', 3, 'cart', 3, 'bell_far', 1], ['owl', 2, 'cart', 1, 'gust', 1], [3, 8]),
  shop: P({ hum: 0.3 }),
  dungeon: P({ cave: 0.5, fire: 0.14 }, ['drip', 6, 'pebbles', 3, 'creak', 3, 'clank', 1, 'whisper', 1], undefined, [1.8, 5.5]),
  duel: P({ cave: 0.3, fire: 0.12 }, ['drip', 3, 'creak', 1], undefined, [4, 9]),
};

export function createAmbience(E) {
  const A = { key: null, profile: PROFILES.none, loops: new Map(), next: 2, stats: { shots: 0, last: null } };
  A.set = key => {
    if (key === A.key) return;
    A.key = key; A.profile = PROFILES[key] || PROFILES.none; A.next = Math.min(A.next, 1.5);
    // A loop can retry next frame. A birdcall or a drip only has one chance to sound.
    // Preload this zone's one-shots before the first scatter event.
    if (!E.silent) {
      const cues = new Set([...A.profile.day, ...A.profile.night].filter((_, i) => i % 2 === 0));
      E.prerender([...cues]);
    }
  };
  // every frame. c: { night 0..1, water: { g, pan } (a pond or river nearby), crowd 0..1 (a market's bustle), still: true to hold the scatter }
  A.frame = (dt, c = {}) => {
    const night = c.night || 0, want = new Map();
    for (const [k, g] of Object.entries(A.profile.beds)) {
      const dn = k[1] === ':' ? k[0] : '', id = 'amb_' + (dn ? k.slice(2) : k);
      want.set(id, [(want.get(id)?.[0] || 0) + g * (dn === 'd' ? 1 - night : dn === 'n' ? night : 1), 0]);
    }
    if (c.water && c.water.g > 0.01) want.set('amb_water', [Math.max(want.get('amb_water')?.[0] || 0, c.water.g), c.water.pan || 0]);
    if (c.crowd > 0.01) want.set('amb_market', [Math.max(want.get('amb_market')?.[0] || 0, c.crowd), 0]);
    for (const [id, [g, pan]] of want) { let L = A.loops.get(id); if (!L) { if (g < 0.005) continue; A.loops.set(id, L = E.loop(id)); L.idle = 0; } L.set(g, pan); L.idle = g < 0.005 ? L.idle + dt : 0; }
    for (const [id, L] of A.loops) { if (!want.has(id)) { L.set(0); L.idle += dt; } if (L.idle > 4) { L.stop(1); A.loops.delete(id); } }
    if (c.still) return;
    A.next -= dt;
    if (A.next <= 0) {
      const list = Math.random() < night ? A.profile.night : A.profile.day, ev = A.profile.every;
      A.next = ev[0] + Math.random() * (ev[1] - ev[0]);
      if (list && list.length) {
        let tot = 0; for (let i = 1; i < list.length; i += 2) tot += list[i];
        let r = Math.random() * tot, id = list[0];
        for (let i = 0; i < list.length; i += 2) { r -= list[i + 1]; if (r <= 0) { id = list[i]; break; } }
        E.play(id, { pan: Math.random() * 1.6 - 0.8, gain: 0.35 + Math.random() * 0.65 });
        A.stats.shots++; A.stats.last = id;
      }
    }
  };
  A.state = () => ({ key: A.key, beds: Object.fromEntries([...A.loops].map(([id, L]) => [id, +L.g.toFixed(2)])), shots: A.stats.shots, last: A.stats.last });
  return A;
}
