// All distances are relative to the camera frame. Each cycle has a single
// contact time shared by the renderer, the sound and the timber counter.
const smooth = (x) => {
  const u = Math.max(0, Math.min(x, 1));
  return u * u * (3 - 2 * u);
};
const neutral = { stroke: 0, lift: 0, arc: 0, bite: 0, dx: 0, dy: 0, left: 0, right: 0 };

export function begin(tier, speed, now, previous, right, x, y) {
  const period = 1 / speed;
  const reach = [0.34, 0.44, 0.5, 0.48, 0.4, 0.42][tier] ?? 0.48;
  // A rapid second tap can interrupt the return. Blend from the last pose,
  // keeping the old hand in flight as the other comes forward.
  const gap = previous ? now - previous.start : period;
  const duration = Math.min(period, Math.max(0.16, gap * 1.35));
  return {
    tier,
    start: now,
    duration,
    reach,
    right,
    x,
    y,
    contact: now + duration * reach,
    from: pose(previous, now),
    landed: false,
  };
}

export function pose(swing, now) {
  if (!swing || now >= swing.start + swing.duration) return neutral;
  const { tier, start, duration, reach, from, right, x, y } = swing;
  const u = Math.max(0, (now - start) / duration);
  const draw = tier === 0 ? 0.09 : tier < 3 ? 0.19 : 0;
  const approach = Math.max(0, Math.min(1, (u - draw) / (reach - draw)));
  const free = reach + (tier < 3 ? 0.095 : 0.04);
  const release = smooth((u - free) / (1 - free));
  // Accelerate into the wood. The head stays planted briefly while the
  // handle rolls forward, then comes back along a lower path.
  const drive = tier < 3 ? approach ** 1.7 : smooth(approach);
  const stroke = drive * (1 - release);
  const lift = draw ? smooth(u / draw) * (1 - drive) : 0;
  const arc = Math.sin(Math.PI * drive) - 0.36 * Math.sin(Math.PI * release);
  const bite = Math.sin(Math.PI * smooth((u - reach) / 0.22));
  const next = {
    stroke,
    lift,
    arc,
    bite,
    dx: (x - 0.5) * stroke,
    dy: (0.5 - y) * stroke,
    left: right ? 0 : stroke,
    right: right ? stroke : 0,
  };
  if (from !== neutral) {
    const mix = smooth(u / (reach * 0.58));
    if (mix < 1) for (const k in next) next[k] = from[k] + (next[k] - from[k]) * mix;
  }
  return next;
}
