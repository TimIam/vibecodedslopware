// The pieces, drawn for this page. Each is a 45x45 silhouette; colours come from CSS (--fill, --line).
const base = '<path d="M11 39.5h23v-3.2c0-1.4-1.6-2.3-3.4-2.3H14.4c-1.8 0-3.4.9-3.4 2.3z"/>';
const S = {
  p: `<path d="M22.5 8.5a5.6 5.6 0 0 0-3.6 9.9c-2.9 1.3-4.6 3.4-4.6 5.4h4.6c-.2 4.4-1.7 7.6-4.6 10.2h16.4c-2.9-2.6-4.4-5.8-4.6-10.2h4.6c0-2-1.7-4.1-4.6-5.4a5.6 5.6 0 0 0-3.6-9.9z"/>${base}`,
  r: `<path d="M12 7.5v8.2l3.6 3.1-1.2 15.2h16.2l-1.2-15.2 3.6-3.1V7.5h-4.8v3.4h-3.4V7.5h-4.6v3.4h-3.4V7.5z"/><path d="M15.6 18.8h13.8" fill="none"/>${base}`,
  b: `<circle cx="22.5" cy="6.8" r="2.3"/><path d="M22.5 9.2c-5.4 4-8.5 8.3-8.5 12.4 0 3 1.7 5.1 4.2 6.3-.4 2.4-1.5 4.3-3.4 6.1h15.4c-1.9-1.8-3-3.7-3.4-6.1 2.5-1.2 4.2-3.3 4.2-6.3 0-4.1-3.1-8.4-8.5-12.4z"/><path d="M25.8 13.6l-4.6 6.6M18.2 27.9h8.6" fill="none"/>${base}`,
  n: `<path d="M20.2 6.2l-1.2 4.6c-3.2 1.7-5.3 4.6-6.6 8.3l-3.3 5.2c-.7 1.2-.4 2.5.7 3.3l1.7 1.2c1 .7 2.2.6 3.1-.2l2.5-2.2c1.7-.1 3.3-.6 4.6-1.6-.6 3.6-6.3 5.2-7.3 9.2h19.4c1.2-9.400-.6-19-10.200-23.200z"/><path d="M27.600 14.200c2.400 3.300 3.300 7.300 3 12" fill="none"/><circle class="eye" cx="18.400" cy="16.200" r="1.300"/>${base}`,
  q: `<path d="M9.200 14.200l4.600 14.300c.7 2 .5 3.700-.4 5.500h18.200c-.9-1.800-1.100-3.500-.4-5.500l4.600-14.300-7 7.300-1.100-11.200-5.200 10.200-5.200-10.200-1.100 11.200z"/><path d="M14 28.600h17" fill="none"/><circle cx="8.600" cy="12.600" r="2.200"/><circle cx="17.200" cy="8.500" r="2.200"/><circle cx="27.800" cy="8.500" r="2.200"/><circle cx="36.400" cy="12.600" r="2.200"/>${base}`,
  k: `<path d="M20.900 3.800h3.200v2.700h2.800v3h-2.800v3.300h-3.200V9.500h-2.800v-3h2.800z"/><path d="M22.500 12.600c-2 0-3.500 1.300-4.300 3.100-3.700-1.600-9.200.2-9.200 5.500 0 4.200 3.600 6.200 4.600 9 .4 1.300.3 2.500-.2 3.800h18.200c-.5-1.300-.6-2.500-.2-3.800 1-2.800 4.600-4.800 4.600-9 0-5.300-5.500-7.100-9.200-5.500-.8-1.800-2.300-3.100-4.300-3.100z"/><path d="M22.500 28.400V20c0-1.700-.9-3.300-2.300-4.300M22.500 20c0-1.700.9-3.300 2.300-4.300M13.700 30.200c5.600-2.300 12-2.300 17.600 0" fill="none"/>${base}`,
};
export const PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
export const pieceSvg = (p) => `<svg viewBox="0 0 45 45" class="pc ${p < "a" ? "pw" : "pb"}" aria-hidden="true"><use href="#pc-${p.toLowerCase()}"/></svg>`;
export function installSprite() {
  const d = document.createElement("div");
  d.hidden = true;
  d.innerHTML = `<svg>${Object.entries(S).map(([k, v]) => `<symbol id="pc-${k}" viewBox="0 0 45 45">${v}</symbol>`).join("")}</svg>`;
  document.body.prepend(d);
}
// A small still board, for the library.
export function miniBoard(pos, side, move) {
  let out = '<rect width="360" height="360" class="lt"/>';
  const at = (s) => { const x = s & 7, y = s >> 3; return side === "w" ? [x, y] : [7 - x, 7 - y]; };
  let dark = "";
  for (let s = 0; s < 64; s++) if (((s & 7) + (s >> 3)) % 2) { const [x, y] = at(s); dark += `M${x * 45} ${y * 45}h45v45h-45z`; }
  out += `<path d="${dark}" class="dk"/>`;
  if (move) for (const s of [move.from, move.to]) { const [x, y] = at(s); out += `<rect x="${x * 45}" y="${y * 45}" width="45" height="45" class="hl"/>`; }
  pos.board.forEach((p, s) => { if (p) { const [x, y] = at(s); out += `<use href="#pc-${p.toLowerCase()}" x="${x * 45}" y="${y * 45}" width="45" height="45" class="pc ${p < "a" ? "pw" : "pb"}"/>`; } });
  return `<svg class="mini" viewBox="0 0 360 360" aria-hidden="true">${out}</svg>`;
}
