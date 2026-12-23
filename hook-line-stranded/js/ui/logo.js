// The game's own lettering, drawn as strokes: no font. STRANDED stands in the sea, bent by the water it stands in.
const G = {
  H: [64, 'M10 0V100M54 0V100M10 50H54'],
  O: [72, 'M36 9C16 9 10 26 10 50S16 91 36 91 62 74 62 50 56 9 36 9Z'],
  K: [66, 'M10 0V100M57 0 14 58M27 42 60 100'],
  ',': [22, 'M11 86V98L3 116'],
  L: [54, 'M10 0V91H52'],
  I: [20, 'M10 0V100'],
  N: [68, 'M10 100V2L58 98V0'],
  E: [56, 'M53 9H10V91H53M10 50H46'],
  '&': [74, 'M70 99 21 36C9 20 20 8 31 8S51 22 40 34L22 48C2 62 8 92 31 92 50 92 60 76 62 56'],
  S: [62, 'M55 27C53 14 44 9 32 9 18 9 10 17 10 28 10 54 54 44 54 71 54 84 44 91 31 91 18 91 9 85 7 71'],
  T: [60, 'M0 9H60M30 9V100'],
  R: [64, 'M10 100V9H32C61 9 61 55 32 55H10M33 55 58 100'],
  A: [70, 'M4 100 35 2 66 100M17 68H53'],
  D: [68, 'M10 9V91H27C68 91 68 9 27 9Z'],
};
function word(text, gap) {
  let x = 0, out = ''; const at = [];
  for (const c of text) { if (c === ' ') { x += 30; continue; } const [w, d] = G[c]; at.push(x); out += `<path transform="translate(${x} 0)" d="${d}"/>`; x += w + gap; }
  return { svg: out, w: x - gap, at };
}
const wave = (y, amp, from, to, step) => { let d = `M${from} ${y}`; for (let x = from; x < to; x += step) d += `q${step / 4} ${-amp} ${step / 2} 0t${step / 2} 0`; return d; };
export function logo() {
  const a = word('HOOK, LINE &', 12), b = word('STRANDED', 17), W = 700;
  const sa = W / a.w, sb = W / b.w, y2 = 100 * sa + 44, level = y2 + 66 * sb, bottom = y2 + 100 * sb;
  const surf = wave(level, 5, -160, W + 160, 80);
  // the line runs in from the left, threads both Os like rod guides, and drops off the end to a hook in the water
  const ox = i => (a.at[i] + 36) * sa, my = 50 * sa, hx = W + 50;
  const line = `M-40 -10C10 ${my + 10} ${ox(1) - 60} ${my + 6} ${ox(1)} ${my}S${ox(2) - 20} ${my - 8} ${ox(2)} ${my - 2}`;
  return `<svg class="logo" viewBox="-26 -18 ${W + 100} ${Math.round(bottom + 40)}" role="img" aria-label="Hook, Line and Stranded">
  <defs>
    <clipPath id="hls-above"><path d="${surf}V-60H-160Z"/></clipPath>
    <clipPath id="hls-below"><path d="${surf}V400H-160Z"/></clipPath>
    <linearGradient id="hls-deep" x1="0" x2="0" y1="0" y2="100" gradientUnits="userSpaceOnUse"><stop offset=".6" stop-color="#e8fffb" stop-opacity=".62"/><stop offset="1" stop-color="#9fe" stop-opacity=".14"/></linearGradient>
  </defs>
  <g fill="none" stroke="#ff6a3d" stroke-linecap="round">
    <path stroke-width="3.2" d="${line}M${ox(2)} ${my - 2}C${W * 0.6} ${my + 30} ${hx - 8} -30 ${hx} ${y2 + 10}"/>
    <path stroke-width="6" stroke-linejoin="round" d="M${hx} ${y2 + 14}V${bottom - 18}a17 17 0 0 1 -34 0v-12l12 9"/><circle stroke-width="4" cx="${hx}" cy="${y2 + 8}" r="5"/>
  </g>
  <g fill="none" stroke="#f4f8f2" stroke-width="18" stroke-linejoin="miter" stroke-miterlimit="2.5">
    <g transform="scale(${sa})">${a.svg}</g>
    <g clip-path="url(#hls-above)"><g transform="translate(0 ${y2}) scale(${sb})">${b.svg}</g></g>
    <g clip-path="url(#hls-below)" stroke="url(#hls-deep)"><g transform="translate(9 ${y2 + 3}) scale(${sb} ${sb * 0.96})">${b.svg}</g></g>
  </g>
  <path d="${wave(level, 5, 0, W, 80)}" transform="translate(-14 0)" fill="none" stroke="#f4f8f2" stroke-width="2.5" opacity=".9"/>
</svg>`;
}
