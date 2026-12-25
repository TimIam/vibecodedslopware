"""Builds assets/junk/*.bin. Run through tools/blender/junk/make.mjs (which first evaluates the Sculta sources)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from junklib import *
S = lambda x: ('s', x)
def rot(V, ax, deg, o=(0, 0, 0)): return (np.asarray(V) - A(o)) @ A(Matrix.Rotation(np.radians(deg), 3, ax)).T + A(o)
def barn(sc): return [(p, n, S(s)) for p, n, s in sc]
def drips(P, n, seed=3, lowest=True):
    """Points on the underside where water gathers."""
    V = np.concatenate([p.V for p in P]); R = np.random.RandomState(seed); lo = V[:, 2].min(); h = V[:, 2].max() - lo; c = V[V[:, 2] < lo + h * .3]; out = []
    for v in c[R.permutation(len(c))]:
        near = V[(np.abs(V[:, 0] - v[0]) < h * .06) & (np.abs(V[:, 1] - v[1]) < h * .06)]; v = near[near[:, 2].argmin()]
        if all(np.linalg.norm(v[:2] - o[0][:2]) > h * .12 for o in out): out.append((v,))
        if len(out) >= n: break
    return out

def can():
    V, F, _ = glb('can')['wall']; r = np.hypot(V[:, 0], V[:, 1]); a = np.arctan2(V[:, 1], V[:, 0]); z = V[:, 2].copy()
    def crush(V):
        V = V.copy(); r = np.hypot(V[:, 0], V[:, 1]); a = np.arctan2(V[:, 1], V[:, 0]); z = V[:, 2]; f = np.clip(r / 3.3, 0, 1); d = np.zeros(len(V))
        for a0, z0, sa, sz, k in ((-2.0, 4.0, .75, 2.4, 1.0), (.6, 7.0, .6, 2.0, .7), (2.6, 5.5, .6, 2.2, .7), (-1.0, 7.9, .3, .9, .4)):
            q = np.angle(np.exp(1j * (a - a0))); e = np.sqrt((q / sa)**2 + ((z - z0) / sz)**2); d += k * (1 - ss(0, 1, e)) - .10 * k * np.exp(-((e - 1.05) / .16)**2)
        wob = A([.05 * nz((np.cos(x) * 2, np.sin(x) * 2, h * .5), 1.) for x, h in zip(a, z)])
        s = 1 - (d - wob) * f / np.maximum(r, .4); V[:, 0] *= s * 1.05; V[:, 1] *= s * .94; V[:, 2] += .12 * f * np.sin(a * 2 + 1) * z / 10; return V
    W = crush(V); parts = [Part('wall', 'tin', W, F, angle=50)]
    # torn lid: jagged edge, stamped rings, bent back on its hinge
    R = random.Random(4); na, nr = 90, 22; saw = [.16 * abs(((i * 13 / na) % 1) - .3) + .1 * R.random() for i in range(na)]; L = []
    for j in range(nr):
        for i in range(na):
            t = i / na * 2 * np.pi; q = j / (nr - 1); rr = (3.5 - saw[i] * ss(.85, 1, q)) * q; zz = .09 * np.sin(q * 19) * ss(.35, .5, q) * (1 - ss(.9, 1, q)) + .22 * ss(.93, 1, q) * nz((np.cos(t) * 5, np.sin(t) * 5, 1)) * 2
            L.append((rr * np.cos(t), rr * np.sin(t), zz))
    LF = grid_faces(na, nr, True); L = A(L); hinge = 3.45; x = hinge - L[:, 0]; bend = np.radians(112); Rr = 1.5; s = np.minimum(x, Rr * bend); rest = x - s; th = s / Rr # roll up over a radius, then straight
    px = hinge - (Rr * np.sin(th) + rest * np.cos(bend)); pz = Rr * (1 - np.cos(th)) + rest * np.sin(bend); L2 = np.stack([px - L[:, 2] * np.sin(th) * -1, L[:, 1], 10.75 + pz + L[:, 2] * np.cos(th)], 1)
    L2, LF = modify(L2, LF, lambda o: setattr(o.modifiers.new('s', 'SOLIDIFY'), 'thickness', .05)); L2 = rot(L2, 'Z', 115); parts.append(Part('lid', 'tin', L2, LF, angle=50))
    # ragged lip left inside the rim
    lip = []; n = 140
    for j in range(3):
        for i in range(n): t = i / n * 2 * np.pi; rr = 3.6 - j * .5 * (.1 + .32 * (abs(((i * 17 / n) % 1) - .35) + .3 * R.random())); lip.append((rr * np.cos(t), rr * np.sin(t), 10.72 - .05 * j - .06 * j * R.random()))
    parts.append(Part('lip', 'tin', crush(A(lip)), grid_faces(n, 3, True), angle=60))
    for p in parts: p.V = rot(rot(rot(p.V, 'Z', 25), 'Y', -68), 'Z', 34)
    t = bvh(parts[:1]); m = barn(scatter(t, [((-1, -20, 2.5), (0.02, 1, -.05)), ((3, -20, 9), (.0, 1, -.25)), ((2, 3, -20), (0, 0, 1))], (5, 10), 1.5, (.16, .5), 5))
    write('can', .12, parts, {'barn': m, 'drip': drips(parts[:1], 3), 'weed': [((3.2, 0, .2), S(6), S(.5), 1), ((4.0, 1, .4), S(4), S(.35), 1)]}, [((c * 1.2 - 2, 0, 1 + c), 3.4) for c in range(0, 6, 2)])

def tire():
    V, F, _ = glb('tire')['rubber']; a = np.arctan2(V[:, 1], V[:, 0])
    sag = 1 + .012 * np.cos(2 * a + .4) + .006 * np.cos(3 * a); V = V * np.stack([sag, sag, np.ones(len(V))], 1)
    parts = [Part('rubber', 'rubber', V, F, angle=48)]; T = []
    def ring(txt, r0, size, start, side):
        ang = start
        for ch in txt:
            cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.size = size; cu.extrude = .1; cu.bevel_depth = .045; cu.resolution_u = 2; cu.bevel_resolution = 0; o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
            w = max(o.dimensions.x, size * .18) + size * .14
            if ch != ' ':
                m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); tv = A([v.co[:] for v in m.vertices]); tf = [tuple(p.vertices) for p in m.polygons]; tv[:, 0] -= tv[:, 0].min() + (tv[:, 0].max() - tv[:, 0].min()) / 2; tv[:, 0] *= 1.12
                th = ang - (w / 2) / r0; rr = r0 + tv[:, 1] - size * .35; tt = th - tv[:, 0] / r0
                z = 10.24 - .055 * (rr - 25.2)**2 + tv[:, 2] * 1.5; T.append((np.stack([rr * np.cos(tt), rr * np.sin(tt), z], 1) * A([1, 1, side]) * A([1, side, 1]), tf if side > 0 else tf))
            ang -= w * 1.06 / r0; bpy.data.objects.remove(o)
    for s in (1, -1): ring('SLOPSTONE', 25.6, 3.0, np.radians(127), s); ring('NO-GRIP RADIAL', 25.5, 1.7, np.radians(-52), s); ring('195/65 R15', 25.5, 1.6, np.radians(28), s); ring('MAX LOAD: SOME', 25.4, 1.1, np.radians(192), s)
    TV, TF, _ = merge(T); parts.append(Part('text', 'rubber', TV, TF, mask=np.ones(len(TV)), angle=30))
    for p in parts: p.V = rot(rot(p.V, 'X', 90), 'Y', 12)
    t = bvh(parts[:1]); q = lambda d, r=25: (r * np.cos(np.radians(d)), r * np.sin(np.radians(d)))
    rays = [((q(d, r)[0], -30, q(d, r)[1]), (0, 1, 0)) for d, r in ((-60, 27), (-75, 24), (-48, 29), (150, 27.5), (162, 25), (-100, 28))] + [((40 * np.cos(np.radians(d)), y, 40 * np.sin(np.radians(d))), (-np.cos(np.radians(d)), 0, -np.sin(np.radians(d)))) for d, y in ((-62, -4), (-80, 2), (-95, -3), (155, 3), (20, 5))] + [((0, y, 0), (np.cos(np.radians(d)), 0, np.sin(np.radians(d)))) for d, y in ((-70, -5), (-95, 3))]
    m = barn(scatter(t, rays, (9, 20), 5, (.4, 1.55), 2)); W = []
    for d, l, w, ty in ((-84, 26, 1.6, 0), (-92, 34, 2.2, 0), (-70, 20, 1.4, 0), (-104, 22, 1.5, 0), (-58, 14, 1., 1), (165, 16, 1.1, 1)): x, z = q(d, 24); W.append(((x, -9.6, z), S(l), S(w), ty))
    x, z = q(-90, 29.5); W += [((x + 2, -3, z), S(30), S(2), 0), ((x - 4, 3, z), S(22), S(1.6), 0)]
    write('tire', .65, parts, {'barn': m, 'drip': drips(parts[:1], 5), 'weed': W, 'axis': [((0, 0, 0),)]}, [((q(d, 25.5)[0], 0, q(d, 25.5)[1]), 8.6) for d in range(0, 360, 22)])

def scroll(L, r0, r1, turns, n=70, m=14, wob=.05, seed=0):
    V, uv = [], []
    for j in range(m):
        for i in range(n):
            t = i / (n - 1); a = t * turns * 2 * np.pi; r = r0 + (r1 - r0) * t; x = (j / (m - 1) - .5) * L * (1 - .02 * nz((t * 9, j, seed))) + .12 * nz((a, 3, seed)) * (1 if j in (0, m - 1) else 0)
            r += wob * nz((x * .4, a, seed)); V.append((x, r * np.cos(a), r * np.sin(a))); uv.append((t, j / (m - 1)))
    return A(V), grid_faces(n, m), A(uv)
def bottle():
    g = glb('bottle'); R = lambda V: A(V) @ A(Matrix.Rotation(np.radians(-90), 3, 'Y')).T # neck to -x
    gv, gf, _ = g['glass']; cv, cf, _ = g['cork']; cv = cv + .05 * A([[nz(v, 2.), nz(v + 9, 2.), nz(v + 5, 2.)] for v in cv])
    parts = [Part('glass', 'glass', R(gv), gf, angle=60), Part('cork', 'cork', R(cv), cf, angle=50)]
    v, f, uv = scroll(10.6, .62, 1.42, 4.1, 110, 18, .07); v = rot(v, 'X', 70) + A([-8.5, .35, -1.82]); v = rot(v, 'Z', 4, (-9, 0, 0)); parts.append(Part('note', 'paper', v, f, uv, angle=70))
    for k, (x, y, z, a, s) in enumerate(((-12.4, -1.75, -2.05, 7, 1), (-15.6, .3, -2.5, -6, 2))):
        v, f, uv = scroll(5.6, .28, .62, 2.6, 60, 10, .05, s); v = rot(rot(v, 'X', 60 + 80 * k), 'Z', a) + A([x, y, z]); parts.append(Part('bill%d' % k, 'bill', v, f, uv, angle=70))
    T = []; c0 = A([-8.3, .33, -1.82])
    for k in range(4): a = np.linspace(0, 2 * np.pi, 34); T.append(tube(np.stack([c0[0] + (k - 1.5) * .2 + .05 * np.sin(a * 2 + k), c0[1] + 1.55 * np.cos(a), c0[2] + 1.55 * np.sin(a)], 1), .11, 7))
    K = c0 + A([0, -.35, 1.6])
    for sx in (1, -1): T.append(tube(catmull([K, K + A([sx * .9, -.35, .5]), K + A([sx * 1.5, -.7, .1]), K + A([sx * .9, -.6, -.1]), K], 22), .1, 7)); T.append(tube(catmull([K, K + A([sx * .5, -.6, .05]), K + A([sx * .9, -1.15, -.5]), K + A([sx * 1.2, -1.3, -1.1])], 14), .1, 7))
    v, f, uv = merge(T); parts.append(Part('twine', 'twine', v, f, uv, angle=60))
    w = [] # wax drips over the lip
    for k in range(11): a = k / 11 * 6.283 + .2 * (k % 3); L = .5 + 1.6 * ((k * .37) % 1); w.append(tube(np.stack([-28.75 + np.linspace(0, L, 8), 1.62 * np.cos(a) * np.interp(np.linspace(0, 1, 8), [0, .4, 1], [1, 1.14, 1.0]), 1.62 * np.sin(a) * np.interp(np.linspace(0, 1, 8), [0, .4, 1], [1, 1.14, 1.0])], 1), .3 * A([.8, 1, .95, .85, .8, .9, 1.05, .5]), 8))
    a = np.linspace(0, 2 * np.pi, 48); rng = np.linspace(0, 1, 7); wv = []
    for j, (x, r) in enumerate(((-28.0, 1.70), (-27.95, 1.92), (-28.5, 1.98), (-28.95, 1.82), (-29.4, 1.62), (-29.85, 1.36), (-30.0, 1.12), (-29.7, .95), (-29.2, 1.2), (-28.4, 1.5), (-28.0, 1.70))): wv += [(x + .1 * nz((np.cos(t) * 2, np.sin(t) * 2, 4.)) * (3 if j == 1 else 1), (r + .06 * nz((np.cos(t) * 3, np.sin(t) * 3, x))) * np.cos(t), r * np.sin(t)) for t in a[:-1]]
    v, f, _ = merge([(x[0], x[1]) for x in w] + [(A(wv), grid_faces(47, 11, True, True))]); v, f = modify(v, f, lambda o: (lambda r, s: (setattr(r, 'voxel_size', .11), setattr(s, 'iterations', 4), setattr(s, 'factor', .5)))(o.modifiers.new('r', 'REMESH'), o.modifiers.new('s', 'SMOOTH'))); parts.append(Part('wax', 'wax', v, f, angle=80))
    for p in parts: p.V = rot(p.V, 'Y', 9)
    t = bvh(parts[:1]); m = barn(scatter(t, [((-2.5, -20, 1.0), (0, 1, 0)), ((-1.2, -3, -20), (0, .2, 1)), ((-14, 4, 20), (0, -.1, -1)), ((-3, 20, 1), (0, -1, 0)), ((-20.5, -20, -2), (0, 1, .1))], (4, 9), 1.5, (.15, .5), 8))
    write('bottle', .3, parts, {'barn': m, 'drip': drips(parts[:1], 3), 'weed': [((-24.4, 0, 2.4), S(9), S(.7), 1), ((-24.2, -1, 2.6), S(12), S(.9), 0), ((-24, .9, 2.8), S(7), S(.6), 1)], 'bead': [(p, n, S(s)) for p, n, s in scatter(t, [((-3 - 2.1 * k, -20 if k % 3 else 5 * (k % 5) - 8, 3 * ((k * .61) % 1) if k % 3 else 20), (0, 1, 0) if k % 3 else (0, -.2 * (k % 4 - 2), -1)) for k in range(12)], (12, 20), 3.4, (.04, .17), 9, gap=1.05)]}, [((-x, 0, x * .15), 3.6) for x in range(2, 20, 4)], rays=24)

def duck():
    def ell(c, r, rx=0, ry=0, n=40):
        u = np.linspace(0, np.pi, n // 2); w = np.arange(n) / n * 2 * np.pi; V = A([(np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)) for a in u for b in w]) * A(r); return rot(rot(V, 'X', rx), 'Y', ry) + A(c), grid_faces(n, n // 2, True, True)
    def blend(L, vox, it, f=.5, dec=.55):
        v, fc, _ = merge(L)
        def fn(o):
            r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox; s = o.modifiers.new('s', 'SMOOTH'); s.iterations = it; s.factor = f
            if dec: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = dec
        return modify(v, fc, fn)
    body = [ell((.4, 0, 3.4), (5.3, 3.9, 3.3)), ell((-1.6, 0, 3.7), (3.7, 3.7, 3.2)), ell((4.6, 0, 5.3), (2.3, 1.7, 1.15), 0, -38), ell((5.8, 0, 6.5), (1.3, .95, .55), 0, -50), ell((-2.6, 0, 6.9), (2.1, 2.0, 1.9)), ell((-3.0, 0, 9.4), (2.95, 2.75, 2.8)), ell((-3.4, 1.4, 8.8), (1.8, 1.5, 1.5)), ell((-3.4, -1.4, 8.8), (1.8, 1.5, 1.5)), ell((-2.3, 0, 12.0), (1.2, .7, .7), 0, -35), ell((-1.5, 0, 12.7), (.85, .5, .5), 0, -55)]
    v, f = blend(body, .2, 14, .6)
    n = A([x[:] for x in [vv.normal for vv in to_mesh(v, f).vertices]]); d = np.zeros(len(v)); wm = np.zeros(len(v)) # wings as moulded relief, seam line, a dent
    for i, p in enumerate(v):
        s = np.hypot(p[0] - 1.5, 0); X = (p[0] - 1.3) * .94 + (p[2] - 4.4) * .34; Z = -(p[0] - 1.3) * .34 + (p[2] - 4.4) * .94; e = (X / 3.3)**2 + ((Z + .16 * X) / (1.65 - .12 * X))**2
        if abs(p[1]) > 1.2 and p[2] < 8:
            w = 1 - ss(.82, 1.02, e); feather = .16 * np.sin(max(X, -1) * 4.2 + Z * 1.5) * ss(-.6, .8, X) * (1 - ss(.7, .95, e)); d[i] += w * .5 + feather; wm[i] = w
        d[i] += .045 * np.exp(-(p[1] / .07)**2) - .5 * np.exp(-((p[0] - 3.6)**2 + (p[1] + 3)**2 + (p[2] - 2.4)**2) / 1.4) + .03 * nz(p, .8)
    v = v + n * d[:, None]; parts = [Part('body', 'duck', v, f, mask=wm, angle=80)]
    bill = lambda up: [ell((-6.2, 0, 8.75 + .28 * up), (1.9, 1.7, .5), 0, -8 * up), ell((-7.3, 0, 8.74 + .42 * up), (1.0, 1.35, .30), 0, -20 * up), ell((-5.2, 0, 8.8), (1.0, 1.35, .75))]
    v1, f1 = blend(bill(1), .1, 16, .6); v2, f2 = blend(bill(-.75), .1, 16, .6); v, f, _ = merge([(v1, f1), (v2, f2)]); parts.append(Part('bill', 'duckbill', v, f, angle=80))
    for p in parts: p.V = rot(p.V, 'Y', 3)
    t = bvh(parts); marks = {'eye': []}
    for s in (-1, 1): h = t.ray_cast(Vector((-5.0, s * 9, 10.15)), Vector((.22, -s, -.02)).normalized()); marks['eye'].append((h[0], h[1], S(1)))
    marks['barn'] = barn(scatter(t, [((2.5, -20, 1.2), (0, 1, .05)), ((-2, -20, .9), (0, 1, .15)), ((3.5, 20, 1.5), (0, -1, 0)), ((0, 0, -20), (0, 0, 1)), ((3, 1, -20), (0, 0, 1))], (5, 11), 1.4, (.14, .46), 6)); marks['drip'] = drips(parts, 3); marks['weed'] = [((-2.4, -2.3, 6.8), S(7), S(.42), 1), ((-2.6, -2.2, 6.9), S(4.5), S(.3), 1), ((1.5, 0, .2), S(6), S(.5), 1)]
    write('duck', .14, parts, marks, [((.3, 0, 3.4), 3.4), ((-2, 0, 3.6), 3.4), ((3, 0, 3.8), 2.8), ((-3, 0, 9.4), 2.7)])

def sock():
    lowp = lambda a, n: np.convolve(np.pad(a, n, mode='edge'), np.ones(2 * n + 1) / (2 * n + 1), 'valid')
    P = catmull([(5.6, 13.6), (5.5, 9.5), (5.0, 5.0), (4.5, .8), (3.0, -2.6), (-.6, -4.6), (-4.6, -5.8), (-8.4, -7.0), (-11.6, -8.3)], 92); P = np.stack([lowp(lowp(P[:, 0], 5), 5), lowp(lowp(P[:, 1], 5), 5)], 1); N = 72; n = len(P); T = unit(np.gradient(P, axis=0)); Q = np.stack([-T[:, 1], T[:, 0]], 1) # Q points to the heel side
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); tot = L[-1]; V, uv, M = [], [], []; dT = np.gradient(T, axis=0) / np.gradient(L)[:, None]; lim = .82 / np.maximum(np.linalg.norm(dT, axis=1), 1e-3); lim = lowp(A([np.minimum(lim, 9)[max(0, i - 7):i + 8].min() for i in range(n)]), 6)
    rows = [(j, 1.0, 0) for j in range(n)]; inner = [(j, .93, 1) for j in range(16, -1, -2)]
    def row(j, k, ins):
        l = L[j] / tot; wid = np.interp(l, [0, .03, .1, .3, .47, .56, .66, .84, .89, .93, .96, .98, .993, 1], [3.75, 3.95, 3.6, 3.3, 3.7, 3.9, 3.35, 3.5, 3.35, 2.95, 2.4, 1.8, 1.05, .05]); th = np.interp(l, [0, .04, .12, .35, .5, .7, .9, 1], [1.75, 1.6, 1.0, .85, 1.35, 1.0, 1.25, .1])
        for i in range(N):
            a = i / N * 2 * np.pi; c, s = np.cos(a), np.sin(a); q = c * wid * k; y = np.sign(s) * abs(s)**.75 * th * k
            hb = np.exp(-((l - .535) / .085)**2) * max(c, 0)**1.5 * 2.5; q += hb
            q = max(q, -lim[j] * k); x, z = P[j] + Q[j] * q; f = 1 - ss(.93, 1, l)
            w = 1.5 * (.5 * nz((x * .33, 3 + np.sign(y), z * .42), 1.) + .3 * np.sin((L[j] - q * .55) * 1.5 + 1.1 * np.sin(q * .5) + np.sign(y)) * np.exp(-((l - .45) / .16)**2) * ss(-3.6, 1, -q) + .24 * np.sin(L[j] * .95 + q * .7) * ss(.6, .75, l) * f)
            y += np.sign(s) * abs(s) * w * f; y += .9 * np.sin(l * 5.5 + .5) + .25 * q * np.sin(l * 4); V.append((x, y, z)); uv.append((i / N, l)); M.append(ins)
    for j, k, ins in inner[::-1][:0] + rows: row(j, k, ins)
    F = grid_faces(N, n, True, True); o = len(V)
    for j, k, ins in [(0, 1.0, 0)] + [(j, .82, 1) for j in range(0, 18, 2)]: row(j, k, ins)
    F += grid_faces(N, 10, True, False, o); parts = [Part('sock', 'knit', V, F, A(uv), M, angle=75, weld=0)]
    m = {'drip': [((-11.5, .5, -8.7),), ((4.9, .5, -4.6),), ((-3, 0, -8.6),), ((-8, .3, -10.2),)], 'yarn': [((-10.2, -1.2, -7.9), S(7), S(.13), 3), ((-10.6, -.9, -8.6), S(4), S(.12), 3), ((8.6, -.8, 12.8), S(3.5), S(.12), 3)], 'len': [((0, 0, 0), S(tot))], 'weed': [((3.2, -1.4, 7.5), S(6), S(.45), 1)]}
    write('sock', .28, parts, m, [((x, 0, z), 2.4) for x, z in P[::9]], rays=30)

def boot():
    K = A([(-16.4, 1.3, 14.0, 1.3), (-17.1, 3.0, 14.8, 3.4), (-16.6, 5.0, 15.0, 5.7), (-14.4, 6.7, 14.6, 8.0), (-11.2, 7.7, 14.0, 10.0), (-7.8, 9.0, 13.6, 12.0), (-4.4, 11.1, 13.5, 14.2), (-2.0, 13.8, 13.8, 16.7), (-.7, 17.0, 14.2, 19.6), (-.4, 20.6, 14.5, 22.6), (-1.0, 24.0, 15.1, 25.6)]); NV, NU = 86, 124
    C = catmull(K, NV); kv = np.linspace(0, 10, NV); wv = np.interp(kv, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [4.45, 4.9, 4.85, 4.5, 4.1, 3.95, 4.0, 4.2, 4.5, 4.75, 5.1]); foot = 1 - ss(3.5, 7, kv)
    def base(j, u): # u: 0 front centre .. pi back centre; negative = other side
        s = (1 - np.cos(u)) / 2; f, b = C[j, :2], C[j, 2:]; x, z = f + (b - f) * s
        fp = np.interp(s, [0, .12, .28, .45, .62, .78, .9, 1], [.8, .95, 1.03, .93, .78, .74, .76, .74]); fp = fp * foot[j] + (1 - foot[j]) * (1 - .16 * abs(s - .5) * 2 * .6)
        y = np.sign(np.sin(u)) * abs(np.sin(u))**.78 * wv[j] * fp; y += foot[j] * (1.0 * (1 - s)**2 - .35) ; return x, y, z
    def u0(j): # half opening of the throat
        g = 0 if kv[j] < 4.7 else np.interp(kv[j], [4.7, 4.95, 5.6, 8, 10], [0, .75, 1.25, 1.7, 2.5])
        if g == 0: return 0
        lo, hi = 0, 1.2
        for _ in range(24): m = (lo + hi) / 2; yy = base(j, m)[1] - base(j, 0)[1]; lo, hi = (m, hi) if yy < g else (lo, m)
        return lo
    U = np.zeros((NV, NU)); G = np.zeros((NV, NU, 3)); t = np.linspace(0, 1, NU); t = t + .035 * np.sin(4 * np.pi * t) * -1
    for j in range(NV):
        o = u0(j); U[j] = o + (2 * np.pi - 2 * o) * t
        for i in range(NU): G[j, i] = base(j, U[j, i])
    n = unit(np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0))); n[:, 0] = n[:, 1]; n[:, -1] = n[:, -2]
    cl = np.where(U[:, 0] == 0)[0]; av = unit(n[cl, 0] + n[cl, -1]); n[cl, 0] = av; n[cl, -1] = av
    if (n[40, 30] * (G[40, 30] - G[40].mean(0))).sum() < 0: n = -n
    sid = np.where(U < np.pi, 1, -1); x, y, z = G[..., 0], G[..., 1], G[..., 2]; front = np.zeros((NV, NU)) # surface distance from the throat edge
    seg = np.linalg.norm(np.diff(G, axis=1), axis=2); cum = np.concatenate([np.zeros((NV, 1)), np.cumsum(seg, 1)], 1); front = np.minimum(cum, cum[:, -1:] - cum); kk = np.repeat(kv[:, None], NU, 1)
    capx = -11.3 + .06 * (y - .6)**2; d = np.zeros((NV, NU)); M = np.zeros((NV, NU))
    toe = 1 - ss(-.12, .12, x - capx); d += toe * .16
    eye = (1 - ss(2.75, 3.0, front)) * ss(4.55, 4.75, kk); d += eye * .16
    heel = ss(7.7, 8.0, x - .10 * (z - 1)) * (1 - ss(9.3, 9.6, z + .3 * abs(y))); d += heel * .15
    back = (1 - ss(.95, 1.15, abs(y - y.mean()))) * (x > 8) * ss(9, 9.4, z); d += back * .14
    coll = ss(9.05, 9.2, kk); d += coll * (.12 + .28 * np.sin(np.clip((kk - 9.1) / .9, 0, 1) * np.pi)); M = np.maximum.reduce([toe, eye, heel, coll * .6])
    for j in range(NV):
        for i in range(NU):
            p = G[j, i]; q = (p[0] - .8 * abs(p[1])**.8 * .5)
            cr = sum(a * np.exp(-((q - c - .5 * nz((p[1] * .5, c, 1))) / w)**2) for c, a, w in ((-9.6, -.34, .42), (-8.3, -.42, .45), (-6.9, -.3, .4), (-7.6, .12, .3), (-5.7, -.18, .4))) * (1 - ss(.2, 1, abs(p[1]) / 6)) * ss(4.6, 7, p[2]) * (kv[j] < 7)
            an = sum(a * np.exp(-((p[2] - c + .28 * (p[0] - 5) + .6 * nz((p[0] * .3, c, sid[j, i] * 3))) / w)**2) for c, a, w in ((13.2, -.5, .55), (15.0, -.42, .6), (16.9, -.3, .5), (14.1, .2, .5))) * ss(-1, 3, front[j, i])
            d[j, i] += cr + an + .34 * nz((p[0] * .2, p[1] * .2 + 7 * sid[j, i], p[2] * .2)) + .1 * nz(p, .7)
    slump = ss(8, 26, z); D = G + n * d[..., None]; D[..., 0] += 1.6 * slump**1.4 + .5 * slump * np.sin(z * .5); D[..., 1] += slump * 1.1 * np.sin(z * .17) + slump**2 * .8 * np.cos(U * 2) * .8
    D[..., 2] -= slump**2 * .7 * (1 + np.cos(U * 1 + 1.9))
    def at(j, i): # bilinear on the finished grid
        j = np.clip(j, 0, NV - 1.001); i = np.clip(i, 0, NU - 1.001); a, b = int(j), int(i); f, g = j - a, i - b; m = lambda X: (X[a, b] * (1 - g) + X[a, b + 1] * g) * (1 - f) + (X[a + 1, b] * (1 - g) + X[a + 1, b + 1] * g) * f
        return m(D), unit(m(n))
    V = D.reshape(-1, 3); F = grid_faces(NU, NV); m0 = M.reshape(-1); uv = np.stack([np.tile(np.linspace(0, 1, NU), NV), np.repeat(np.linspace(0, 1, NV), NU)], 1)
    # weld the closed vamp seam, then give the leather real thickness
    bm = bmesh.new(); bm.from_mesh(to_mesh(V, F)); ly = bm.verts.layers.float.new('m'); bm.verts.ensure_lookup_table()
    for i, q in enumerate(bm.verts): q[ly] = m0[i]
    bmesh.ops.remove_doubles(bm, verts=[q for q in bm.verts if q.co.x < -4], dist=.03); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.verts.index_update()
    V1 = A([q.co[:] for q in bm.verts]); m1 = A([q[ly] for q in bm.verts]); F1 = [tuple(q.index for q in f.verts) for f in bm.faces]; bm.free()
    if BVHTree.FromPolygons([tuple(q) for q in V1], F1).ray_cast(Vector((8, -30, 5)), Vector((0, 1, 0)))[1].y > 0: F1 = [f[::-1] for f in F1]
    V2, F2 = modify(V1, F1, lambda o: (setattr(o.modifiers.new('s', 'SOLIDIFY'), 'thickness', .34), setattr(o.modifiers['s'], 'offset', -1)))
    nn = len(V1); zc = 9.0; F2 = [f for f in F2 if not all(i >= nn for i in f) or max(V2[i][2] for i in f) > zc]; m2 = np.concatenate([m1, np.full(len(V2) - nn, .02)])
    used = sorted({i for f in F2 for i in f}); mp = {i: k for k, i in enumerate(used)}; parts = [Part('upper', 'leather', V2[used], [tuple(mp[i] for i in f) for f in F2], mask=m2[used], angle=70)]
    # insole / dark floor closing the upper
    o0 = D[0]; cen = o0.mean(0); ins = A([cen + (p - cen) * k for k in (.99, .6, .25, .001) for p in o0]); ins[:, 2] = 1.7; parts.append(Part('insole', 'welt', ins, grid_faces(NU, 4), angle=80))
    # tongue
    tn = 22; tj = np.linspace(4.2 / 10 * (NV - 1), NV - 1, 40); TV, TU = [], []
    for a, j in enumerate(tj):
        L0, NL = at(j, 0); L1, NR = at(j, NU - 1); mid = (L0 + L1) / 2; ac = unit(L0 - L1) if np.linalg.norm(L0 - L1) > .3 else A([0, 1., 0]); nm = unit(NL + NR); nm = nm - ac * nm.dot(ac); nm = unit(nm); w = np.interp(a / 39, [0, .2, 1], [1.2, 2.6, 3.9])
        for i in range(tn): s = i / (tn - 1) * 2 - 1; TV.append(mid + ac * w * s - nm * (.55 + .9 * s * s * w / 3 - .1 * nz((s * 2, a * .3, 5)) - .14 * np.sin(a * .55 + s * 1.5)))
        TU += [(i / (tn - 1), a / 47) for i in range(tn)]
    ext = A(TV[-tn:]); dr = unit(ext.mean(0) - A(TV[-4 * tn:-3 * tn]).mean(0))
    for a in range(1, 9): fold = a / 8; TV += [p + dr * 2.7 * np.sin(fold * 1.5) + A([-1, 0, 0]) * 2.0 * fold**2 + A([0, 1, 0]) * .3 * np.sin(fold * 3 + i * .3) - (p - ext.mean(0)) * .22 * fold**3 for i, p in enumerate(ext)]; TU += [(i / (tn - 1), (39 + a) / 47) for i in range(tn)]
    tv, tf = modify(A(TV), grid_faces(tn, 48), lambda o: (setattr(o.modifiers.new('s', 'SOLIDIFY'), 'thickness', .3), setattr(o.modifiers['s'], 'offset', 0))); parts.append(Part('tongue', 'leather', tv, tf, mask=np.full(len(tv), .3), angle=60))
    # sole: welt, midsole, outsole, heel; the toe gapes open
    th = np.linspace(0, 1, 97)[:-1]; j0 = np.interp(th, np.linspace(0, 1, NU), np.arange(NU)); O = A([base(0, U[0][int(i)] + (U[0][min(int(i) + 1, NU - 1)] - U[0][int(i)]) * (i % 1))[:2] for i in j0]); c2 = O.mean(0); on = unit(np.stack([np.gradient(np.append(O[:, 1], O[:, 1]))[24:120], -np.gradient(np.append(O[:, 0], O[:, 0]))[24:120]], 1)); on = np.roll(on, 24, 0)
    if (on * (O - c2)).sum() < 0: on = -on
    gap = lambda V: V - np.stack([0 * V[:, 0], 0 * V[:, 0], .021 * np.clip(-6.5 - V[:, 0], 0, 99)**2 * (1 + .03 * V[:, 1])], 1) + np.stack([0 * V[:, 0]] * 2 + [A([.07 * nz(p, .5) for p in V])], 1)
    def slab(prof, sel=None, taper=None):
        W = []
        for off, zz in prof:
            q = O + on * off
            if sel: q = q.copy(); q[:, 0] = np.maximum(q[:, 0], sel + (.5 * np.cos(q[:, 1] * .4)))
            W += [(a, b, zz) for a, b in q]
        n = 96; r = len(prof); f = grid_faces(n, r, True)
        for k, fl in ((0, 0), (r - 1, 1)): # close with inner rings so it can bend
            base_ = A(W[k * n:(k + 1) * n]); cc = base_.mean(0); prev = k * n
            for s in (.7, .4, .12): W += [tuple(cc + (p - cc) * A([1 if False else s, s, 1])) for p in base_]; new = len(W) - n; f += [((prev + i, new + i, new + (i + 1) % n, prev + (i + 1) % n) if fl else (prev + (i + 1) % n, new + (i + 1) % n, new + i, prev + i)) for i in range(n)]; prev = new
            f.append(tuple(prev + i for i in (range(n) if fl else range(n - 1, -1, -1))))
        return A(W), f
    wv_, wf = slab([(.35, 1.32), (.62, 1.28), (.72, 1.12), (.7, .82), (.6, .7)]); parts.append(Part('welt', 'welt', gap(wv_), wf, angle=50))
    ov, of = slab([(.4, .72), (.66, .66), (.74, .5), (.72, -.05), (.62, -.2), (.1, -.22)]); hv, hf = slab([(.6, -.18), (.66, -.3), (.6, -.95), (.7, -1.02), (.64, -1.7), (.72, -1.78), (.7, -2.4), (.5, -2.55)], 6.3)
    lug = []; R = random.Random(3); tr = BVHTree.FromPolygons([(a, b, 0) for a, b in O], [tuple(range(96))]); inside = lambda a, b: tr.ray_cast(Vector((a, b, 5)), Vector((0, 0, -1)))[0] is not None
    for a in np.arange(-15.6, 5.2, 2.05):
        for s in (-1, 0, 1):
            cx, cy = a + (.55 if s else 0), 1.0 * (1 - (a + 16) / 31)**2 - .35 + s * 2.35; w, l = (.72, 1.0) if s else (.62, .85); ang = s * .5
            if not all(inside(cx + p * w * 1.15, cy + q * l * 1.05) for p in (-1, 1) for q in (-1, 1)): l *= .72; cy *= .84
            if not all(inside(cx + p * w, cy + q * l * .9) for p in (-1, 1) for q in (-1, 1)): continue
            h = .62 * (.55 + .45 * R.random()) * (1 - .55 * np.exp(-((a + 11) / 3)**2)); v = []
            for zz, k in ((-.15, 1.12), (-.2 - h * .8, 1), (-.2 - h, .86)): v += [(cx + (p * w * np.cos(ang) - q * l * np.sin(ang)) * k, cy + (p * w * np.sin(ang) + q * l * np.cos(ang)) * k, zz) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            v, f = slice_up(A(v), grid_faces(4, 3, True, True) + [(8, 9, 10, 11)[::-1]], .6); lug.append((v, f))
    v, f, _ = merge([(ov, of), (hv, hf)] + lug); parts.append(Part('sole', 'solerubber', gap(v), f, angle=38))
    pegs = [] # hobnails showing in the gape
    for i in range(96):
        if O[i, 0] < -8.6 and i % 3 == 0: p = O[i] - on[i] * .35; b = gap(A([[p[0], p[1], 1.3]]))[0]; pegs.append(tube(A([b - A([0, 0, .1]), b + A([.05, 0, .45 + .3 * ((i * .37) % 1)]), b + A([.12, 0, .9 + .35 * ((i * .37) % 1)])]), A([.1, .085, .02]), 6))
    # eyelets, hooks and laces
    E = [[], []]; ey, dark = [], []; vs = np.linspace(5.25, 9.55, 6) / 10 * (NV - 1)
    for j in vs:
        for s in (0, 1):
            jj = int(j); i = int(np.argmin(abs(cum[jj, :NU // 2] - 1.35))); i = i if s == 0 else NU - 1 - i; p, m = at(j, i + .01); E[s].append((p, m)); t1 = unit(np.cross(m, [0, .3, 1.])); t2 = np.cross(m, t1); a = np.linspace(0, 2 * np.pi, 21)
            ey.append(tube(p + m * .1 + (np.cos(a)[:, None] * t1 + np.sin(a)[:, None] * t2) * .43, .15, 8, caps=False)[:2]); dk = [p + m * .06 + (np.cos(q) * t1 + np.sin(q) * t2) * .34 for q in a[:-1]]; dark.append((A(dk), [tuple(range(20)), tuple(range(20))[::-1]]))
    v, f, _ = merge(ey); parts.append(Part('eyelets', 'brass', v, f, angle=60)); v, f, _ = merge(dark); parts.append(Part('holes', 'dark', v, f))
    v, f, _ = merge([p[:2] for p in pegs]); parts.append(Part('nails', 'iron', v, f, angle=60))
    lc = []
    def lace(a, b, over):
        (p, m), (q, l) = a, b; nm = unit(m + l); h = .55 + .28 * over; lc.append(tube(catmull([p - m * .1, p + m * .28 + (q - p) * .06, (p * 2 + q) / 3 + nm * h, (p + q * 2) / 3 + nm * h, q + l * .28 + (p - q) * .06, q - l * .1], 26), .27, 10, .55, nm))
    lace(E[0][0], E[1][0], 0)
    for k in range(5): lace(E[0][k], E[1][k + 1], 1); lace(E[1][k], E[0][k + 1], 0)
    v, f, u = merge(lc); parts.append(Part('laces', 'lace', v, f, u, angle=70))
    # pull tab
    p, m = at(NV - 3, NU / 2); up = A([0, 0, 1.]); path = catmull([p + m * .15 - up * 1.6, p + m * .4 + up * .4, p + m * .55 + up * 2.3, p + m * .1 + up * 2.9, p - m * .5 + up * 2.2, p - m * .6 - up * .2], 26); parts.append(Part('tab', 'webbing', *tube(path, .75, 12, .16, m), angle=60))
    st = [] # stitches: pos, direction, normal
    def run(pts, step=.42):
        P = A([p for p, _ in pts]); Nn = A([q for _, q in pts]); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        for a in np.arange(step / 2, l[-1], step):
            if R.random() < .05: continue
            q = A([np.interp(a, l, P[:, k]) for k in range(3)]); e = A([np.interp(min(a + .1, l[-1]), l, P[:, k]) for k in range(3)]); w = unit(A([np.interp(a, l, Nn[:, k]) for k in range(3)])); g = A([np.interp(max(a - .1, 0), l, P[:, k]) for k in range(3)]); st.append((q + w * .015, unit(e - g), w))
    tr = BVHTree.FromPolygons([tuple(q) for q in V1], F1)
    def proj(o, d): h = tr.ray_cast(Vector(o), Vector(d).normalized()); return None if h[0] is None else (A(h[0]), -A(h[1]) if h[1].dot(Vector(d)) > 0 else A(h[1]))
    for off in (-.28, -.72):
        q = []
        for a in np.linspace(-1.45, 1.45, 60): y_ = .6 + 9 * np.sin(a); h = proj((-11.3, .6 + 20 * np.sin(a), 3 + 20 * np.cos(a)), (0, -np.sin(a), -np.cos(a))); xx = -11.3 + .06 * (h[0][1] - .6)**2 + off if h else 0; h = h and proj((xx, .6 + 20 * np.sin(a), 3 + 20 * np.cos(a)), (0, -np.sin(a), -np.cos(a))); h and q.append(h)
        run(q)
    for s in (0, 1):
        for dist in (.3, 2.45): 
            q = []
            for j in np.arange(4.9 if dist < 1 else 4.65, 9.95, .1) / 10 * (NV - 1): i = float(np.interp(dist, cum[int(j), :NU // 2], np.arange(NU // 2))); q.append(at(j, i if s == 0 else NU - 1 - i))
            run(q)
    for sgn in (-1, 1): run([h for h in (proj((8.3 + .1 * (zz - 1), sgn * 20, zz), (0, -sgn, 0)) for zz in np.linspace(1.6, 9.0, 30)) if h]); run([h for h in (proj((xx, sgn * 20, 9.15 - .3 * 3.5), (0, -sgn, 0)) for xx in np.linspace(9.2, 13.4, 20)) if h])
    run([at(9.12 / 10 * (NV - 1), i) for i in np.linspace(8, NU - 9, 90)])
    t2 = [gap(A([[*(O[i] + on[i] * .45), 1.335]]))[0] for i in range(96)]; run([(p, A([0, 0, 1.])) for p in t2], .55)
    t = bvh([p for p in parts if p.name in ('upper', 'sole', 'welt')]); m = {'stitch': st}
    m['barn'] = barn(scatter(t, [((11, -30, 3.6), (0, 1, 0)), ((9.5, -30, 1.8), (0, 1, .02)), ((-13, -30, 3.6), (.2, 1, 0)), ((13, -30, 17), (0, 1, -.1)), ((11, 30, 6), (0, -1, 0)), ((-2, 30, 3), (0, -1, 0)), ((11.5, -30, -1.5), (0, 1, 0)), ((-3, 1, -30), (0, 0, 1)), ((9, 1, -30), (0, 0, 1))], (7, 15), 2.3, (.2, .75), 4))
    m['drip'] = drips([p for p in parts if p.name in ('sole',)], 5) + [((gap(A([[-17, .6, .3]]))[0]),)]
    a, b = E[0][5], E[1][5]; m['lace'] = [(a[0] + a[1] * .1, S(17), S(.36), 2), (b[0] + b[1] * .1, S(13), S(.36), 2)]
    w1, w2 = at(NV - 1, NU * .28)[0], at(NV - 1, NU * .74)[0]; m['weed'] = [(w1, S(21), S(1.7), 0), (w1 + A([.8, 0, 0]), S(14), S(1.2), 0), (w2, S(18), S(1.5), 0), ((-14.5, -1.5, 0.6 - 1.3), S(10), S(.7), 1), ((-12.6, -2.4, .3), S(13), S(.9), 0), ((4.5, -2.5, -.3), S(8), S(.6), 1)]
    write('boot', .34, parts, m, [((x, .3, 4.0), 4.0) for x in range(-13, 13, 4)] + [((7.2, .2, z), 5.0) for z in range(8, 24, 4)] + [((3.5, .2, z), 4.4) for z in range(10, 24, 4)] + [((11, .2, z), 4.4) for z in range(8, 24, 4)], ao_dist=.25)

def log():
    NU, NV = 104, 120; R = random.Random(2); V, uv = [], []
    def ring(x, k, end, a):
        c, s = np.cos(a), np.sin(a); e = (abs(c)**3.2 + abs(s)**3.2)**(-1 / 3.2); p = A([x, c * 6.4 * e, s * 5.4 * e])
        q = p * A([.05, 1, 1]); r = 1 + .05 * fbm(q, .22, 3) + .05 * nz(p * A([.028, .7, .7])) + .028 * nz(p * A([.05, 1.7, 1.7])) - .1 * max(0, nz(p * A([.02, .42, .42]) + 7) - .25)
        r -= .5 * max(0, fbm(p * A([.5, .8, .8]) + 31, .16, 2) - .32) ; r *= 1 - .16 * ss(28, 42, abs(x)) * (.6 + nz((a * 1.2, 0, np.sign(x) * 5))); return p, r * k
    def bend(p): p = A(p); p[1] += 1.6 * np.sin(p[0] * .045 + .6); p[2] += 1.5 * np.cos(p[0] * .035); t = p[0] * .0042; c, s = np.cos(t), np.sin(t); return A([p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c])
    def splint(y, z, left): # broken end: long shards along the grain
        g = noise.cell(Vector((y * .55 + 40, z * .8, left * 9))) ; h = abs(nz((y * .9, z * 1.5, left * 4 + .5))); return (left * (2.6 * nz((y * .16, z * .22, left * 3)) + 2.8 * g * g + 2.4 * h) * (1.0 if left < 0 else .22))
    for j in range(NV):
        x = -40 + 80 * j / (NV - 1)
        for i in range(NU):
            p, r = ring(x, 1, 0, i / NU * 2 * np.pi); y, z = p[1] * r, p[2] * r; e = ss(33, 40, abs(x)); xx = x + e * splint(y, z, np.sign(x)); V.append(bend((xx, y, z))); uv.append((i / NU, j / (NV - 1)))
    F = grid_faces(NU, NV, True, True); 
    for left in (-1, 1):
        prev = 0 if left < 0 else NU * (NV - 1)
        for k in (.94, .86, .77, .68, .59, .5, .41, .32, .23, .14, .05):
            o = len(V)
            for i in range(NU): p, r = ring(left * 40, 1, 1, i / NU * 2 * np.pi); y, z = p[1] * r * k, p[2] * r * k; V.append(bend((left * 40 + splint(y, z, left) - left * (2.2 * (1 - k) * (left < 0)), y, z))); uv.append((i / NU, 0))
            F += [(prev + i, prev + (i + 1) % NU, o + (i + 1) % NU, o + i) if left < 0 else (prev + (i + 1) % NU, prev + i, o + i, o + (i + 1) % NU) for i in range(NU)]; prev = o
        F.append(tuple(prev + i for i in (range(NU) if left < 0 else range(NU - 1, -1, -1))))
    parts = [Part('log', 'driftwood', V, F, A(uv), angle=62)]; t = bvh(parts); I = []
    if t.ray_cast(Vector((0, -30, 0)), Vector((0, 1, 0)))[1].y > 0: parts[0].F = [f[::-1] for f in parts[0].F]; t = bvh(parts)
    for x, z, L, tilt in ((-22, 2.2, 4.4, .25), (-16.5, -1.6, .5, 0), (24, 1.2, 3.0, -.3), (30, -2.0, .4, 0)): # ship's spikes, bent and rusted
        h = t.ray_cast(Vector((x, -30, z)), Vector((0, 1, 0))); p, n = A(h[0]), A(h[1]); q = p + n * L; q2 = q + A([tilt * L * 1.2, 0, -.5 * L * abs(tilt)]); I.append(tube(catmull([p - n, p + n * L * .5, q, q2], 12), .5, 8)); T = unit(q2 - q + n * .2) ; I.append(dome(q2, T, .95, .45, 12, 3)); I.append(dome(p - n * .1, n, 1.1, .35, 12, 3))
    v, f, _ = merge([i[:2] for i in I]); parts.append(Part('spikes', 'iron', v, f, angle=50)); RP = []
    for k in range(4): # rope lashing, three-strand
        a = np.linspace(0, 2 * np.pi, 90); pth = []
        for q in a: d = Vector((0, np.cos(q), np.sin(q))); x = 8.2 + k * 1.75 + .75 * np.sin(q + k * 1.3) * (.4 + .3 * (k % 2)) + q / 6.283 * 1.6; o = bend((x, 0, 0)); h = t.ray_cast(Vector(o) + d * 25, -d); pth.append(A(h[0]) + A(d) * (.62 + (.5 if k == 3 else 0)))
        RP.append(tube(A(pth), .8, 12))
    h0 = RP[3][0][:12].mean(0); v, f, u = merge(RP); parts.append(Part('rope', 'rope', v, f, u, angle=70)); al = bvh(parts)
    m = {'barn': barn(scatter(al, [((x, -30, z), (0, 1, 0)) for x, z in ((-34, -3), (-30, 1), (-6, -4), (0, -2), (-2, 3), (34, 2), (20, -4))] + [((x, y, 30), (0, 0, -1)) for x, y in ((-26, 1), (3, -2), (31, 0))] + [((x, y, -30), (0, 0, 1)) for x, y in ((-12, 0), (10, 2), (-28, -1))] + [((x, 30, z), (0, -1, 0)) for x, z in ((-20, 0), (5, -2), (28, 1))], (12, 26), 4.4, (.3, 1.9), 12)), 'drip': drips(parts[:1], 7)}
    W = []
    for x, y, l, w, ty in ((-31, -5.5, 24, 2.2, 0), (-28, -6, 30, 2.6, 0), (-25.5, -5, 17, 1.6, 0), (-3, -6, 14, 1.2, 1), (1, -6.4, 22, 2.0, 0), (17, -6, 26, 2.3, 0), (20, -5.6, 16, 1.4, 1), (35, -4, 18, 1.7, 0)): h = t.ray_cast(Vector((x, y * .5, -40)), Vector((0, 0, 1))); W.append((A(h[0]) + A([0, 0, .3]), S(l), S(w), ty))
    m['weed'] = W; m['lace'] = [(h0, S(15), S(.75), 4)]; write('log', .8, parts, m, [(bend((x, 0, 0)), 6.2) for x in range(-36, 38, 6)])

def chest():
    g = glb('chest'); OPEN = 42; piv = (0, 16.6, 24.2); L = {}; J = random.Random(9)
    def dent(V, amp, f): return V + amp * A([[nz(v, f), nz(v + 17, f), nz(v + 31, f)] for v in V])
    lidrot = lambda V: rot(V, 'X', -OPEN, piv)
    for name, (V, F, mat) in g.items():
        if mat == 'oak': V = V + A([J.uniform(-.12, .12), J.uniform(-.1, .1), 0]); V, F = slice_up(V, F, 2.9, .3 if 'floor' not in name else 0); V = dent(V, .16, .22) + .05 * A([[nz(v, 1.1), nz(v + 5, 1.1), nz(v + 9, 1.1)] for v in V])
        elif mat in ('iron', 'brass'):
            if len(F) < 90 and name not in ('lock_body',): V, F = slice_up(V, F, 1.9, .16, 3); V = dent(V, .11, .35)
        elif mat == 'dark': pass
        if name.startswith('lid_'): V = lidrot(V)
        if name.startswith('lock_') : V = rot(V, 'Y', 7, (0, -18, 18.7))
        L.setdefault(mat, []).append((V, F, 1. if name[:2] in ('ps', 'pt') or name.startswith('lid_e') else 0.)); 
    parts = []
    for k, (V, F, sw) in enumerate(L['oak']): parts.append(Part('oak%d' % k, 'oak', V, F, mask=np.full(len(V), sw), angle=32))
    rv = [] # rivets
    for sx in (-15.5, 15.5):
        for z in (2.4, 7.4, 12.6, 17.8): rv += [dome((sx, -17.03, z), (0, -1, 0), .75, .5), dome((sx, 17.0, z), (0, 1, 0), .75, .5)]
    for x, w in ((-15.5, 1), (15.5, 1), (-25.7, .7), (25.7, .7)):
        for a in (14, 40, 66, 92, 118, 144, 168): q = np.radians(a); p = A([x, -17.15 * np.cos(q), 24.35 + 12.95 * np.sin(q)]); v, f = dome(p, (0, -np.cos(q) / 17, np.sin(q) / 13), .75 * w, .45); rv.append((lidrot(v), f))
    for sx in (-1, 1):
        for z in (2.6, 9.4, 16.2, 22.2): rv += [dome((sx * 23.6, -16.95, z), (0, -1, 0), .6, .4), dome((sx * 26.95, -13.4, z), (sx, 0, 0), .6, .4), dome((sx * 26.95, 13.4, z), (sx, 0, 0), .6, .4)]
    for x, z in ((-3.1, 14.6), (3.1, 14.6), (-3.1, 20.3), (3.1, 20.3)): L['brass'].append((*dome((x, -17.1, z), (0, -1, 0), .42, .3), 0))
    H = []
    for sx in (-1, 1): # side handles
        V = [(sx * 26.6, y, z) for y, z in ((-3.4, 11), (3.4, 11), (3.4, 15.4), (-3.4, 15.4))]; b, f = slice_up(A(V + [(sx * 27.1, y * .96, 13.2 + (z - 13.2) * .93) for _, y, z in V]), [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] if sx > 0 else [(7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], 1.2); H.append((b, f))
        for y in (-2.7, 2.7): H.append(tube([(sx * 26.9, y, 14.4), (sx * 28.0, y, 14.5), (sx * 28.3, y, 13.6), (sx * 27.0, y, 13.0)], .42, 8)[:2])
        a = np.linspace(0, np.pi, 26); H.append(tube(catmull([(sx * 27.9, -3.4, 13.8), (sx * 27.9, -2.5, 13.8), (sx * 27.9, 2.5, 13.8), (sx * 27.9, 3.4, 13.8), (sx * 28.3, 4.0, 12.2), (sx * 28.7, 3.6, 9.4), (sx * 28.9, 1.4, 8.3), (sx * 28.9, -1.4, 8.3), (sx * 28.7, -3.6, 9.4), (sx * 28.3, -4.0, 12.2), (sx * 27.9, -3.4, 13.8)], 60), .5, 10)[:2])
    v, f, _ = merge([i[:2] for i in L['iron']] + rv + H); parts.append(Part('iron', 'iron', v, f, angle=35))
    v, f, _ = merge([i[:2] for i in L['brass']]); parts.append(Part('brass', 'brass', v, f, angle=35)); v, f, _ = merge([i[:2] for i in L['dark']]); parts.append(Part('dark', 'dark', v, f))
    hz = lambda x, y: 21.6 + 3.6 * np.exp(-((x + 5) / 13)**2 - ((y + 1) / 10)**2) + 2.4 * np.exp(-((x - 13) / 8)**2 - ((y - 3) / 8)**2) + .5 * nz((x * .25, y * .25, 2))
    nx, ny = 44, 28; HV = [(x, y, hz(x, y) - .5) for y in np.linspace(-14.6, 14.6, ny) for x in np.linspace(-24.6, 24.6, nx)]; parts.append(Part('heap', 'heap', HV, grid_faces(nx, ny), angle=80))
    al = bvh(parts); coins = []; R = random.Random(11)
    for k in range(430):
        x, y = R.uniform(-23.4, 23.4), R.uniform(-13.6, 13.6)
        if k < 60: y = R.uniform(-13.8, -9)
        e = .4; n = unit(A([-(hz(x + e, y) - hz(x - e, y)) / (2 * e), -(hz(x, y + e) - hz(x, y - e)) / (2 * e), 1.]) + A([R.gauss(0, .3), R.gauss(-.05, .3), 0])); coins.append((A([x, y, hz(x, y) + R.uniform(-.25, .35)]), n, S(R.choice((1.45, 1.55, 1.7))), round(R.random(), 3)))
    for x in (-19.5, 18, 9.5, -8): coins.append((A([x, -15.9, 24.45]), unit(A([R.gauss(0, .1), -.25, 1])), S(1.6), .5)) # spilling on the rim
    gems = [((-7, -8.5, hz(-7, -8.5) + .9), A([.2, -.5, .8]), S(1.5), .05), ((6, -9.5, hz(6, -9.5) + .8), A([-.3, -.6, .7]), S(1.25), .5), ((13.5, -6, hz(13.5, -6) + 1.0), A([.1, -.4, .9]), S(1.7), .85)]
    pp = catmull([(-16, -6, 0), (-13, -10, 0), (-9.5, -11.5, 0), (-3, -11, 0), (0, -7, 0), (3, -11.6, 0), (9, -12.5, 0), (15, -11, 0), (19, -6, 0)], 400); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pp, axis=0), axis=1))]); pearls = [(A([np.interp(s, ln, pp[:, 0]), np.interp(s, ln, pp[:, 1]), hz(np.interp(s, ln, pp[:, 0]), np.interp(s, ln, pp[:, 1])) + 1.0]), S(.52 + .04 * np.sin(s))) for s in np.arange(0, ln[-1], 1.08)]
    rays = [((x, -40, z), (0, 1, 0)) for x, z in ((-23, 4), (-20, 8), (-10, 3), (22, 3), (24, 9), (8, 2), (-24, 17), (20, 14))] + [((40, y, z), (-1, 0, 0)) for y, z in ((-9, 4), (6, 6), (10, 18))] + [((-40, y, z), (1, 0, 0)) for y, z in ((-9, 5), (4, 3), (-11, 16))] + [((x, 10, 80), (0, 0, -1)) for x in (-21, 23, 5)] + [((x, 40, z), (0, -1, 0)) for x, z in ((-20, 6), (3, 4), (18, 12))]
    sm = [p for p in parts if p.mat != 'heap']
    m = {'barn': barn(scatter(bvh(sm), rays, (12, 26), 4.6, (.35, 1.45), 21)), 'coin': coins, 'gem': gems, 'pearl': pearls, 'drip': drips(sm, 6), 'star': [((-19.6, -17.35, 13.6), A([0, -1., 0]), S(5.6), .3)]}
    m['weed'] = [((-24, -16.8, 1), S(17), S(1.7), 0), ((-21, -16.8, .6), S(22), S(2.1), 0), ((24, -16.9, .8), S(14), S(1.4), 1), ((21.5, -16.8, .4), S(19), S(1.8), 0), ((4, -16.6, .2), S(11), S(1.), 1)]; q = lidrot(A([[20, -17.2, 25.5], [22.5, -17.3, 25.4], [-23, -17.2, 25.6]])); m['weed'] += [(q[0], S(14), S(1.6), 0), (q[1], S(20), S(1.9), 0), (q[2], S(9), S(1.1), 1)]
    write('chest', .55, parts, m, [((x, y, z), 8.6) for x in range(-18, 20, 9) for y in (-8, 8) for z in (9, 15)] + [((x, 12, 40), 9) for x in range(-18, 20, 12)], ao_dist=.35, rays=30)
ALL = dict(can=can, tire=tire, bottle=bottle, duck=duck, sock=sock, boot=boot, log=log, chest=chest)
for n in (sys.argv[sys.argv.index('--') + 1:] or ALL): bpy.ops.wm.read_factory_settings(use_empty=True); ALL[n]()
