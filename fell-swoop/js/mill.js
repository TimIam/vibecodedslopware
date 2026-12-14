// All costs are timber. Cutting progress is cumulative and never spent.
export const gear = [
  ['Bare fists', 0, 1, 'punch'],
  ['Hatchet', 25, 5, 'chop'],
  ['Felling axe', 350, 20, 'chop'],
  ['Crosscut saw', 3500, 90, 'saw'],
  ['Chainsaw', 40000, 400, 'saw'],
  ['Twin-engine saw', 420000, 1750, 'saw'],
  ['Disc mulcher', 4800000, 8000, 'grind'],
  ['Feller buncher', 48000000, 36000, 'cut'],
  ['Mega harvester', 440000000, 165000, 'cut'],
];
export const upgrades = [
  ['Loggers', 'crew', 45, 8, 8, '+1 automatic hit per second'],
  ['Power', 'power', 12, 5, 12, '+50% base power on every hit'],
  ['Speed', 'speed', 85, 7, 7, '+0.5 hits per second on assisted swings'],
  ['Precision', 'target', 120, 8, 7, '+5% chance of a triple hit'],
  ['Double shifts', 'clock', 1500, 9, 6, '+50% base logger speed'],
  ['Rhythm', 'layers', 750, 8, 6, '+25% maximum combo bonus'],
];
export const layers = [
  ['Outer bark', 100],
  ['Inner bark', 1000],
  ['Cambium', 9000],
  ['Sapwood', 85000],
  ['Summer rings', 800000],
  ['Winter rings', 8000000],
  ['Heartwood', 80000000],
  ['Core', 700000000],
  ['Last fibers', 4500000000],
];
export const goal = layers.at(-1)[1];
export const fresh = (trees = 0) => ({
  trees,
  bank: 0,
  cut: 0,
  tier: 0,
  levels: upgrades.map(() => 0),
  hits: 0,
  elapsed: 0,
  time: 0,
});
export const cost = (s, i) => upgrades[i][2] * upgrades[i][3] ** s.levels[i];
export const power = (s) => Math.round(gear[s.tier][2] * (1 + s.levels[1] * 0.5) * (1 + s.trees * 0.25));
export const speed = (s) => 3 + s.levels[2] * 0.5;
export const rate = (s) => power(s) * s.levels[0] * (1 + s.levels[4] * 0.5);
export const layer = (s) => {
  const i = layers.findIndex(([, end]) => s.cut < end);
  return i < 0 ? layers.length - 1 : i;
};
export function fraction(s) {
  const i = layer(s),
    last = layers[i - 1]?.[1] || 0;
  return (s.cut - last) / (layers[i][1] - last);
}
export function buy(s, tab, i) {
  if (s.cut >= goal) return false;
  if (tab === 0) {
    if (i !== s.tier + 1 || !gear[i] || s.bank < gear[i][1]) return false;
    s.bank -= gear[i][1];
    s.tier = i;
  } else {
    if (!upgrades[i] || s.levels[i] >= upgrades[i][4] || s.bank < cost(s, i) || (i === 4 && !s.levels[0]))
      return false;
    s.bank -= cost(s, i);
    s.levels[i]++;
  }
  return true;
}
export function earn(s, amount, manual = false) {
  // Save the last strike for the player, even when a whole shift ran offline.
  const earned = Math.max(0, Math.min(amount, goal - (manual ? 0 : 1) - s.cut));
  s.cut += earned;
  s.bank += earned;
  return earned;
}
export function hit(s, combo, focus, force = 1) {
  const critical = focus || Math.random() < s.levels[3] * 0.05;
  const chain = 1 + Math.min(combo / 20, 1) * (0.5 + s.levels[5] * 0.25);
  const n = Math.round(power(s) * force * chain * (critical ? 3 : 1));
  s.hits++;
  return { amount: earn(s, n, true), critical, chain };
}
export function restore(data, now) {
  try {
    const s = JSON.parse(data);
    if (
      !Number.isInteger(s.tier) ||
      !gear[s.tier] ||
      s.levels.length !== upgrades.length ||
      s.levels.some((v, i) => !Number.isInteger(v) || v < 0 || v > upgrades[i][4]) ||
      !['bank', 'cut', 'trees', 'time', 'elapsed', 'hits'].every((k) => Number.isFinite(s[k]) && s[k] >= 0) ||
      s.cut > goal ||
      s.bank > s.cut
    )
      throw Error('invalid');
    const away = Math.max(0, Math.min(14400, (now - s.time) / 1000));
    const earned = earn(s, rate(s) * away);
    return { s, earned };
  } catch {
    return { s: fresh(), earned: 0 };
  }
}
