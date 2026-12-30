// How things stand on sloping ground (docs/TERRAIN.md). Pure: no DOM, no three.
//   levelOver(land, f, room = 0.6)       metres between the lowest and the highest ground under a rectangle { x, z, w, d, rot (0 or a quarter turn) }
//   fall(land, x, z, r)                  the same under a circle
//   standOn(land, name, x, z, rot, s)    { y, tilt, tiltZ }: what is loose or low (a log, a fence, a cart) lies along the slope; what is upright
//                                        (a tree, a sign, a tower) stays upright, let into the ground so that its low side does not hang in the air
//   sunkIn(land, l)                      a landmark { model, x, z, s }: how far it is let into the ground (0 or less) so that no side of it hangs
import { SOLID } from './solid-data.js';

export const FIELD_FALL = 0.4, UPRIGHT = /^(tree|lamp|totem|standing_stone|obelisk|statue|scarecrow|billboard|scaffold|toll_tower|windmill|chimney|frost_banner|milestone|gravestone|signpost|tusk_arch|ice_spike|ruin|tent|shadow_house|burnt_frame|mine_frame|crypt|shrine|stall|snow(?!_drift)|salt_crystal|rock_spire|coral|cactus|gate_arch|dun_|chicken|gull|ox$|well$|bench$)/;
const RUN = /^(fence|terrace_wall)/;
const TURN = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), STEEP = 0.7, DEEP = 1;

export function levelOver(land, f, room = 0.6, most = Infinity) {      // (past most it stops counting)
  if (!land) return 0;
  const [hw, hd] = f.rot ? [f.d / 2 + room, f.w / 2 + room] : [f.w / 2 + room, f.d / 2 + room]; let lo = 1e9, hi = -1e9;
  const look = (n, m) => { for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) { const h = land.at(f.x + i / n * hw, f.z + j / m * hd); if (h < lo) lo = h; if (h > hi) hi = h; if (hi - lo > most) return false; } return true; };
  if (look(1, 1)) look(Math.ceil(hw / 0.75), Math.ceil(hd / 0.75));      // most hillsides show at their corners
  return hi - lo;
}
export function fall(land, x, z, r) {
  if (!land) return 0;
  let lo = land.at(x, z), hi = lo; for (const [c, s] of TURN) { const h = land.at(x + c * r, z + s * r); if (h < lo) lo = h; if (h > hi) hi = h; }
  return hi - lo;
}
export const footOf = (name, s = 1) => { const d = SOLID[name]; return Math.min(3, Math.max(0.2, !d ? 0.5 * s : (d.trunk || d.r || Math.hypot(d.hw || 0, d.hd || 0) || 0.5) * s)); };
export function standOn(land, name, x, z, rot = 0, s = 1) {
  const r = footOf(name, s), y0 = land.at(x, z), h = TURN.map(([c, n]) => land.at(x + c * r, z + n * r)), lo = Math.min(...h);
  if (y0 - lo < 0.01 && Math.max(...h) - y0 < 0.01) return { y: y0, tilt: 0, tiltZ: 0 };
  if (UPRIGHT.test(name)) return { y: Math.max(y0 - DEEP, Math.min(y0, lo)), tilt: 0, tiltZ: 0 };
  let gx = 0, gz = 0; TURN.forEach(([c, n], i) => { gx += h[i] * c / (4 * r); gz += h[i] * n / (4 * r); });
  if (RUN.test(name)) { const c = Math.cos(rot), n = Math.sin(rot), along = gx * c - gz * n; gx = along * c; gz = -along * n; }      // it climbs with the ground but leans to neither side
  const g = Math.hypot(gx, gz), k = g > STEEP ? STEEP / g : 1; gx *= k; gz *= k;
  let over = 0; TURN.forEach(([c, n], i) => { over = Math.max(over, y0 + (gx * c + gz * n) * r - h[i]); });      // where it would still hang
  const c = Math.cos(rot), n = Math.sin(rot), l = Math.sqrt(1 + gx * gx + gz * gz), nx = (-gx * c + gz * n) / l, nz = (-gx * n - gz * c) / l;
  return { y: y0 - Math.min(DEEP, over * 0.7), tilt: Math.atan2(nz, 1 / l), tiltZ: Math.asin(-nx) };
}
/** On top of the lift every object gets from js/land-view.js, so never the height of the land itself. */
export function sunkIn(land, l) { return land ? Math.max(-DEEP, Math.min(0, -levelBelow(land, l.x, l.z, (/house/.test(l.model) && !/warehouse/.test(l.model) ? 3.5 : 6) * (l.s || 1)))) : 0; }
function levelBelow(land, x, z, r) { const y0 = land.at(x, z); let lo = y0; for (const k of [0.5, 1]) for (const [c, s] of TURN) lo = Math.min(lo, land.at(x + c * r * k, z + s * r * k)); return y0 - lo; }
