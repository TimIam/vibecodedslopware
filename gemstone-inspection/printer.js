// The laboratory's report as an old dot-matrix printer puts it on paper: seven pins, continuous paper with sprocket holes, tear lines and pale green bars.
// Five columns of seven dots for each sign, the lowest bit on top, from the space to Z.
const FONT = '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0008070300 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0040300000 0808080808 0000606000 2010080402 3E5149453E 00427F4000 7249494946 2141494D33 1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43'
  .split(' ').map(s => s.match(/../g).map(x => parseInt(x, 16)));
export const COLUMNS = 56, PER_PAGE = 33;      // lines from one tear line to the next
const DOT = 2.4, LINE = 11, EDGE = 44, SIDE = 14;      // canvas points for each dot, dots for each line, the strip with the holes, white beside the text
export const paper = lines => ({ width: Math.round(COLUMNS * 6 * DOT + 2 * (EDGE + SIDE)), height: Math.round((lines + 3) * LINE * DOT) });

export function print(canvas, text) {
  const lines = text.replace(/\n$/, '').split('\n'), size = paper(lines.length), x = canvas.getContext('2d'), w = canvas.width = size.width, h = canvas.height = size.height, row = LINE * DOT;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#fbfaf3'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#e3f0e0'; for (let y = row * 1.5; y < h; y += row * 6) x.fillRect(EDGE, y, w - 2 * EDGE, row * 3);
  // the strips with the holes, each behind a line of small cuts
  x.fillStyle = '#c3c3b8'; for (let y = 3; y < h; y += 7) for (const at of [EDGE, w - EDGE]) x.fillRect(at - 0.5, y, 1.2, 3.4);
  for (let y = row * 0.9; y < h; y += row * 1.5) for (const at of [EDGE / 2, w - EDGE / 2]) { x.beginPath(); x.arc(at, y, 8, 0, 7); x.fillStyle = '#16181f'; x.fill(); x.strokeStyle = '#d5d4c8'; x.lineWidth = 1.5; x.stroke(); }
  for (let y = row * PER_PAGE; y < h - row; y += row * PER_PAGE) { x.fillStyle = '#b5b5aa'; for (let i = 0; i < w; i += 9) x.fillRect(i, y - 0.6, 5, 1.2); }
  // the ribbon is a little worn: pins print with uneven strength, and every other line runs back a hair out of step
  lines.forEach((line, n) => {
    const top = (n + 1.5) * row, off = n % 2 ? 0.5 : 0, worn = 0.80 + 0.14 * rnd();
    [...line].forEach((c, i) => (FONT[c.toUpperCase().charCodeAt(0) - 32] || FONT[31]).forEach((bits, k) => {
      for (let b = 0; b < 7; b++) if (bits >> b & 1) { x.fillStyle = `rgba(38,34,58,${worn * (0.86 + 0.14 * rnd())})`; x.beginPath(); x.arc(EDGE + SIDE + (i * 6 + k + 0.5) * DOT + off, top + (b + 0.5) * DOT, DOT * 0.6, 0, 7); x.fill(); }
    }));
  });
}
