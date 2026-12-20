// Aisle of the Damned: how the interface writes numbers.
//   num(12345)     "12,345"     exact, with thousands separators (prices, your purse while it is small)
//   short(1234)    "1.2k"       compact, for tight places (bars, toasts, the purse once it is big): 999, 1.2k, 12.3k, 123k, 1.2M
//   gold(n)        exact below 10,000, compact from there up ("9,999" then "10k", "12.3k")
// Wherever a compact number is shown, the exact one belongs in the tooltip.
const trim = v => (v >= 100 ? String(Math.floor(v)) : v.toFixed(1).replace(/\.0$/, ""));
export function num(n) { n = Math.round(+n || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
export function short(n) {
  n = Math.round(+n || 0);
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a < 1000) return s + a;
  if (a < 1e6) return s + trim(Math.floor(a / 100) / 10) + 'k';
  if (a < 1e9) return s + trim(Math.floor(a / 1e5) / 10) + 'M';
  return s + trim(Math.floor(a / 1e8) / 10) + 'B';
}
export const gold = n => (Math.abs(+n || 0) < 10000 ? num(n) : short(n));
// the purse on the HUD: "9,999g", then "12.3k g" (a thin space, so it never reads as kilograms)
export const purse = n => (Math.abs(+n || 0) < 10000 ? num(n) + 'g' : short(n) + '\u202fg');
// bar text: "1,240 / 3,000" while it fits, "12.4k / 30k" once the numbers get long
export const pair = (v, max) => (Math.max(Math.abs(v), Math.abs(max)) < 10000 ? `${num(v)} / ${num(max)}` : `${short(v)} / ${short(max)}`);
