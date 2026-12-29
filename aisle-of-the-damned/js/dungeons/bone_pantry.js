// dun_bone_pantry: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A crypt that is a larder: halls and chapels with a little give in their walls, open graves, a grave trench under a spine.
import { addSolid, doorOf, gradient, pitAt, rockAt, segDist } from '../cave.js';

const CAM = -Math.PI * 0.75, VIOLET = '#a678ff', CANDLE = '#ffae58', hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
// The set pieces (js/dungeons/bone_pantry-view.js draws them). floor.sets: [{ kind, room, x, z, rot, ... }]; rot turns +z to the front.
// Each one is made solid here with a few circles, so what is seen is what is bumped into. Most stand against a wall, best one
// that faces the classic camera; every den and side room gets one, in a smaller shape where the big one would close the way.
function dress(floor, { r, free }) {
  const sets = floor.sets = [], TAU = Math.PI * 2, links = floor.links;
  const way = (x, z) => { let d = 99; for (const l of links) for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i])); return d; };
  const turn = (x, z, rot, lx, lz) => { const c = Math.cos(rot), s = Math.sin(rot); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const put = (kind, room, x, z, rot, solids, more) => {
    const s = { kind, room, x, z, rot, seed: r.int(0, 9999), ...more }; sets.push(s);
    for (const [lx, lz, q] of solids) { const [X, Z] = turn(x, z, rot, lx, lz); addSolid(floor, { x: X, z: Z, r: q }); floor.busy.push([X, Z, q + 0.3]); } return s;
  };
  // the wall of a room, all the way round: [x, z] on the rock line, the way out of it, the angle it is seen at from the middle
  const wallOf = n => { const out = []; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, dx = Math.cos(a), dz = Math.sin(a); let q = 1; while (q < n.r + 6 && rockAt(floor, n.cx + dx * q, n.cz + dz * q) > 0.05) q += 0.2; if (q > n.r + 5) continue; const x = n.cx + dx * q, z = n.cz + dz * q, [gx, gz] = gradient(floor, floor.rock, x, z, 1.4); if (gx || gz) out.push({ x, z, gx, gz, a, q }); } return out; };
  // The best place on it for something with these solids (its back to the wall): the way, the graves and what is there are left alone. need: metres left free round it
  const onWall = (n, solids, need = 1.15) => {
    let best = null, bs = -1e9;
    for (const w of wallOf(n)) {
      const rot = Math.atan2(w.gx, w.gz); let tight = 9;
      for (const [lx, lz, q] of solids) { const [X, Z] = turn(w.x, w.z, rot, lx, lz); tight = Math.min(tight, way(X, Z) - q - need, pitAt(floor, X, Z) - q - 0.5); for (const b of floor.busy) tight = Math.min(tight, Math.hypot(b[0] - X, b[1] - Z) - b[2] - q + 0.15); if (lz > q && rockAt(floor, X, Z) < q * 0.7) tight = Math.min(tight, -1); }
      if (tight < 0) continue; const s = Math.cos(w.a - CAM) * 3 + (w.gx + w.gz) * 1.6 - (Math.cos(w.a) * w.gx + Math.sin(w.a) * w.gz + 1) * 5 + Math.min(tight, 1) + r() * 0.3; if (s > bs) { bs = s; best = { ...w, rot, s }; }
    }
    return best;
  };
  const seat = (n, tries) => { let c = null; for (const [kind, solids, need, more] of tries) { const w = onWall(n, solids, need); if (w && (!c || w.s > c.w.s + 1.5)) { c = { w, kind, solids, more }; if (w.s > 1.5) break; } } return c; }, stand1 = (n, c) => c && put(c.kind, n.i, c.w.x, c.w.z, c.w.rot, c.solids, c.more), atWall = (n, tries) => stand1(n, seat(n, tries));       // (a smaller one that can be seen beats a big one with its back to the camera)
  const LANE = [...[0.7, 1.4, 2.1, 2.8].flatMap(z => [[-1.2, z, 0.5], [1.2, z, 0.5]])], EXPRESS = k => [...[0.7, 1.35, 2.0, 2.5].map(z => [0, z, 0.52]), [-1.55, 2.45, 0.3], [1.55, 2.45, 0.3], [-1.55, 0.5, 0.3], [1.55, 0.5, 0.3], [1.0, 1.15, 0.36], [-1.0, 0.95, 0.5]].map(q => q.map(v => v * k)), DAIS = [[-1.25, 1.65, 1.15], [0, 1.65, 1.25], [1.25, 1.65, 1.15]], NICHE = [[-0.75, 0.62, 0.62], [0, 0.62, 0.62], [0.75, 0.62, 0.62]];
  const boss = floor.rooms.at(-1); nave(boss);
  // The dens share three displays out between them, each once if it can be: what finds no good wall in one gets its chance in the next
  const STALL = { till: [['till', LANE, 1.2], ['till', LANE, 0.7], ['till_s', EXPRESS(1), 0.6], ['till_s', EXPRESS(1), 0.15], ['till_s', EXPRESS(0.84), 0.15, { k: 0.84 }]], pyramid: [['pyramid', [[0, 1.75, 1.6]], 1.1], ['pyramid', [[0, 1.6, 1.5]], 0.5, { k: 0.92 }], ['pyramid', [[0, 1.0, 1.05]], 0.4, { k: 0.66 }]], endcap: [['endcap', [[-0.95, 1.0, 0.95], [0, 1.0, 1.0], [0.95, 1.0, 0.95]], 1.1], ['endcap', [[-0.95, 0.95, 0.9], [0, 0.95, 0.95], [0.95, 0.95, 0.9]], 0.5], ['endcap', [[0, 0.75, 0.8]], 0.4, { k: 0.6 }]] }, owed = ['till', 'pyramid', 'endcap'];
  const den = n => { let best = null; for (const [i, k] of [...owed, ...Object.keys(STALL).filter(k => !owed.includes(k))].entries()) { const c = seat(n, STALL[k]); if (!c) continue; const s = Math.min(c.w.s, 2) - i * 0.6 - (c.more?.k ? 1.2 : 0); if (!best || s > best.s) best = { s, c, k }; } if (!best) return null; if (owed.includes(best.k)) owed.splice(owed.indexOf(best.k), 1); return stand1(n, best.c); };
  let sides = 0, lairs = 0;
  for (const n of floor.rooms) {
    if (n.type === 'start') { const [px, pz] = floor.portal, a = Math.atan2(n.cx - px, n.cz - pz); if (rockAt(floor, px, pz) > 0.85) put('gate', n.i, px - Math.sin(a) * 0.2, pz - Math.cos(a) * 0.2, a, [[-1.75, 0, 0.35], [1.75, 0, 0.35]]); }
    else if (n.type === 'lair') {
      const HEAD = [[0, 1.9, 1.75], [-0.95, 2.6, 1.15], [0.95, 2.6, 1.15], [0, 2.95, 1.2], [-0.9, 0.5, 0.9], [0.9, 0.5, 0.9]], HANDS = [-1, 1].flatMap(k => [[2.95 * k, 1.5, 0.65], [3.0 * k, 2.4, 0.95], [3.0 * k, 3.15, 0.95]]), FIST = [[0, 2.5, 2.0], [-1.25, 2.6, 1.35], [1.25, 2.6, 1.35], [0, 3.35, 1.45], [0, 1.0, 1.5]], FIST1 = [[0, 2.3, 1.75], [0, 1.0, 1.4]];
      atWall(n, lairs++ % 2 ? [['fist', FIST, 1.3], ['fist', FIST, 0.6], ['fist', FIST1, 0.7, { k: 0.8 }], ['fist', FIST1, 0.1, { k: 0.8 }]] : [['titan', [...HEAD, ...HANDS], 0.8, { hands: 1 }], ['titan', [...HEAD, ...HANDS], 0.3, { hands: 1 }], ['titan', HEAD, 0.6], ['titan', HEAD, 0.1]]);
    }
    else if (n.type === 'den') {
      const s = den(n);
      if (/^till/.test(s?.kind)) {      // who has been waiting: straight out from the lane, or bent aside where people have to get through
        const front = s.kind === 'till' ? 3.75 : 3.35 * (s.k || 1), most = s.kind === 'till' ? 4 : 3; s.queue = [];
        for (const bend of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const q = []; let lx = 0, lz = front; for (let i = 0; i < most; i++) { const a = bend * Math.min(1, i * 0.6 + 0.4), [X, Z] = turn(s.x, s.z, s.rot, lx + (hash(i, s.seed) - 0.5) * 0.25, lz); if (rockAt(floor, X, Z) < 0.8 || pitAt(floor, X, Z) < 0.7 || way(X, Z) < 1.25 || floor.busy.some(b => Math.hypot(b[0] - X, b[1] - Z) < b[2] - 0.05)) break; q.push([lx + (hash(i, s.seed) - 0.5) * 0.25, lz, a]); lx += Math.sin(a) * 0.95; lz += Math.cos(a) * 0.95; } if (q.length > s.queue.length) s.queue = q; }
        for (const [lx, lz] of s.queue) { const [X, Z] = turn(s.x, s.z, s.rot, lx, lz); addSolid(floor, { x: X, z: Z, r: 0.28 }); floor.busy.push([X, Z, 0.5]); }
      }
      if (s) furnish(n, s);
    } else if (n.type === 'gulf') goal(n);
    else if (n.type === 'side') { const ab = 'ab'[sides++ % 2]; atWall(n, [['tomb_' + ab, DAIS, 1.1], ['tomb_' + ab, DAIS, 0.5], ['grave_' + ab, NICHE, 0.7], ['grave_' + ab, NICHE, 0.2]]); }
  }
  // What stands out on the floor of a den, between its display and the middle and beyond: things of the same department, none higher
  // than a hip, so they hide nobody. The way through stays free, and round each of them there is room to walk.
  function furnish(n, s) {
    const c = Math.cos(s.rot), i = Math.sin(s.rot), mid = [(n.cx - s.x) * c - (n.cz - s.z) * i, (n.cx - s.x) * i + (n.cz - s.z) * c], mine = [];
    const GONDOLA = [-1.0, -0.5, 0, 0.5, 1.0].map(x => [x, 0, 0.5]), ROW = { gondolas: [...GONDOLA.map(([x, , q]) => [x, -1.35, q]), ...GONDOLA.map(([x, , q]) => [x, 1.35, q])], gondola: GONDOLA, pallet: [[-0.42, 0, 0.62], [0.42, 0, 0.62]], pallets: [[-1.45, -0.15, 0.62], [-0.65, -0.15, 0.62], [0.75, 0.2, 0.62], [1.55, 0.2, 0.62]], spill: [[0, 0, 0.55]], trolleys: [[0, -0.75, 0.42], [0, 0, 0.42], [0, 0.75, 0.42]], basket: [[0, 0, 0.36]] };
    // want: where from the middle of the room, 1 toward the display, -1 away from it; the first of the kinds that fits
    const stand1 = (kinds, want, far, apart = 0.5) => { for (const kind of kinds) { let best = null, bs = -1e9; const S = ROW[kind];
      for (let x = -n.r; x <= n.r; x += 0.5) for (let z = -n.r; z <= n.r; z += 0.5) { if (x * x + z * z > n.r * n.r) continue; const lx = mid[0] + x, lz = mid[1] + z; for (const q of [0, Math.PI / 2]) { const C = Math.cos(q), I = Math.sin(q); let room = 9, W = 9;
        for (const [a, b, k] of S) { const [X, Z] = turn(s.x, s.z, s.rot, lx + a * C + b * I, lz - a * I + b * C), w = way(X, Z) - k; W = Math.min(W, w); room = Math.min(room, w - 1.25, rockAt(floor, X, Z) - k - 1.0, pitAt(floor, X, Z) - k - 0.7); for (const o of floor.busy) room = Math.min(room, Math.hypot(o[0] - X, o[1] - Z) - o[2] - k - 0.75); if (room < 0) break; }
        if (room < 0) continue; const d = Math.hypot(x, z), D = Math.hypot(lx, lz - 1.6), v = -Math.abs(d - far) * 1.1 + want * (Math.hypot(mid[0], mid[1] - 1.6) - D) * 0.55 - Math.max(0, W - 1.9) * 0.5 + Math.min(apart > 0.5 ? 8 : 4, ...mine.map(m => Math.hypot(m[0] - lx, m[1] - lz)), D) * apart + (/gondola/.test(kind) ? Math.abs(Math.cos(s.rot + q - Math.PI / 4)) * 1.6 : q ? -0.4 : 0) /* (its long side to the camera above) */; if (v > bs) { bs = v; best = [lx, lz, q]; } } }
      if (best) { const [lx, lz, q] = best, [X, Z] = turn(s.x, s.z, s.rot, lx, lz); mine.push(best); put(kind, n.i, X, Z, s.rot + q, S); return; } } };
    if (/^till/.test(s.kind)) { rails(s); stand1(['trolleys'], 0.6, 4); stand1(['gondola'], -1, 4.5); stand1(['basket'], 0, 2.6); }
    else if (s.kind === 'endcap') { stand1(['pallets', 'pallet'], 1, 3.4); stand1(['gondolas', 'gondola'], -0.6, 4.6); stand1(['spill'], 0.4, 2.8); }
    else { stand1(['gondolas', 'gondola'], 0.8, 3.8); stand1(['pallet'], -1, 4.4); stand1(['basket'], 0, 2.8); }
    if (n.r > 9.4) stand1(['pallet', 'spill'], 0, 5.5, 1.1); if (n.r > 10.4) stand1(['gondola', 'pallet', 'spill'], 0, 6, 1.1);      // (a great room: where it is still bare)
  }
  // Two rails of bone that keep the queue in line, a length at a time, wherever nobody has to pass.
  function rails(s) {
    const k = s.k || 1, L = 1.7; s.rails = []; for (const x of [-1.22, 1.22]) for (let i = 0; i < 2; i++) { const z = (s.kind === 'till' ? 3.65 : 3.3 * k) + i * L, P = [0, 0.57, 1.13, 1.7].map(q => turn(s.x, s.z, s.rot, x, z + q));
      if (P.some(([X, Z]) => way(X, Z) < 1.4 || pitAt(floor, X, Z) < 0.8 || rockAt(floor, X, Z) < 1.1 || floor.busy.some(b => b[2] < 0.75 && Math.hypot(b[0] - X, b[1] - Z) < b[2] - 0.25))) break; s.rails.push([x, z, L]); for (const [X, Z] of P) { addSolid(floor, { x: X, z: Z, r: 0.2 }); floor.busy.push([X, Z, 0.4]); } }
  }
  // Beyond the bridge of the trench the way on is lit: two tall fires at the mouth of the hall that leads there.
  function goal(n) {
    const b = floor.bridges.map(b => ({ b, d: Math.hypot((b.a[0] + b.b[0]) / 2 - n.cx, (b.a[1] + b.b[1]) / 2 - n.cz) })).sort((p, q) => p.d - q.d)[0]?.b, come = links.find(l => l.b === n.i && !l.loop);
    if (b && come) { const e = come.pts.at(-2) || come.pts[0], far = p => Math.hypot(p[0] - e[0], p[1] - e[1]), [A, B] = far(b.a) < far(b.b) ? [b.a, b.b] : [b.b, b.a], q = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, dx = (B[0] - A[0]) / q, dz = (B[1] - A[1]) / q;      // on the side one comes from, beside the way: warm against the violet over there
      let put1 = 0; for (let back = 0.6; back < 4 && !put1; back += 0.5) for (let out = 1.9; out < 4 && !put1; out += 0.4) for (const k of [-1, 1]) { const X = A[0] - dx * back - dz * out * k, Z = A[1] - dz * back + dx * out * k; if (put1 || rockAt(floor, X, Z) < 0.7 || pitAt(floor, X, Z) < 0.6 || way(X, Z) < 1.45 || floor.busy.some(b => Math.hypot(b[0] - X, b[1] - Z) < b[2] + 0.4)) continue; put1 = 1; put('lantern', n.i, X, Z, Math.atan2(A[0] - X, A[1] - Z), [[0, 0, 0.3]]); } }
    const l = links.find(l => l.a === n.i && !l.loop) || links.find(l => l.a === n.i || l.b === n.i); if (!l) return; const P = l.a === n.i ? l.pts : [...l.pts].reverse(); let from = 0, got = 0;
    for (let i = 1; i < P.length && !got; i++) for (let u = 0; u < 1 && !got; u += 0.1) {
      const x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, z = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u; if (Math.hypot(x - n.cx, z - n.cz) < n.r * 0.55 || pitAt(floor, x, z) < 1.2) continue; if (rockAt(floor, x, z) > 2.9 && from++ < 60) continue;      // where the room closes in to the hall
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], q = Math.hypot(dx, dz) || 1; got = 1;
      for (const k of [-1, 1]) for (let back = 0.4, ok = 0; back < 4 && !ok; back += 0.4) for (let out = 3.1; out > 1.5 && !ok; out -= 0.3) { const X = x - dx / q * back - dz / q * out * k, Z = z - dz / q * back + dx / q * out * k; if (rockAt(floor, X, Z) < 0.75 || pitAt(floor, X, Z) < 0.9 || way(X, Z) < 1.55 || floor.busy.some(b => Math.hypot(b[0] - X, b[1] - Z) < b[2] + 0.5)) continue; ok = 1; put('brazier', n.i, X, Z, Math.atan2(-dx, -dz), [[0, 0, 0.42]]); }
    }
  }
  // The boss's nave. The dragon has come through a screen of bones that stands across it: from the wall of the room at z = 0,
  // the screen (floor.nave.sz), the skull on the counter (az), the middle of the room (len).
  function nave(n) {
    // It is the picture of the whole dungeon, so it always looks at the camera above, 35 degrees off at the most (tools/bone-nave.test.mjs):
    // the screen stands free, and what is behind it may be any wall. Within that the way, the graves and the way out decide.
    let best = null, bs = -1e9;
    for (let off = -35; off <= 35; off += 2.5) for (const low of [0, 1]) {
      const a = CAM + off / 180 * Math.PI, dx = Math.cos(a), dz = Math.sin(a); let L = 1; while (L < n.r + 6 && rockAt(floor, n.cx + dx * L, n.cz + dz * L) > 0.05) L += 0.2; if (L < (low ? 9.6 : 12)) continue;
      const w = { x: n.cx + dx * L, z: n.cz + dz * L }, rot = Math.atan2(-dx, -dz), az = L - 4.5, sz = L - 8.9; let s = -off * off / 200 - low * 60;
      for (let lz = sz - 0.6; lz <= az + 1; lz += 1.1) for (let lx = -5.4; lx <= 5.5; lx += 1.35) { const [X, Z] = turn(w.x, w.z, rot, lx, lz), W = way(X, Z); s -= Math.max(0, 1.7 - W) * 2 + (W < 1.5 ? Math.hypot(X - n.cx, Z - n.cz) > n.r * 0.6 ? 3 : 1 : 0) + Math.max(0, 0.8 - pitAt(floor, X, Z)) * 3 + (rockAt(floor, X, Z) < 0 ? 0.8 : 0); }
      { const [X, Z] = [floor.exit[0] - w.x, floor.exit[1] - w.z], ex = X * Math.cos(rot) - Z * Math.sin(rot), ez = X * Math.sin(rot) + Z * Math.cos(rot); if (ez < az + 1) s -= Math.max(0, 8 - Math.abs(ex)) * 12; }      // (the way out is never behind it)
      if (s > bs) { bs = s; best = { x: w.x, z: w.z, rot, len: L, az, sz, off }; }
    }
    if (!best) return; const { x, z, rot, az, sz, len } = best, solids = []; floor.nave = best; best.score = bs;
    // the great wheel keeps clear of the way out, and whoever is in the room from above sees up to the window (main.js frames it)
    best.R = Math.max(4.4, Math.min(6.0, Math.hypot(floor.exit[0] - n.cx, floor.exit[1] - n.cz) - 2.4)); { const [X, Z] = turn(x, z, rot, 0, sz); floor.landmark = { room: n, x: X, z: Z, y: 5.4 }; }
    { const [X, Z] = turn(x, z, rot, 0, len + 1.6); floor.bossAt = [X + 1.3, Z + 1.3]; }      // he stands on the near side of the wheel, so that from above the jaw, the counter and he are three things (js/zone.js)
    for (const q of [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1]) solids.push([q, az, 0.62]); for (let q = -4.5; q <= 4.55; q += 0.9) solids.push([q, sz, 0.6]);
    // The rest of him lies behind the screen only where that hides it from above, and where nobody has to get through
    const back = []; for (let q = sz - 1.6; q > 0; q -= 1.7) back.push([-1.5, q, 1.2], [1.5, q, 1.2]); best.body = Math.abs(best.off) < 16 && back.every(([lx, lz, q]) => { const [X, Z] = turn(x, z, rot, lx, lz); return way(X, Z) > q + 1.2 && pitAt(floor, X, Z) > q + 0.3 && Math.hypot(X - floor.exit[0], Z - floor.exit[1]) > q + 3; }); if (best.body) solids.push(...back);
    for (let q = sz + 1.2; q < az - 1; q += 1.1) solids.push([-1.9, q, 1.0], [0, q, 1.0], [1.9, q, 1.0]); for (const k of [-1, 1]) solids.push([3.25 * k, sz + 1.1, 0.42], [3.1 * k, sz + 1.9, 0.42], [2.95 * k, sz + 2.7, 0.42], [4.15 * k, az - 1.5, 0.8], [4.2 * k, az - 0.6, 0.85], [2.75 * k, az + 0.35, 0.4]);
    // the wings are spread beside it, clear of whoever walks under them, as far as the room lets them
    best.tips = [-1, 1].map(k => [[11.8, sz + 3.3], [9.4, sz + 3.0], [7.0, sz + 2.2]].map(([X, Z]) => { let q = 1; for (; q > 0.62; q -= 0.04) { const [a, b] = turn(x, z, rot, X * q * k, Z); if (rockAt(floor, a, b) > 0.6) break; } return [X * q * k, Z]; }));
    put('dragon', n.i, x, z, rot, solids);
    // no loose bones on the great wheel in the middle: it is the stage, and what happens on it has to be read
    for (let j = 0, k = 0; j < floor.h; j++) for (let i = 0; i < floor.w; i++, k++) { const d = Math.hypot(floor.ox + i * floor.cell - n.cx, floor.oz + j * floor.cell - n.cz) - best.R - 0.8; if (d < 3 && floor.surf[k] > d) floor.surf[k] = d; }
    // tall lights round the arena, none before the mouth of a hall
    const doors = links.filter(l => l.a === n.i || l.b === n.i).map(l => doorOf(floor, l, n)).filter(Boolean);
    for (let i = 0; i < 9; i++) { const a = rot + (i + 0.5) / 9 * TAU, R = n.r * 0.7, D = doors.some(d => Math.hypot(d.x - n.cx - Math.sin(a) * R, d.z - n.cz - Math.cos(a) * R) < 5.5), X = n.cx + Math.sin(a) * R, Z = n.cz + Math.cos(a) * R; if (D || rockAt(floor, X, Z) < 1.4 || pitAt(floor, X, Z) < 0.9 || way(X, Z) < 1.9 || !free(X, Z, 0.8)) continue; put('candela', n.i, X, Z, a + Math.PI, [[0, 0, 0.36]]); }
  }
  // along the walls: stocked shelves and standing coffins, where the wall is straight enough to stand them against
  const area = floor.rooms.reduce((a, n) => a + n.area, 0);
  const stand = (kind, half, deep, per, solids, rooms) => {
    let want = Math.round(per * area / 100);
    for (let t = 0; t < want * 60 && want > 0; t++) {
      const n = r.pick(floor.rooms); if (rooms && !rooms.includes(n.type)) continue; const a = r() * TAU, q = Math.sqrt(r()) * (n.r + 1); let x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q; const d = rockAt(floor, x, z); if (d < 0 || d > 4) continue;
      const [gx, gz] = gradient(floor, floor.rock, x, z, 0.8); if (!gx && !gz) continue; x -= gx * d; z -= gz * d; const ok = [-half, -half / 2, 0, half / 2, half].every(k => { const X = x - gz * k, Z = z + gx * k; return Math.abs(rockAt(floor, X + gx * 0.8, Z + gz * 0.8) - 0.8) < 0.14 && pitAt(floor, X + gx * 0.8, Z + gz * 0.8) > 1.2 && way(X, Z) > 2.2 && free(X, Z, 0.7) && !floor.lights.some(L => Math.hypot(L.x - X, L.z - Z) < 0.95); });
      if (!ok) continue; put(kind, n.i, x, z, Math.atan2(gx, gz), solids); want--;
    }
  };
  // One light leads in every room: that of its set piece. So the lamps on its walls are fewer and of one colour, with a single one of the other.
  const HUE = { start: 'warm', titan: 'warm', fist: 'violet', till: 'warm', till_s: 'warm', pyramid: 'warm', endcap: 'violet', tomb_a: 'warm', grave_a: 'warm', tomb_b: 'violet', grave_b: 'violet' }, ONE = /^till_s$/, kept = [], odd = new Set();
  floor.lights.forEach((l, i) => {
    const n = floor.rooms.find(n => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 1.2), S = n && sets.find(s => s.room === n.i && HUE[s.kind]), hue = n ? S ? HUE[S.kind] : n.type === 'start' || n.type === 'boss' ? 'warm' : 'violet' : 'hall', near = S ? Math.hypot(l.x - S.x, l.z - S.z) : 9;
    if (S && (near < 3.4 || (near < 99 && kept.filter(k => k.n === n).length >= (ONE.test(S.kind) ? 1 : n.r > 9 ? 3 : 2)))) return; let warm = hue === 'warm' || (hue === 'hall' && links.reduce((a, L, j) => { const d = Math.min(...L.pts.map(p => Math.hypot(p[0] - l.x, p[1] - l.z))); return d < a[0] ? [d, j] : a; }, [99, 0])[1] % 3 !== 1);
    if (n && !odd.has(n.i) && near > 7) { odd.add(n.i); warm = !warm; } l.color = warm ? CANDLE : VIOLET; l.power = n ? (S && ONE.test(S.kind)) || n.type === 'gulf' ? 0.42 : 0.62 : 0.85; kept.push({ l, n });
  }); floor.lights.length = 0; floor.lights.push(...kept.map(k => k.l));
  stand('shelf', 1.05, 0.55, 1.5, [[-0.72, 0.3, 0.36], [-0.24, 0.3, 0.36], [0.24, 0.3, 0.36], [0.72, 0.3, 0.36]]);
  stand('coffin', 0.5, 0.45, 0.9, [[-0.2, 0.25, 0.3], [0.2, 0.25, 0.3]]);
}

export default {
  style: 'mixed',
  shape: { shapes: ['hall', 'cross', 'arena', 'ngon', 'hall'], boss: 'arena', wobble: 0.3, k: 0.8 },
  radius: { start: [7, 8], den: [7, 11.5], side: [5.6, 8.5], gulf: [12, 14], lair: [10, 11.5], boss: [17.2, 18.5] },
  tunnel: [1.8, 2.7],
  folk: 0.77,      // everybody is drawn this much smaller, so the doors and halls are 30% roomier (Tim: "shrink the characters a little bit")
  gap: [6, 12],
  pit: { kind: 'grave', bridges: ['solid'], width: [6, 8.5], pools: 0.7, away: CAM /* (the boss room's open grave lies on the near side: the far one is the dragon's) */ },
  surface: { kind: 'bones', share: 0.3 },
  lights: { name: 'soul', every: 7.5, y: 1.85, out: 0.3, colors: [CANDLE, CANDLE, VIOLET] },
  dress,
  props: [
    { name: 'tombstone', r: 0.42, where: 'edge', per: 1.3, s: [0.8, 1.1] },
    { name: 'heap', r: 0.62, where: 'wall', per: 1.5, s: [0.8, 1.25] },
    { name: 'cart', r: 0.5, where: 'floor', per: 0.35, s: [0.95, 1.1], rooms: ['start', 'den', 'lair', 'side'] },
    { name: 'jars', r: 0.3, where: 'wall', per: 0.9, s: [0.9, 1.2], cluster: 2 },
    { name: 'cans', r: 0.36, where: 'wall', per: 0.8, s: [0.9, 1.15] },
    { name: 'wax', r: 0.26, where: 'wall', per: 1.5, s: [0.8, 1.3], face: false },
    { name: 'tombstone', r: 0.42, where: 'floor', per: 0.35, s: [0.8, 1.05], rooms: ['lair', 'gulf', 'boss'] },
    { name: 'loose', r: 0, where: 'floor', per: 6, s: [0.7, 1.2], cluster: 2 },
    { name: 'loose', r: 0, where: 'tunnel', per: 1.4, s: [0.7, 1.1] },
    { name: 'skullet', r: 0, where: 'wall', per: 5, s: [0.8, 1.15], cluster: 2, face: false, gap: 0.3 },
  ],
};
