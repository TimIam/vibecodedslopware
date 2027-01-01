// The Endgame is 3D: what stands in front of the boss. One rule for every map, asked by world3d.js for the props it
// draws and by the levels that draw their own (castle.js, city.js): something goes see-through only when more than
// three quarters of the boss's model is hidden, and never in first or third person. Several things hiding the boss
// between them count together, and only those that hide a part of it fade.

const FADED = 0.3, HIDE = 0.75, SHOW = 0.66;   // (once faded, a thing stays so until less than SHOW is hidden)

// points over the boss's body: five along it, three across, four heights
const AT = [];
for (const f of [-11, -5, 1, 7, 13]) for (const s of [-5, 0, 5]) for (const h of [2.5, 7, 11.5, 16]) AT.push([f, s, h]);
const N = AT.length, pts = AT.map(() => [0, 0, 0]), lost = new Uint8Array(N);

let cam = null, bx = 0, by = 0, share = 0, hidden = false, of = null;

// once a frame, before anything asks. perspective: first or third person
export function coverBegin(g, camera, perspective) {
  let n = 0;
  if (of === g) for (let i = 0; i < N; i++) n += lost[i];
  share = n / N; of = g; lost.fill(0);
  hidden = share > (hidden ? SHOW : HIDE);
  const b = g?.boss;
  cam = !perspective && b && !b.dead ? camera || null : null;
  if (!cam) { hidden = false; return; }
  const c = Math.cos(b.face || 0), s = Math.sin(b.face || 0), z = Math.max(0, b.z || 0);
  bx = b.x; by = b.y;
  for (let i = 0; i < N; i++) { const [f, r, h] = AT[i], p = pts[i]; p[0] = b.x + c * f - s * r; p[1] = h + z; p[2] = b.y + s * f + c * r; }
}
export const coverShare = () => share;   // (how much of the boss was hidden in the last frame: for the tests)

// does the line from the camera to a point pass through this box?
function crosses(p, x0, x1, h0, h1, z0, z1) {
  let t0 = 0, t1 = 0.985;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? cam.x : k === 1 ? cam.y : cam.z, d = p[k] - o, lo = k === 0 ? x0 : k === 1 ? h0 : z0, hi = k === 0 ? x1 : k === 1 ? h1 : z1;
    if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; }
    let a = (lo - o) / d, b = (hi - o) / d;
    if (a > b) { const s = a; a = b; b = s; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  return true;
}

// what a standing thing should fade to: w × d on the ground at (x, y), `top` high. shape: 'flat' a wall or a tower,
// full to the top; 'roof' narrows to a ridge along x; 'tree' is a trunk under a crown
export function coverFade(x, y, w, d, top, shape = 'flat') {
  // (nothing beside the boss, north of it or well south of it can be in the way)
  if (!cam || top < 8 || y + d / 2 < by - 16 || y - d / 2 > by + 24 + top || Math.abs(x - bx) > w / 2 + 40) return 1;
  const hw = w / 2, hd = d / 2, eave = shape === 'roof' ? top * 0.55 : top, foot = shape === 'tree' ? top * 0.3 : 0;
  let m = false;
  for (let i = 0; i < N; i++) {
    const p = pts[i];
    if (crosses(p, x - hw, x + hw, foot, eave, y - hd, y + hd) || (shape === 'roof' && crosses(p, x - hw, x + hw, eave, top * 0.94, y - hd * 0.45, y + hd * 0.45))) { m = true; lost[i] = 1; }
  }
  return hidden && m ? FADED : 1;
}
