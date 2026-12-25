// Track map as a closed Catmull-Rom loop; returns sampler p(t) for t in [0,1).
export function trackPath(points, samples = 240) {
  const n = points.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < 20; k++) {
      const t = k / 20, t2 = t * t, t3 = t2 * t;
      pts.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  // arc-length table
  const L = [0];
  for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = L[L.length - 1];
  const out = [];
  let j = 0;
  for (let s = 0; s < samples; s++) {
    const d = s / samples * total;
    while (L[j + 1] < d) j++;
    const f = (d - L[j]) / (L[j + 1] - L[j] || 1), a = pts[j], b = pts[(j + 1) % pts.length];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return t => out[Math.floor(((t % 1) + 1) % 1 * samples) % samples];
}

// High-density race monitor. Use the same distance parameter as the lap sim.
// Pit traffic follows a parallel service road from 93% to 5% of a lap.
export function racingLine(track){
  const curve=trackPath(track.map,10000);
  // All six loops begin at the last bend. Move timing zero onto the straight.
  let offset=0;
  while(offset<.21 && curve(offset)[0]<.48) offset+=1/2400;
  return t=>curve(t+offset);
}

export const TRACK_WIDTH = 415;
const courses = new WeakMap();
export function courseFor(track) {
  if (courses.has(track)) return courses.get(track);
  const P = racingLine(track),
    [cx, cy] = P(0);
  const sample = (t) => {
    const [x, y] = P(t);
    const flat = Math.max(0, Math.min(1, (Math.abs(t - Math.round(t)) - 0.073) / 0.043));
    return [(x - cx) * TRACK_WIDTH, -13 + Math.min(0, y - cy) * 162 * flat * flat * (3 - 2 * flat)];
  };
  const N = 512;
  const nodes = Array.from({ length: N }, (_, i) => sample(i / N));
  const metres = nodes.reduce((sum,[x,z],i) => {
    const [a,b] = nodes[(i+1)%N];
    return sum + Math.hypot(x-a,z-b);
  },0);
  const scale = (track.length || metres) / metres;
  for (const n of nodes) {
    n[0] *= scale;
    n[1] = -13 + (n[1]+13)*scale;
  }
  const point = (t) => {
    const k = (t - Math.floor(t)) * N,
      i = Math.floor(k) % N,
      p = nodes[i],
      q = nodes[(i + 1) % N],
      f = k - Math.floor(k);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };
  // Invert the straight so every slot has the same physical spacing on all six circuits.
  function slotDistance(slot) {
    const x = gridX(slot);
    let a = -.11, b = 0;
    for(let i=0;i<22;i++){
      const t = (a+b)/2;
      if(point(t)[0]<x) a=t;
      else b=t;
    }
    return (a+b)/2;
  }
  const course = {nodes, point, slotDistance};
  courses.set(track,course);
  return course;
}
export const gridX = slot => -4.5 - slot*7.5;
export const gridLane = slot => slot%2 ? 2.05 : -2.05;
