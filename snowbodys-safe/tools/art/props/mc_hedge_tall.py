# Five metres of clipped hedge that is really a wall: 5.0 x 2.0 x 1.0 with its snow. Both long faces are finished alike.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_hedge_tall', kind='prop', seed=11)
Lf, X, Y, Z = 'srfw_leaf', 2.44, .43, 1.80
def lump(x, y, z):                # clumps: rounded cells, deep creases between them
    q = Vector((x * 1.9, y * 1.9, z * 2.1)); d = noise.voronoi(q)[0]; return 1 - min(1, (d[1] - d[0]) * 2.2)      # 1 in a crease
V, T, F = [], [], []; nx, ny, nz_ = 17, 3, 5; at = {}
def vert(i, j, k):
    if (i, j, k) in at: return at[i, j, k]
    u, v, w = i / nx * 2 - 1, j / ny * 2 - 1, k / nz_; jx = .10 * nz((i, j, k), 1.7, 3) if 0 < i < nx else 0; jz = .07 * nz((i, j, k), 1.9, 8) if 0 < k < nz_ else 0
    c = Vector((u * X + jx, v * Y, w * Z - .06 * (k == 0) + jz)); c.x -= .10 * (abs(v) == 1 and abs(u) == 1) * u; c.y -= .05 * (abs(u) == 1) * v
    n = Vector((u if abs(u) == 1 else 0, v if abs(v) == 1 else 0, .0)); n = n.normalized() if n.length else Vector((0, 0, 1)); cr = lump(*c)
    c += n * (.050 - .125 * cr + .02 * nz(c, 3, 2)); c.y = max(-.475, min(.475, c.y))
    if k == nz_: c.z += .03 * nz(c, 2, 1); c.y *= .93
    at[i, j, k] = len(V); V.append(c); g = 1.55 - 1.15 * cr; warm = .45 * cr + .55 * max(0, nz(c, 1.1, 5)); T.append((g * (1 + warm * 1.5), g * (1 + warm * .35), g * (1 - warm * .2))); return at[i, j, k]
def quad(a, b, c, d, f): F.extend([(a, b, c), (a, c, d)] if f else [(a, b, d), (b, c, d)])
for k in range(nz_):
    for i in range(nx):
        quad(vert(i, 0, k), vert(i + 1, 0, k), vert(i + 1, 0, k + 1), vert(i, 0, k + 1), (i + k) % 2); quad(vert(i + 1, ny, k), vert(i, ny, k), vert(i, ny, k + 1), vert(i + 1, ny, k + 1), (i + k) % 2)
    for j in range(ny):
        quad(vert(0, j + 1, k), vert(0, j, k), vert(0, j, k + 1), vert(0, j + 1, k + 1), (j + k) % 2); quad(vert(nx, j, k), vert(nx, j + 1, k), vert(nx, j + 1, k + 1), vert(nx, j, k + 1), (j + k) % 2)
F.append(tuple(vert(i, 0, nz_) for i in range(nx + 1)) + tuple(vert(nx, j, nz_) for j in range(1, ny + 1)) + tuple(vert(i, ny, nz_) for i in range(nx - 1, -1, -1)) + tuple(vert(0, j, nz_) for j in range(ny - 1, 0, -1)))
def frost(q, n, c):               # snow caught where a clump makes a ledge
    k = max(0, min(1, (n[2] - .10) * 3.2)) * (.55 + .55 * nz(q, 2.6, 4)); k = max(0, k) * (q[2] < 1.7); return c + (np.array([.80, .87, 1.0]) - c) * k * .85
hedge = p.mesh(V, F, Lf, '#2f5232', tint=T, smooth=180, wear=0, dirt=.35, vary=.05, top='#3b6538', bottom='#33402a', fn=None); p.paint(hedge, fn=frost)
bv = _k._bvh([hedge]); r = p.rnd
def face(x, z, s): h, n, _a, _b = bv.ray_cast(Vector((x, s * 2, z)), Vector((0, -s, 0))); return h, n
# loose shoots break the outline: leaf-shaped chips standing off the faces
V, F, T = [], [], []
for _ in range(44):
    s = r.choice((-1, 1)); x, z = r.uniform(-2.35, 2.35), r.uniform(.12, 1.74); h, n = face(x, z, s); a = r.uniform(-1.2, 1.2); L = r.uniform(.07, .13); u = Vector((math.sin(a), 0, math.cos(a))); w = Vector((math.cos(a), 0, -math.sin(a)))
    k = len(V); b = h - Vector((0, s * .01, 0)); V += [b, b + u * L * .5 + w * L * .30 + Vector((0, s * .035, 0)), b + u * L + Vector((0, s * .030, 0)), b + u * L * .5 - w * L * .30 + Vector((0, s * .035, 0))]; F += [(k, k + 1, k + 2, k + 3)] if s < 0 else [(k + 3, k + 2, k + 1, k)]; g = r.uniform(.8, 1.7); T += [(g * .6,) * 3, (g, g, g * .9), (g * 1.2, g * 1.15, g), (g, g, g * .9)]
p.mesh(V, F, Lf, '#3f6d3a', tint=T, smooth=60, wear=0, dirt=0, vary=0)
# berries in little clusters
for s in (-1, 1):
    q = []
    for _ in range(4):
        x, z = r.uniform(-2.2, 2.2), r.uniform(.5, 1.6)
        for _i in range(3): h, n = face(x + r.uniform(-.06, .06), z + r.uniform(-.05, .05), s); q.append(h + Vector((0, s * .012, 0)))
    V, F, T = [], [], []               # seven-sided domes, shaded round
    for c in q:
        k = len(V); V += [c + Vector((0, s * .020, .003))] + [c + Vector((math.cos(t / 7 * math.tau) * .030, -s * .006, math.sin(t / 7 * math.tau) * .030)) for t in range(7)]; T += [(1.5, 1.2, 1.2)] + [(.75,) * 3] * 7
        F += [(k, k + 1 + t, k + 1 + (t + 1) % 7)[::-s] for t in range(7)]
    p.mesh(V, F, Lf, '#e02a22', tint=T, smooth=180, wear=0, dirt=0, ao=0, vary=0)
# one string of lights sagging over both faces
V, F = [], []; bulbs = []
for s in (-1, 1):
    pts = []; hooks = np.linspace(-2.38, 2.38, 5)
    for k in range(17):
        x = -2.38 + 4.76 * k / 16; f = (x + 2.38) / 1.19 % 1.0; z = 1.52 - .30 * (1 - (2 * f - 1) ** 2) + .03 * math.sin(k * 3.1); h, n = face(x, z, s); pts.append(Vector((x, h.y + s * .022, z)))
        if k % 2: bulbs.append((pts[-1], s))
    b = len(V)
    for q in pts: V += [q + Vector((0, 0, .007)), q - Vector((0, 0, .007))]
    for k in range(16): f = (b + 2 * k, b + 2 * k + 1, b + 2 * k + 3, b + 2 * k + 2); F.append(f if s < 0 else f[::-1])
p.mesh(V, F, 'srfw_wood', '#1f2a20', wear=0, dirt=0, ao=0, vary=0)
V, F = [], []
for q, s in bulbs:                # small six-sided drops
    b = len(V); q = q + Vector((0, s * .016, -.012)); V += [q + Vector((0, 0, .030)), q - Vector((0, 0, .075))] + [q + Vector((math.cos(t) * .034, math.sin(t) * .034, -.022)) for t in (0, math.pi / 2, math.pi, 1.5 * math.pi)]
    for k in range(4): a, c = b + 2 + k, b + 2 + (k + 1) % 4; F += [(b, a, c), (b + 1, c, a)]
p.mesh(V, F, 'glow_ffc266', '#ffc266', smooth=80)
# bare twigs that escaped the shears
for x, y, z, dx, dy in ((-1.7, -.40, 1.55, -.10, -.09), (.9, .40, 1.2, .12, .08), (2.1, -.36, 1.5, .10, -.10), (-2.38, .1, 1.1, -.10, .02)):
    p.tube([(x, y, z), (x + dx, y + dy, z + .16)], [.012, .004], 'srfw_wood', '#6b4c36', seg=3, caps=False, wear=0, dirt=0)
# snow: one long loaf, built ring by ring. (The kit's cap, cut down to what is left of the budget here, came out in slivers.)
prof = [(-1.0, -.02), (-1.15, .06), (-1.12, .19), (-.90, .30), (-.45, .36), (0, .375), (.45, .36), (.90, .30), (1.12, .19), (1.15, .06), (1.0, -.02)]; M = len(prof)
ends = [(.45, .90), (.78, .64), (.96, .34)]; rings = [(-2.34 - .24 * e, k) for e, k in reversed(ends)] + [(x, 1.0) for x in np.linspace(-2.34, 2.34, 17)] + [(2.34 + .24 * e, k) for e, k in ends]
V, F = [], []; N = len(rings) - 1
for i, (x, k) in enumerate(rings):
    for j, (y, h) in enumerate(prof):
        side = (y > 0) - (y < 0); q = Vector((x, side * 3, 0)); drape = (.055 * nz(q, 1.6, 21) + .03 * nz(q, 4.1, 22)) * (h < .1) * k          # the lower edge hangs unevenly
        t = (h - .06) * (1 + .22 * nz((x, y * .5, 0), 1.0, 23)) + .06 if h > .06 else h
        V.append((x, y * .455 * (.25 + .75 * k) + .018 * nz((x, y, 4), 2.2, 25) * side * k, 1.755 + (.10 + (t - .10) * (.35 + .65 * k)) * .80 + drape))
for i in range(N):
    for j in range(M - 1): k = i * M + j; F.append((k, k + 1, k + M + 1, k + M)[::-1])
A = np.array(V); Nn = np.zeros_like(A)
for f in F: n = np.cross(A[f[2]] - A[f[0]], A[f[3]] - A[f[1]]); [Nn.__setitem__(v, Nn[v] + n) for v in f]
# closed underneath, or you see the sky through the overhang at the ends (own points: the light must not bend round that edge)
B = len(V); V += [V[i * M + j] for i in range(N + 1) for j in (0, M - 1)]; Nn = np.concatenate([Nn, np.tile([0, 0, -1e-3 if Nn[5 + M * 10][2] > 0 else 1e-3], (2 * N + 2, 1))])
F += [(B + 2 * i, B + 2 * i + 2, B + 2 * i + 3, B + 2 * i + 1)[::-1] for i in range(N)]
F += [tuple(range(M)), tuple(range(N * M, N * M + M))[::-1]]
if Nn[5 + M * 10][2] < 0: F = [f[::-1] for f in F]; Nn = -Nn
Nn[:M, 0] -= np.linalg.norm(Nn[:M], axis=1); Nn[N * M:B, 0] += np.linalg.norm(Nn[N * M:B], axis=1)
p.mesh(V, F, SNOW, SNOW_TOP, normals=Nn / np.linalg.norm(Nn, axis=1)[:, None], snow=True)
p.snow_drift(hedge, height=.16, reach=.20, tris=115)
p.finish(budget=1600); print(_k._tris(p.parts)[0].min(0), _k._tris(p.parts)[0].max(0))
