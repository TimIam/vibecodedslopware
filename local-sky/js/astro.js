// Where the sun and moon are for a date and place. Low-precision formulas
// (about a tenth of a degree for the sun, under a degree for the moon), which is
// far better than the eye can tell in a sky dome.

const RAD = Math.PI / 180, DAY = 86400000, J1970 = 2440588, J2000 = 2451545;
const E = RAD * 23.4397; // obliquity of the ecliptic

const toDays = (date) => date.valueOf() / DAY - 0.5 + J1970 - J2000;
const rightAscension = (l, b) => Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
const declination = (l, b) => Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
const sidereal = (d, lw) => RAD * (280.16 + 360.9856235 * d) - lw;
const azimuth = (H, phi, dec) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altitude = (H, phi, dec) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));

function sunCoords(d) {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F), dt = 385001 - 20905 * Math.cos(M);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: dt };
}

// Azimuth is measured from south, positive toward west (suncalc convention).
export function sunPosition(date, lat, lng) {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date), c = sunCoords(d), H = sidereal(d, lw) - c.ra;
  return { azimuth: azimuth(H, phi, c.dec), altitude: altitude(H, phi, c.dec) };
}

export function moonPosition(date, lat, lng) {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date), c = moonCoords(d), H = sidereal(d, lw) - c.ra;
  let h = altitude(H, phi, c.dec);
  h += RAD * 0.017 / Math.tan(h + RAD * 10.26 / (h + RAD * 5.10)); // refraction
  return { azimuth: azimuth(H, phi, c.dec), altitude: h };
}

// fraction lit (0..1) and phase (0 new, 0.5 full).
export function moonIllumination(date) {
  const d = toDays(date), s = sunCoords(d), m = moonCoords(d), sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI };
}

// Local sidereal angle, used to turn the star field with the earth.
export function siderealAngle(date, lng) { return sidereal(toDays(date), RAD * -lng); }

// Unit vector in world space: +y up, -z north, +x east.
export function toVector(pos) {
  const az = pos.azimuth + Math.PI; // from north, toward east
  const c = Math.cos(pos.altitude);
  return [Math.sin(az) * c, Math.sin(pos.altitude), -Math.cos(az) * c];
}

// A good-enough guess at where the player is, from the browser's time zone alone.
// No permission prompt; "Use my location" in the menu asks for the real thing.
const ZONES = {
  "America/Denver": [39.74, -104.99, "Denver"], "America/Boise": [43.62, -116.2, "Boise"], "America/Phoenix": [33.45, -112.07, "Phoenix"],
  "America/Los_Angeles": [34.05, -118.24, "Los Angeles"], "America/Chicago": [41.88, -87.63, "Chicago"], "America/New_York": [40.71, -74.01, "New York"],
  "America/Anchorage": [61.22, -149.9, "Anchorage"], "Pacific/Honolulu": [21.31, -157.86, "Honolulu"], "America/Toronto": [43.65, -79.38, "Toronto"],
  "America/Vancouver": [49.28, -123.12, "Vancouver"], "America/Mexico_City": [19.43, -99.13, "Mexico City"], "America/Sao_Paulo": [-23.55, -46.63, "São Paulo"],
  "America/Argentina/Buenos_Aires": [-34.6, -58.38, "Buenos Aires"], "Europe/London": [51.51, -0.13, "London"], "Europe/Dublin": [53.35, -6.26, "Dublin"],
  "Europe/Paris": [48.86, 2.35, "Paris"], "Europe/Berlin": [52.52, 13.4, "Berlin"], "Europe/Madrid": [40.42, -3.7, "Madrid"], "Europe/Rome": [41.9, 12.5, "Rome"],
  "Europe/Amsterdam": [52.37, 4.9, "Amsterdam"], "Europe/Stockholm": [59.33, 18.07, "Stockholm"], "Europe/Oslo": [59.91, 10.75, "Oslo"],
  "Europe/Helsinki": [60.17, 24.94, "Helsinki"], "Europe/Warsaw": [52.23, 21.01, "Warsaw"], "Europe/Moscow": [55.76, 37.62, "Moscow"],
  "Africa/Cairo": [30.04, 31.24, "Cairo"], "Africa/Johannesburg": [-26.2, 28.05, "Johannesburg"], "Africa/Lagos": [6.52, 3.38, "Lagos"],
  "Asia/Dubai": [25.2, 55.27, "Dubai"], "Asia/Kolkata": [28.61, 77.21, "Delhi"], "Asia/Shanghai": [31.23, 121.47, "Shanghai"],
  "Asia/Tokyo": [35.68, 139.69, "Tokyo"], "Asia/Seoul": [37.57, 126.98, "Seoul"], "Asia/Singapore": [1.35, 103.82, "Singapore"],
  "Australia/Sydney": [-33.87, 151.21, "Sydney"], "Australia/Perth": [-31.95, 115.86, "Perth"], "Pacific/Auckland": [-36.85, 174.76, "Auckland"],
};

export function guessPlace(now = new Date()) {
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  if (ZONES[tz]) { const [lat, lng, name] = ZONES[tz]; return { lat, lng, name, source: "time zone" }; }
  // Unknown zone: the middle of its offset band, at a mid-northern latitude.
  const lng = -now.getTimezoneOffset() / 60 * 15;
  return { lat: 40, lng, name: tz ? tz.split("/").pop().replace(/_/g, " ") : "your time zone", source: "time zone" };
}
