// The chart and the outdoor fields use the same mainland outline.
import { ZONES } from './world.js';

export const isle = z => z.region === 'lanternmere';

// ---------------------------------------------------------------- geometry
function hullOf(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cross(lo.at(-2), lo.at(-1), q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cross(up.at(-2), up.at(-1), q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
export const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

const land = ZONES.filter(z => !isle(z));
export const mainland = hullOf(land.map(z => z.pos));

// North, south, west, east. The chart gives each mainland zone a painted
// radius of 66–79 units, with a land bridge between neighbours. Sample just
// beyond that paint, accounting for other zones that reach beyond the hull.
export const directions = [[0,-1], [0,1], [-1,0], [1,0]];
export function coastalSides(zone) {
  return directions.map(([dx,dz]) => {
    if (isle(zone)) return true;
    const x = zone.pos[0] + 84*dx, z = zone.pos[1] + 84*dz;
    return !inPoly(mainland,x,z) && !land.some(p => Math.hypot(p.pos[0]-x,p.pos[1]-z) < 72);
  });
}

// Distance along the outer normal. A signed value keeps the swash at the
// walkable edge even though the beach slopes down from slightly inland.
export function seaDistance(sides, x, z, hx, hz) {
  return Math.max(sides[0] ? -z-hz : -Infinity, sides[1] ? z-hz : -Infinity,
    sides[2] ? -x-hx : -Infinity, sides[3] ? x-hx : -Infinity);
}
