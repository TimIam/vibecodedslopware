// Aisle of the Damned: what a waypoint looks like, on the local map and on the minimap. The rules are js/waypoints.js.
// A pin in the colour of whoever set it: yours has a flag in it, a groupmate's the first letter of their name.
const INK = '#0f2a2e';
/** The pin with its tip at 0,0, about 24 high at k = 1. turn: which way the tip points (0: down). The sign in it stays upright. */
export function pin(c, w, k = 1, turn = 0) {
  c.save(); c.scale(k, k); c.lineJoin = 'round'; c.lineCap = 'round';
  c.save(); c.rotate(turn);
  c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-3, -6, -8.5, -9, -8.5, -15); c.arc(0, -15, 8.5, Math.PI, 0); c.bezierCurveTo(8.5, -9, 3, -6, 0, 0); c.closePath();
  c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = w.color; c.fill();
  c.restore();
  c.translate(15 * Math.sin(turn), -15 * Math.cos(turn));
  c.fillStyle = c.strokeStyle = INK;
  if (w.mine) { c.lineWidth = 2; c.beginPath(); c.moveTo(-2.6, 5.4); c.lineTo(-2.6, -5.4); c.stroke(); c.beginPath(); c.moveTo(-2.6, -5.4); c.lineTo(5, -2.4); c.lineTo(-2.6, .8); c.closePath(); c.fill(); }
  else { c.font = '800 13px "Trebuchet MS",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText([...String(w.name)][0]?.toUpperCase() || '?', 0, 4.6); }
  c.restore();
}
/** On the minimap: the tip at the spot, or, when it is farther than the map shows, the pin at the rim with its tip outward. */
export function minimap(cx, G, dirOf, scale, R) {
  for (const w of G.waypoints.list()) {
    const dx = w.x - G.hero.x, dz = w.z - G.hero.z, d = Math.hypot(dx, dz) * scale, [sx, sy] = dirOf(dx, dz), far = d > R - 3;
    cx.save(); cx.translate(sx * (far ? R - 1 : d), sy * (far ? R - 1 : d)); pin(cx, w, 0.72, far ? Math.atan2(sy, sx) - Math.PI / 2 : 0); cx.restore();
  }
}
/** For the world map (js/ui-map.js). */
export const ICON = `<path d="M0 8C-1.6 3.6-6 2-6-2.400A6 6 0 0 1 6-2.400C6 2 1.6 3.6 0 8Z" fill="#74f3ff" stroke="${INK}" stroke-width="1.3"/><path d="M-1.6 1V-6L3.4-4L-1.6-2" fill="${INK}" stroke="${INK}"/>`;
