// Wake Race • metres, seconds, yaw clockwise from -Z.
// Chart coordinates mark the centres of buoy gates. Jumps use
// [preceding gate, offset to starboard, fraction of straight].
// The last three indices target incoming, crossing and following seas.
const charts = [
  // A wide, bankable horseshoe followed by a cut through the palm islands.
  ['Palm Cove', 'tropical', 'day', 1, [
    [0,0],[0,-113],[24,-192],[101,-224],[143,-285],
    [213,-301],[271,-262],[276,-198],[223,-152],[212,-91],
    [275,-55],[315,6],[315,121],[275,177],[211,202],
    [153,161],[91,187],[31,157],[0,84],
  ], [[0,0,.43],[3,6,.29],[11,3,.4],[18,-4,.3]], [2,8,15]],

  // A measured mile. The square quay ends in a hook back into the marina.
  ['Marina Mile', 'port', 'sunset', 1, [
    [0,0],[0,-95],[32,-154],[0,-208],[-99,-208],
    [-144,-172],[-201,-197],[-269,-199],[-314,-149],[-313,-40],
    [-280,13],[-224,13],[-191,-54],[-139,-69],[-103,-25],
    [-127,45],[-185,87],[-187,147],[-128,181],[-34,181],[0,112],
  ], [[0,7,.39],[3,-3,.38],[8,-5,.38],[20,0,.39]], [6,12,19]],

  // Run the three fingers of the fjord, then thread the southern narrows.
  ['Pine Sound', 'alpine', 'day', 2, [
    [0,0],[0,-90],[-40,-163],[-35,-232],[19,-264],
    [58,-229],[64,-127],[107,-103],[138,-150],[125,-240],
    [164,-294],[228,-277],[250,-216],[221,-128],[251,-76],
    [305,-99],[371,-112],[405,-61],[382,3],[296,27],
    [239,91],[181,79],[144,131],[60,144],[0,97],
  ], [[0,-3,.36],[5,-6,.33],[12,-5,.32],[18,-6,.28],[24,0,.39]], [3,10,21]],

  // A broken wheel. Wide outer arcs slingshot through two narrow V turns.
  ['Sundial Bay', 'tropical', 'sunset', 2, [
    [0,0],[0,-110],[44,-164],[109,-155],[127,-218],
    [187,-250],[233,-212],[228,-126],[278,-88],[371,-119],
    [416,-79],[397,-24],[303,12],[301,67],[370,133],
    [347,189],[286,201],[207,129],[153,136],[117,211],
    [47,226],[14,179],[37,123],[0,78],
  ], [[0,3,.47],[6,-6,.3],[11,-5,.28],[16,-5,.38],[23,3,.33]], [4,9,19]],

  // Spiral into the crater. Brake at the back of the inner lake, then unwind.
  ['Caldera', 'volcanic', 'day', 3, [
    [0,0],[0,-105],[42,-168],[24,-239],[70,-300],
    [150,-307],[226,-268],[299,-298],[365,-270],[407,-203],
    [422,-85],[391,-13],[334,0],[301,-56],[319,-132],
    [272,-202],[199,-202],[138,-167],[124,-104],[176,-65],
    [207,-127],[244,-88],[216,-15],[279,45],[294,111],
    [244,162],[182,142],[136,79],[86,123],[29,132],[0,86],
  ], [[0,5,.37],[4,4,.25],[9,0,.43],[13,-6,.26],[22,4,.26],[30,-4,.34]], [3,17,26]],

  // Right-angle cargo berths, a warehouse slalom and a long, fast sea wall.
  ['Neon Docks', 'port', 'dusk', 3, [
    [0,0],[0,-112],[-53,-145],[-36,-202],[29,-217],
    [24,-279],[-35,-310],[-149,-310],[-196,-266],[-178,-209],
    [-112,-189],[-123,-130],[-197,-129],[-235,-186],[-295,-174],
    [-295,-108],[-351,-83],[-412,-113],[-445,-67],[-444,64],
    [-389,113],[-327,89],[-324,24],[-270,-5],[-222,34],
    [-242,97],[-197,158],[-84,158],[-34,125],[0,74],
  ], [[0,-6,.35],[6,-2,.47],[11,5,.26],[18,-6,.45],[26,-2,.42]], [4,14,22]],

  // Three linked switchbacks climbing to a shelf above a high-speed descent.
  ['Glacier Pass', 'alpine', 'sunset', 4, [
    [0,0],[0,-99],[50,-135],[24,-202],[-32,-230],
    [-38,-287],[10,-321],[114,-321],[142,-365],[95,-400],
    [10,-401],[-28,-454],[17,-503],[118,-498],[183,-442],
    [236,-470],[306,-454],[333,-401],[280,-350],[207,-354],
    [185,-292],[247,-249],[328,-271],[370,-221],[347,-152],
    [257,-138],[202,-175],[158,-131],[186,-61],[144,-9],
    [204,45],[179,107],[89,146],[24,128],[0,72],
  ], [[0,4,.35],[6,-4,.34],[12,6,.36],[18,-2,.4],[24,3,.27],[31,4,.33]], [3,15,28]],

  // A figure eight with one clear jumping line across the returning traffic.
  ['Crosscurrent', 'tropical', 'day', 4, [
    [0,0],[0,-106],[-49,-163],[-15,-225],[65,-232],
    [93,-178],[62,-116],[112,-86],[163,-153],[218,-135],
    [246,-69],[202,-18],[246,39],[176,83],[116,140],
    [44,212],[-23,273],[-90,248],[-136,293],[-113,356],
    [-53,362],[17,303],[67,338],[21,405],[46,464],
    [152,465],[197,415],[142,356],[166,305],[232,264],
    [197,215],[119,215],[43,139],[0,84],
  ], [[0,-4,.34],[3,4,.28],[7,6,.29],[14,0,.23],[20,4,.28],[24,-4,.39],[31,4,.22]], [10,17,28]],

  // Thread two narrow fissures and a double-apex hook around the lava shelf.
  ['Lava Circuit', 'volcanic', 'sunset', 5, [
    [0,0],[0,-114],[-51,-151],[-109,-119],[-147,-171],
    [-100,-213],[-29,-217],[-38,-269],[-118,-291],[-108,-347],
    [-38,-369],[42,-335],[77,-271],[125,-309],[118,-387],
    [167,-436],[250,-408],[277,-338],[224,-270],[231,-206],
    [166,-191],[119,-226],[70,-165],[136,-134],[198,-72],
    [252,-117],[308,-93],[337,-28],[288,19],[205,11],
    [150,57],[174,115],[112,148],[38,133],[0,82],
  ], [[0,-6,.4],[7,1,.4],[10,5,.31],[15,6,.26],[22,2,.45],[28,-3,.28],[34,0,.33]], [3,18,26]],

  // The floodlit final. Two switchback basins joined by a flat-out backstretch.
  ['Night Shift', 'port', 'dusk', 5, [
    [0,0],[0,-125],[59,-156],[100,-110],[156,-155],
    [109,-207],[47,-218],[32,-285],[83,-324],[72,-390],
    [-39,-390],[-90,-341],[-43,-284],[-75,-222],[-147,-258],
    [-188,-215],[-146,-152],[-205,-120],[-251,-184],[-232,-262],
    [-279,-311],[-338,-275],[-336,-148],[-299,-84],[-344,-33],
    [-409,-64],[-435,-4],[-384,37],[-294,35],[-250,-23],
    [-189,10],[-224,68],[-187,132],[-123,98],[-75,149],[-16,120],[0,70],
  ], [[0,4,.49],[4,-5,.29],[9,-2,.52],[18,1,.44],[21,0,.41],[27,-2,.39],[36,3,.3]], [7,16,31]],
];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const distance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const heading = (p, q) => Math.atan2(q.x - p.x, p.z - q.z);
const blend = (a, b, t) => a + (b - a) * t;
const lateral = (p, a, d) => ({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d });

export function onLeg(gates, i, offset, t) {
  const p = gates[i], q = gates[(i + 1) % gates.length], a = heading(p, q);
  const point = { x: blend(p.x, q.x, t), z: blend(p.z, q.z, t) };
  return { ...lateral(point, a, offset), a };
}

export function legDistance(p, g, q) {
  const dx = q.x - g.x, dz = q.z - g.z;
  const t = clamp(((p.x - g.x) * dx + (p.z - g.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(p.x - g.x - dx * t, p.z - g.z - dz * t);
}

// A stable chart seed keeps scenery and collision volumes identical on all clients.
function shores(gates, seed) {
  const islands = [];
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  function plant(i, side, r, t, gap) {
    const g = gates[i], q = gates[(i + 1) % gates.length];
    const { x, z } = onLeg(gates, i, side * (r + Math.max(g.w, q.w) + gap), t);
    const island = { x, z, r, seed: Math.floor(rand() * 1000000) };
    if (islands.some(p => distance(p, island) < p.r + r + 6)) return;
    for (let j = 0; j < gates.length; j++) {
      const a = gates[j], b = gates[(j + 1) % gates.length];
      if (legDistance(island, a, b) < Math.max(a.w, b.w) + r + 3) return;
    }
    islands.push(island);
  }
  plant(0, -1, 24, .42, 4);
  plant(0, 1, 19, .79, 6);
  plant(1, -1, 30, .53, 9);
  for (let k = 0; k < 240 && islands.length < 28; k++) {
    plant(k % gates.length, rand() < .5 ? -1 : 1, 9 + rand() * 26, rand(), 4 + rand() * (k < 35 ? 14 : 70));
  }
  return islands;
}

export const tracks = charts.map(([name, theme, sky, difficulty, points, jumps, pattern], index) => {
  const gates = points.map(([x,z], i) => ({ x, z, w: i === 0 ? 22 : 23 - 2 * difficulty }));
  if (name === 'Marina Mile') {
    const scale = 1609.344 / gates.reduce((d, g, i) => d + distance(g, gates.at(i - 1)), 0);
    for (const g of gates) { g.x *= scale; g.z *= scale; }
  }
  let length = 0;
  gates.forEach((g, i) => {
    const prev = gates[(i + gates.length - 1) % gates.length], next = gates[(i + 1) % gates.length];
    const a = heading(prev, g);
    g.a = i === 0 ? 0 : wrap(a + wrap(heading(g, next) - a) / 2);
    // Keep the technical straights tight but give skid and landing room
    // at the sharpest turns and on the exits from jumps.
    if (Math.abs(wrap(g.a - a)) > .64 || jumps.some(([j]) => j + 1 === i)) {
      g.w = Math.max(g.w, 16);
    }
    g.at = length;
    length += distance(g, next);
  });
  const ramps = jumps.map(([i, offset, t]) => {
    const gate = (i + 1) % gates.length;
    const ramp = onLeg(gates, i, offset, t);
    // Aim the deck through the inside half of bends. Riding the ramp cuts
    // the corner without sending the ski outside the next pair of buoys.
    const g = gates[gate], turn = wrap(g.a - ramp.a);
    const apex = lateral(g, g.a, clamp(turn * 16, -g.w * .6, g.w * .6));
    return { ...ramp, a: heading(ramp, apex), w: 5, gate };
  });
  return { name, theme, sky, difficulty, laps: 2, gates, length, ramps, pattern, islands: shores(gates, index + 27) };
});
