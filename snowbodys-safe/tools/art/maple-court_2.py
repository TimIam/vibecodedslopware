"""Maple Court, second half of the props: what its nine models share, and a rebuild-all.

  node tools/art/make.mjs mc_hatchback mc_inflatable_walrus mc_trampoline mc_hedge_tall mc_island_sign mc_gnome mc_house_frost mc_maple_tree mc_goose_titan
or  blender --background --factory-startup --python tools/art/maple-court_2.py        (no checks, no pictures)

Each model is props/<name>.py, starting with  from kit import *  and  exec(open(HERE + '/maple-court_2.py').read()).
Hard parts are in sculta/<name>.sculta. Blender axes: Z up, the front faces -Y."""
NAMES = ['mc_inflatable_walrus', 'mc_hatchback', 'mc_trampoline', 'mc_hedge_tall', 'mc_island_sign', 'mc_gnome', 'mc_house_frost', 'mc_maple_tree', 'mc_goose_titan']
if __name__ == '__main__':
    import runpy, sys, os
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
    for _n in NAMES:
        runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'props', _n + '.py'), run_name='prop')
    raise SystemExit
from kit import *


N_ = 'srf_puffer'      # nylon with our own UVs, so the material's baffles come wide apart


def spline(pts, n):
    """n points along a smooth curve through pts (any dimension), ends included."""
    P = np.array([tuple(q) for q in pts], float); m = len(P); out = []
    for t in np.linspace(0, m - 1, n):
        i = min(int(t), m - 2); f = t - i
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, m - 1)]
        out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def skin(p, path, radii, mat, color, lobes=10, sub=5, rings=24, pinch=.05, pucker=.35, side=(1, 0, 0), cross=(), shape=None, seam=.5, turn=0.0, tone=None, **kw):
    """Sewn, blown-up nylon: a closed tube along path, elliptical (radii = [(a, b)] or numbers), made of `lobes` long panels.
    The seams sink in, darken, and pucker a little ring by ring, as stitched cloth under pressure does. cross = rings (0..1 along
    the path) with a seam across. shape(Vector) moves points at the end; tone(Vector) -> multiplier or rgb."""
    P = spline(path, rings); R = np.maximum(spline([(r, r) if isinstance(r, (int, float)) else r for r in radii], rings), .005)
    ts = {3: [0, .22, .6], 4: [0, .13, .5, .87], 5: [0, .11, .36, .64, .89], 6: [0, .08, .28, .5, .72, .92]}.get(sub, [i / sub for i in range(sub)])
    cr = {int(round(c * (rings - 1))) for c in cross}; side = Vector(side); V, T = [], []; m = lobes * len(ts)
    for i in range(rings):
        t = Vector(P[min(i + 1, rings - 1)] - P[max(i - 1, 0)]).normalized(); a = (side - t * side.dot(t)).normalized(); b = t.cross(a)
        for k in range(lobes):
            for j, f in enumerate(ts):
                an = 2 * math.pi * (k + f) / lobes + turn; s = abs(math.sin(math.pi * f)) ** .55; q = 1 - pinch * (1 - s)
                near = min(f, 1 - f) < .15
                if pucker and near:
                    q *= 1 + pinch * pucker * (1 if i % 2 else -1) * (.6 if f == 0 else 1)
                if i in cr:
                    q *= 1 - pinch * .9
                V.append(Vector(P[i]) + (a * math.cos(an) * R[i][0] + b * math.sin(an) * R[i][1]) * q)
                g = seam if f == 0 else .86 if near else 1.0
                g = min(g, seam * 1.15) if i in cr else g
                T.append((g, g * 1.0, g + (1 - g) * .10))
    if shape:
        V = [Vector(shape(v)) for v in V]
    if tone:
        T = [tuple(np.array(c) * tone(v)) for c, v in zip(T, V)]
    uv = None
    if mat.startswith('srf_') or mat == N_:            # the tile at half its usual density: big calm panels
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]) + np.maximum(0, R.max(0)[1] - R[:, 1]) * .6; g = 2 * math.pi * R.max() * .54; w = [(k + f) / lobes for k in range(lobes) for f in ts] + [1.0]
        o = p.rnd.random(); uv = []
        for i in range(rings - 1):
            for k in range(m): uv += [(w[k] * g + o, L[i] * .54 + o), (w[k + 1] * g + o, L[i] * .54 + o), (w[k + 1] * g + o, L[i + 1] * .54 + o), (w[k] * g + o, L[i + 1] * .54 + o)]
    F = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(rings - 1) for k in range(m)]
    F += [tuple(range(m))[::-1], tuple((rings - 1) * m + k for k in range(m))] if max(R[0]) > .01 or max(R[-1]) > .01 else []
    if uv and len(F) > (rings - 1) * m:
        uv += [(V[i].x * .6, V[i].y * .6) for f in F[(rings - 1) * m:] for i in f]
    for q in (dict(wear=0), dict(smooth=180), dict(vary=.03)):
        for a, b in q.items():
            kw.setdefault(a, b)
    return p.mesh(V, F, mat, color, uv=uv, tint=T, **kw)


def puff(p, at, r, mat, color, rot=(0, 0, 0), rings=12, lobes=6, sub=4, blunt=1.0, tone=None, **kw):
    """A sewn ellipsoid cushion. r = (rx, ry, rz) with its panels running along its own Z; blunt < 1 = fuller ends."""
    M = Euler([math.radians(a) for a in rot]).to_matrix(); at = Vector(at)
    t = np.linspace(0, math.pi, rings)
    path = [at + M @ Vector((0, 0, -math.cos(a) * r[2])) for a in t]; rr = [(max(.005, math.sin(a) ** blunt * r[0]), max(.005, math.sin(a) ** blunt * r[1])) for a in t]
    # points exactly on the ellipsoid: no smoothing pass needed
    return skin(p, path, rr, mat, color, lobes=lobes, sub=sub, rings=rings, side=M @ Vector((1, 0, 0)), tone=tone, **kw)


def decal(p, objs, o, d, fn, nu, nv, mat, color, lift=.006, edge=0.0, up=(0, 0, 1), wrap=False, tone=None, **kw):
    """Cloth, glass or print lying on a surface. fn(u, v) -> (right, up) in metres, u and v 0..1; the points are shot from o along d
    onto objs. The rim lies at `edge`, the middle at `lift`."""
    bvh = _k._bvh(objs); d = Vector(d).normalized(); r = d.cross(Vector(up)).normalized(); w = r.cross(d); V, F, T = [], [], []; o = Vector(o)
    for i in range(nu + 1):
        for j in range(nv + 1):
            x, y = fn(i / nu, j / nv); q, n, _a, _b = bvh.ray_cast(o + r * x + w * y, d)
            if q is None:
                q, n, _a, _b = bvh.find_nearest(o + r * x + w * y + d * o.length * .5)
            rim = (j in (0, nv) or (not wrap and i in (0, nu)))
            n = n if n.dot(d) < 0 else -n
            V.append(q + n * (edge if rim else lift)); g = tone(i / nu, j / nv) if tone else 1.0; T.append((g, g, g) if isinstance(g, (int, float)) else g)
    for i in range(nu):
        for j in range(nv):
            a = i * (nv + 1) + j; F.append((a, a + nv + 1, a + nv + 2, a + 1))
    kw.setdefault('smooth', 60); kw.setdefault('wear', 0)
    return p.mesh(V, F, mat, color, tint=T, **kw)


def disc(rx, ry, tilt=0.0, pw=1.0):
    """For decal(): a filled ellipse, u round it and v outwards."""
    c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    def f(u, v):
        a = -2 * math.pi * u; x = math.cos(a) * rx * max(v, .02) ** pw; y = math.sin(a) * ry * max(v, .02) ** pw
        return x * c - y * s, x * s + y * c
    return f


def text(p, s, width, mat, color, at=(0, 0, 0), rot=(90, 0, 0), depth=.012, bold=.02, res=1, height=None, shape=None, **kw):
    """Lettering in Blender's own font, width metres wide, centred. rot (90,0,0) faces the front (-Y); (90,0,180) the back."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.offset = bold; cu.extrude = .5 if depth else 0
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob, do_unlink=True)
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.9], context='FACES')          # the back is never seen
    xs = [v.co.x for v in bm.verts]; ys = [v.co.y for v in bm.verts]; k = width / (max(xs) - min(xs)); ky = (height / (max(ys) - min(ys))) if height else k
    for v in bm.verts:
        v.co = Vector(((v.co.x - (max(xs) + min(xs)) / 2) * k, (v.co.y - (max(ys) + min(ys)) / 2) * ky, v.co.z * depth))
        if shape:
            v.co = Vector(shape(v.co))
    kw.setdefault('smooth', 30); kw.setdefault('wear', 0); kw.setdefault('dirt', 0)
    return p._add(p.place(_k._obj('text', bm), at, rot), mat, color, **kw)


def heap(p, x0, x1, y0, y1, top, h=.03, bot=None, tris=600, sigma=1.1, depth=.1):
    """A solid of snow from a height field: top(x, y) -> z or None, down to bot(x, y) (default: just under the ground). Steep sides are fine."""
    pad = 4 * h; nx, ny = int((x1 - x0 + 2 * pad) / h) + 1, int((y1 - y0 + 2 * pad) / h) + 1; T = np.full((nx, ny), np.nan); B = T.copy()
    for i in range(nx):
        for j in range(ny):
            x, y = x0 - pad + i * h, y0 - pad + j * h; z = top(x, y)
            if z is not None:
                T[i, j] = z; B[i, j] = bot(x, y) if bot else -.12
    z0 = float(np.nanmin(B)) - 3 * h; shape = (nx, ny, int((float(np.nanmax(T)) - z0) / h) + 5); org = (x0 - pad, y0 - pad, z0)
    P, Q, N = _k._nets(_k._solid([(B, T)], org, h, shape, sigma), org, h)
    return p._snow_obj(P, Q, N, P[:, 2] < (-.05 if not bot else -9), tris, depth, SNOW)


def squeeze(objs, R, z0=-9, z1=9, soft=.12):
    """Press parts into a round slab of radius R, softly: the collider is round and exact, the art must not lie."""
    for o in _k._list(objs):
        for v in o.data.vertices:
            r = math.hypot(v.co.x, v.co.y)
            if z0 <= v.co.z <= z1 and r > R - soft:
                k = (R - soft + soft * math.tanh((r - R + soft) / soft)) / r; v.co.x *= k; v.co.y *= k
        o.data.update()


def census(p):
    """Where the triangles went, biggest first."""
    c = {}
    for o in p.parts:
        k = o.name.split('.')[0] + ' ' + o['mat']; n, t = c.get(k, (0, 0)); c[k] = (n + 1, t + p.tri_count([o]))
    print('   ' + ', '.join(f'{k} x{n}: {t}' for k, (n, t) in sorted(c.items(), key=lambda q: -q[1][1])[:12]))


def reach(p, slabs, label=''):
    """Print how far the finished parts stick out of the round slabs (radius, z0, z1) the collider is made of."""
    V = _k._tris(p.parts)[0]; r = np.hypot(V[:, 0], V[:, 1])
    for R, a, b in slabs:
        m = (V[:, 2] >= a) & (V[:, 2] < b)
        if m.any():
            print(f'   {label} z {a:.2f}..{b:.2f}: radius {r[m].max():.2f} (want {R})')
    print(f'   {label} top {V[:, 2].max():.2f}, x {V[:, 0].min():.2f}..{V[:, 0].max():.2f}, y {V[:, 1].min():.2f}..{V[:, 1].max():.2f}')


import sys as _s
_k = _s.modules['kit']
