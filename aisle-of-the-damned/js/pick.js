// What is under the pointer, seen from the ground. From above everybody is small and a spot at the knees will do
// (main.js pickNear); from the ground somebody three metres off is half the picture, so the whole body counts, and of two
// in a line the nearer one is meant. Enemies, townsfolk, doors, loot and other players all go through here, and the
// crosshair asks the same question as the click: what lights it up is what a click gets.
//   bodies(o)            the upright shapes of a thing: [{ x, y, z, top, wide }] (metres; y: its foot; wide: half its width)
//   project(x, y, z)     [screen x, screen y, in front of the camera]
//   blocked(x, y, z)     a wall is in the way
//   near, far            metres from the camera, on the ground: nothing nearer and nothing farther counts
// Returns { it, d } (d: metres from the camera, a little more toward the edge of the body), or null.
const TOUCH = 22;            // pixels round the middle of a thing that always count, however far off it is
export function under(list, cx, cy, { bodies, project, eye, blocked = () => false, near = 0, far = 1e9, touch = TOUCH }) {
  let best = null, bd = 1e9;
  for (const it of list) for (const b of bodies(it)) {
    const away = Math.hypot(b.x - eye.x, b.z - eye.z); if (away < near || away > far || away > bd) continue;
    const y = b.y || 0; let [x1, y1, up] = project(b.x, y + b.top, b.z), [x0, y0, down] = project(b.x, y + Math.min(0.1, b.top / 2), b.z);
    if (!up) continue; if (!down) { x0 = x1; y0 = 1e4; }                      // so close that its feet are behind the picture: it goes down out of it
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((cx - x0) * dx + (cy - y0) * dy) / l2));
    const off = Math.hypot(cx - x0 - dx * t, cy - y0 - dy * t), r = Math.max(touch, down ? Math.sqrt(l2) * (b.wide ?? b.top * 0.33) / b.top : 0); if (off > r) continue;
    const d = away + off / r * 1.5; if (d < bd && !blocked(b.x, y + b.top * 0.6, b.z)) { bd = d; best = it; }
  }
  return best && { it: best, d: bd };
}
