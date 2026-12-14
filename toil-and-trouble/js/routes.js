// Stage scores, in play order. The seed varies details within a piece, never the route.
// A star is a checkpoint. Walk stages hide one side room behind a cracked wall.
export const ROUTES = {
  hallo1: 'run zip ledges pit shroom bonus * pots glide arc run steps split',
  hallo2: 'ledges fallers swing pots plateau bonus * steps spikes drop movers zip',
  hallo3: 'run zip gap block run arc * beam gap gate run split gap',
  hallo4: 'pots skip split spikes bonus drop * rack glide flyers switch fallers rush',

  july1: 'salvo arc pit flyers steps bonus * vault hogs sprint valley shroom split',
  july2: 'fallers zip spikes salvo bonus swing * movers steps drop pots fallers comet',
  july4: 'zip beam gate gap rush run * rider block split gate beam sprint',
  july5: 'sprint pots flyers rack glide switch * bonus movers salvo wave spikes arc steps rush',

  pat1: 'shroom steps arc hogs pit bonus vault * valley split skip ledges swing',
  pat2: 'movers drop pots bonus switch fallers * salvo skip wave spikeWalk ledges split',
  pat3: 'run wave gap gate swing * gap2 beam block split rider gap comet',
  pat4: 'steps vault plateau steps switch bonus * glide skip arc rack movers fallers drop',
  pat5: 'salvo rush pots spikes wave bonus * split movers salvo steps vault fallers comet',

  easter1: 'ledges split shroom flyers vault bonus * skip rack glide swing pots arc',
  easter2: 'fallers movers sprint spikes bonus drop * salvo skip switch plateau fallers split',
  easter3: 'block sprint gap beam gate drop * gap2 block swing run rider gate rush',
  easter4: 'flyers arc rack glide wave bonus * pots shroom split steps flyers switch',
  easter5: 'bounce vault valley shroom drop * bonus steps bounce arc skip plateau comet',
  easter6: 'movers switch fallers split ledges bonus * spikeWalk salvo swing pit rack glide rush',

  val1: 'spikes wave ledges bonus vault flyers * rack glide switch hogs spikeWalk split',
  val2: 'steps drop pots shroom bonus split * movers fallers arc salvo stairs swing',
  val3: 'gate wave rider beam sprint * block gap split beam gate gap2 switch',
  val4: 'salvo switch flyers pots rush bonus * spikeWalk split movers flyers salvo comet',
  val5: 'fallers swing steps vault bonus drop * skip stairs bounce split spikes switch',

  thanks1: 'rack glide wave valley flyers bonus split * skip shroom vault pots hogs rush',
  thanks2: 'rider arc block gap gate swing * beam gate split gap2 rider block comet',
  thanks3: 'pots sprint salvo steps switch bonus * movers split spikeWalk fallers salvo drop',
  thanks4: 'bounce steps arc flyers bonus swing * glide valley vault bounce skip wave stairs',
  thanks5: 'switch movers fallers rush * bonus salvo spikeWalk split rack glide * stairs comet',
  thanks6: 'gap2 sprint rider run split gate * block beam switch gap gate swing * rider rush',

  xmas1: 'wave skip steps rack glide drop bonus * ledges split flyers plateau swing bounce',
  xmas2: 'salvo vault stairs fallers switch * pots bonus split movers * spikes swing skip rush',
  xmas4: 'run swing gate block split * gap beam wave rider gate * gap2 switch block comet',
  xmas5: 'steps split salvo fallers arc * bonus rack glide switch bounce * spikeWalk rush stairs finale',
};

// Offsets from the mouth of a chasm. Negative horizontal hops double back in the air.
// Heights are rows on the screen, so the high points always clear an indoor ceiling.
const PATTERNS = {
  zip:    [[0, 9], [7, 7], [14, 8]],
  arc:    [[0, 9], [6, 5], [14, 4], [21, 7]],
  wave:   [[0, 9], [6, 4], [12, 10], [18, 4], [25, 8]],
  rush:   [[0, 9], [5, 8], [10, 9], [15, 7], [20, 8]],
  sprint: [[0, 9], [9, 8], [19, 6], [29, 8]],
  drop:   [[0, 8], [5, 4], [13, 4], [15, 10], [22, 8]],
  switch: [[0, 9], [10, 10], [6, 4], [16, 4], [22, 8]],
  swing:  [[0, 9], [7, 7], [14, 6], [22, 9]],
  split:  [[0, 9], [8, 9], [16, 7], [23, 8]],
  vault:  [[0, 7], [7, 4], [15, 5]],
  comet:  [[0, 9], [8, 4], [17, 4], [13, 10], [22, 10], [28, 6]],
  finale: [[0, 9], [8, 9], [16, 8], [22, 4], [30, 4], [26, 10], [35, 9], [42, 5]],
};

export function isChain(name) { return Object.hasOwn(PATTERNS, name); }

// Link by tile centre, independent of spawn order. The exit is a point in free air
// above a safe landing. A fork rejoins the same chain and only the high lane has a deck.
export function launchLine(G, points, exit, { speed = 11, fork, swing, optional = false } = {}) {
  function add([c, r], aim, i, high = null) {
    const move = swing && (i === 1 || i === 2) ? { dy: i === 1 ? -2 : 2, period: 1.9 } : null;
    const entry = i === 0 && !optional;
    const mount = entry ? 'post' : move || high || i % 2 ? 'magic' : 'chains';
    const dir = Math.atan2(aim[1] - r, aim[0] - c) * 180 / Math.PI;
    G.set(c, r, 'O');
    G.cannons.push({ c, r, dir, aim, fork: high, entry, move, mount, speed, auto: true,
      delay: high ? 12 : i === 0 ? 7 : speed >= 12 ? 3 : 5,
      exit: aim === exit });
    const dx = aim[0] - c, dy = aim[1] - r;
    const count = Math.floor(Math.hypot(dx, dy) / 2.3);
    for (let j = 1; j < count; j++) {
      const x = Math.round(c + dx * j / count), y = Math.round(r + dy * j / count);
      if (G.get(x, y) === '.') G.set(x, y, 'o');
    }
  }
  points.forEach((pt, i) => add(pt, points[i + 1] || exit, i, i === 0 ? fork : null));
  if (fork) {
    add(fork, points[2], 1);
    G.set(Math.round((points[0][0] + fork[0]) / 2), Math.round((points[0][1] + fork[1]) / 2), '%');
  }
}

export function chasm(G, name, start, floor) {
  const pts = PATTERNS[name].map(([x, y]) => [start + x, y]);
  const optional = name === 'vault';
  pts[0][1] = floor - (optional ? 5 : 2);
  const end = pts.at(-1)[0] + 3;
  const landing = Math.max(11, floor);
  const speed = { rush: 13, sprint: 13, zip: 10, switch: 12, comet: 12, finale: 13 }[name] || 11;
  const fork = name === 'split' || name === 'finale' ? [start + 8, 4] : null;
  launchLine(G, pts, [end + 3, landing - 2], { speed, fork, swing: name === 'swing', optional });
  return { end, landing };
}
