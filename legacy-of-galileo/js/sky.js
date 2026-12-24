// Where things really are. Jupiter, its moons and the bright planets for a given date, seen from Jupiter. Pure maths, no drawing.
// Planets: JPL approximate elements for 3000 BC to 3000 AD. Moons: Lieske's mean longitudes. Star file: tools/build-stars.py.
const D = Math.PI / 180, { sin, cos, atan2, hypot, sqrt, log10, acos } = Math;
const EL = {
  venus: [[0.72332102, 0.00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496], [-2.6e-7, -5.107e-5, 0.00043494, 58517.8156026, 0.05679648, -0.27274174]],
  earth: [[1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389], [-3e-8, -3.661e-5, -0.01337178, 35999.37306329, 0.3179526, -0.24123856]],
  mars: [[1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984], [9.7e-7, 9.149e-5, -0.00724757, 19140.29934243, 0.45223625, -0.26852431]],
  jupiter: [[5.20248019, 0.0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654], [-2.864e-5, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619], [-0.00012452, 0.0606406, -0.35635438, 38.35125]],
  saturn: [[9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702], [-3.065e-5, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002], [0.00025899, -0.13434469, 0.87320147, 38.35125]],
};
export function julian(y, m, d) { if (m < 3) { y--; m += 12; } const A = Math.floor(y / 100); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + 2 - A + Math.floor(A / 4) - 1524.5; }
// Heliocentric, J2000 ecliptic, AU
export function planet(name, jd) { const T = (jd - 2451545) / 36525, [p, q, x] = EL[name], [a, e, I, L, w, O] = p.map((v, i) => v + q[i] * T); let M = L - w; if (x) M += x[0] * T * T + x[1] * cos(x[3] * T * D) + x[2] * sin(x[3] * T * D); M = (M % 360) * D; let E = M; for (let i = 0; i < 20; i++) E = M + e * sin(E); const X = a * (cos(E) - e), Y = a * sqrt(1 - e * e) * sin(E), o = (w - O) * D, n = O * D, i = I * D; return [(cos(o) * cos(n) - sin(o) * sin(n) * cos(i)) * X - (sin(o) * cos(n) + cos(o) * sin(n) * cos(i)) * Y, (cos(o) * sin(n) + sin(o) * cos(n) * cos(i)) * X - (sin(o) * sin(n) - cos(o) * cos(n) * cos(i)) * Y, sin(o) * sin(i) * X + cos(o) * sin(i) * Y]; }
// Jupiter's own frame: z along its north pole (IAU: RA 268.057, Dec 64.495), x towards the March equinox along its equator
const EPS = 23.4392911 * D, eq2ec = ([x, y, z]) => [x, y * cos(EPS) + z * sin(EPS), -y * sin(EPS) + z * cos(EPS)], radec = (ra, de) => eq2ec([cos(de * D) * cos(ra * D), cos(de * D) * sin(ra * D), sin(de * D)]);
const Z = radec(268.056595, 64.495303), h = hypot(1 - Z[0] * Z[0], Z[0] * Z[1], Z[0] * Z[2]), X = [(1 - Z[0] * Z[0]) / h, -Z[0] * Z[1] / h, -Z[0] * Z[2] / h], Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
export const toJove = (v) => [X, Y, Z].map((a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]), fromRaDec = (ra, de) => toJove(radec(ra, de));
// Mean longitudes of the four moons, J2000 degrees
const MOON = [[106.07719, 203.48895579], [175.73161, 101.374724735], [120.55883, 50.317609207], [84.44459, 21.571071177]];
export const moonLon = (k, jd) => (MOON[k][0] + 0.698 + (MOON[k][1] * (jd - 2443000.5)) % 360) * D;
// Everything the game needs for a date. sun: the direction the game keeps its Sun in. turn: add this to a real longitude to get the game's.
export function skyAt(jd, sun) { const J = planet("jupiter", jd), s = toJove(J.map((v) => -v)), turn = sun - atan2(s[1], s[0]); const planets = [["venus", -4.4, 0xfff6e0], ["earth", -3.99, 0xbcd4ff], ["mars", -1.6, 0xffb083], ["saturn", -8.9, 0xffe9c0]].map(([n, H, color]) => { const p = planet(n, jd), d = p.map((v, i) => v - J[i]), r = hypot(...p), l = hypot(...d), f = acos((p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / r / l), lit = (sin(f) + (Math.PI - f) * cos(f)) / Math.PI; return { name: n, dir: toJove(d.map((v) => v / l)), mag: H + 5 * log10(r * l) - 2.5 * log10(Math.max(1e-3, lit)), color }; }); return { turn, planets, moons: [0, 1, 2, 3].map((k) => moonLon(k, jd) + turn) }; }
