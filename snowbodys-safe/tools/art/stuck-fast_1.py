"""Stuck Fast props, part 1: the ship, her mast, lifeboat, crates, ice blocks, ridges, duckboards and a dog.
Every prop is one function; tools/art/props/<name>.py calls it. Build: node tools/art/make.mjs <name> --mood moonlit
Blender axes: Z up, front -Y (the game's +Z). The ship is built in the game's own axes and turned by heel()."""
from kit import *
from kit import _nets, _blur, _from, _tris          # names with an underscore do not come with *

WOOD, PLANK, ICE, GLOW, WHITE = 'srf_wood', 'srf_planks', 'srfw_ice', 'glow_ffb45a', '#ffffff'
DEEP, MID, RIM = '#2f93b8', '#8fd8e8', '#fbffff'          # ink blue core, turquoise, broken edge
IRON, ROPE, BRASS, OCHRE, CREAM = '#59606b', '#d3b27c', '#e0ab48', '#d6963a', '#e9dcba'
Z = Vector((0, 0, 1))
RAW = dict(wear=0, dirt=0)


# ================================================================ shared tools
def mput(objs, M):
    for o in _aslist(objs):
        o.matrix_world = M @ o.matrix_world; o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    return objs


def _aslist(o):
    return list(o) if isinstance(o, (list, tuple)) else [o]


def frame(O, U, W):
    """Matrix whose X is U, Y is W and Z looks out of the surface."""
    U = Vector(U).normalized(); W = Vector(W); N = U.cross(W).normalized(); W = N.cross(U)
    return Matrix(((U.x, W.x, N.x, O[0]), (U.y, W.y, N.y, O[1]), (U.z, W.z, N.z, O[2]), (0, 0, 0, 1)))


def sheet(p, G, mat, C=None, out=None, closed=False, color=WHITE, **kw):
    """Quads over rows of points. C: linear colours, same layout. out: rough direction (or function of the point) it must face."""
    n = len(G[0]); V = [Vector(q) for r in G for q in r]; F = []
    for r in range(len(G) - 1):
        for c in range(n if closed else n - 1):
            k = (c + 1) % n; f = (r * n + c, r * n + k, (r + 1) * n + k, (r + 1) * n + c); F.append(f)
    if out is not None:
        s = 0
        for f in F:
            N = (V[f[2]] - V[f[0]]).cross(V[f[3]] - V[f[1]]); m = (V[f[0]] + V[f[2]]) / 2
            s += N.dot(Vector(out(m) if callable(out) else out))
        if s < 0:
            F = [f[::-1] for f in F]
    kw = {**RAW, 'vary': .05, **kw}
    return p.mesh(V, F, mat, color, tint=None if C is None else [c for r in C for c in r], **kw)


def solid(p, G, mat, C=None, caps=True, color=WHITE, **kw):
    """Closed tube over rings of points (each ring counter-clockwise seen from its far end)."""
    n = len(G[0]); V = [Vector(q) for r in G for q in r]
    F = [(r * n + c, r * n + (c + 1) % n, (r + 1) * n + (c + 1) % n, (r + 1) * n + c) for r in range(len(G) - 1) for c in range(n)]
    if caps:
        F += [tuple(range(n))[::-1], tuple((len(G) - 1) * n + i for i in range(n))]
    ob = p.mesh(V, F, mat, color, tint=None if C is None else [c for r in C for c in r], **{**RAW, 'vary': .05, **kw})
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    return ob


def clip(poly, a, b, c):
    """Convex polygon in (x, z), kept where a x + b z <= c."""
    o = []
    for i in range(len(poly)):
        p0, p1 = poly[i], poly[(i + 1) % len(poly)]; d0 = a * p0[0] + b * p0[1] - c; d1 = a * p1[0] + b * p1[1] - c
        if d0 <= 0:
            o.append(p0)
        if d0 * d1 < 0:
            t = d0 / (d0 - d1); o.append((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t))
    return o


def tidy(poly, d):
    o = []
    for q in poly:
        if not o or math.dist(q, o[-1]) > d:
            o.append(q)
    while len(o) > 3 and math.dist(o[0], o[-1]) < d:
        o.pop()
    return o


def broken(p, w, h, roll, rough=.10):
    """A broken plate standing on its corner: polygon in (x, z), centred, counter-clockwise."""
    r = p.rnd; j = lambda: r.uniform(-rough, rough)
    q = [(-.5 + j() * .4, -.5), (.5 + j() * .4, -.5), (.5 + j() * .5, .18 + j()), (.36 + j(), .5 + j() * .4), (-.18 + j(), .5 + j() * .3), (-.5 + j() * .5, .30 + j())]
    a = math.radians(roll); c, s = math.cos(a), math.sin(a)
    return [(x * w * c + z * h * s, -x * w * s + z * h * c) for x, z in q]


def plate(p, poly, t, M=None, back=False, deep=DEEP, mid=MID, rim=RIM, frost=None, core=.62, b=None, mat=ICE, clamp=None, sides=True, **kw):
    """A thick slab of sea ice with outline poly (x, z), front face -Y: ink blue core, white broken edges."""
    b = b or min(.055, t * .3); poly = tidy(poly, b * 1.2); n = len(poly)
    cx, cz = sum(q[0] for q in poly) / n, sum(q[1] for q in poly) / n; j = lambda a: p.rnd.uniform(-a, a)
    ld, lm, lr = lin(deep), lin(mid), lin(rim); V, C, F = [], [], []

    def ring(k, y, c, sink=0):
        s = len(V)
        for x, z in poly:
            dx, dz = x - cx, z - cz; L = max(1e-6, math.hypot(dx, dz)); V.append(Vector((cx + dx * k - dx / L * sink, y, cz + dz * k - dz / L * sink))); C.append(c * p.rnd.uniform(.92, 1.06))
        return s

    def join(a, c):
        F.extend((a + i, a + (i + 1) % n, c + (i + 1) % n, c + i) for i in range(n))
    y0, y1 = -t / 2, t / 2
    a1 = ring(1, y1, lm + (ld - lm) * .3) if sides else None
    a0 = ring(1, y0 + b, lr * .95); f0 = ring(1, y0, lr, b * 1.1); f1 = ring(core, y0 + j(.006), lm + (ld - lm) * .55)
    if sides:
        join(a1, a0)
    join(a0, f0); join(f0, f1); V.append(Vector((cx + j(.1), y0, cz + j(.1)))); C.append(ld); F += [(f1 + i, f1 + (i + 1) % n, len(V) - 1) for i in range(n)]
    if back:
        g0 = ring(1, y1 + b, lr, b * .9); g1 = ring(core, y1 + b, lm + (ld - lm) * .5); join(g0, a1); join(g1, g0); F.append(tuple(g1 + i for i in range(n))[::-1])
    if M is not None:
        V = [M @ v for v in V]
    if clamp:
        V = [Vector([max(clamp[i][0], min(clamp[i][1], v[i])) for i in range(3)]) for v in V]
    if frost:
        C = [c + (lr - c) * float(np.clip(frost(v), 0, 1)) for v, c in zip(V, C)]
    ob = p.mesh(V, F, mat, WHITE, tint=C, **{**RAW, 'smooth': 26, 'vary': .10, 'ao': .55, **kw})
    return ob


def lettering(p, s, size, place, mat, color, font='georgiab', res=1, squeeze=1.0, **kw):
    """Flat painted letters. place(x, y) -> point, x along the line and y up, both centred; size = height of the capitals."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.resolution_u = res; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.dimensions = '2D'; cu.fill_mode = 'FRONT'
    try:
        cu.font = bpy.data.fonts.load(f'C:/Windows/Fonts/{font}.ttf', check_existing=True)
    except RuntimeError:
        pass                                     # Blender's own font is fine too
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob, do_unlink=True)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.03); bmesh.ops.dissolve_limit(bm, angle_limit=.16, verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update()
    X = [v.co.copy() for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    ys = [v.y for v in X]; k = size / (max(ys) - min(ys)); my = (max(ys) + min(ys)) / 2
    F = [f if (X[f[1]] - X[f[0]]).cross(X[f[2]] - X[f[0]]).z > 0 else f[::-1] for f in F]
    return p.mesh([place(v.x * k * squeeze, (v.y - my) * k) for v in X], F, mat, color, **{**RAW, 'vary': .1, 'ao': .4, **kw})


def on(M, out=.004):
    return lambda x, y: M @ Vector((x, y, out))


def lantern(p, at, s=1.0, bars=3, bail=True, seg=6, hook=None):
    """Storm lantern; `at` is the ring it hangs from. About .34 m tall at s = 1."""
    at = Vector(at); q = lambda z: at + Vector((0, 0, z * s)); kw = dict(seg=seg, **RAW, ao=.5)
    out = [p.lathe([(.0005, 0), (.085 * s, 0), (.090 * s, .025 * s), (.060 * s, .055 * s)], WOOD, '#6d5a44', at=q(-.34), **kw),
           p.lathe([(.088 * s, 0), (.082 * s, .022 * s), (.040 * s, .070 * s), (.0005, .085 * s)], WOOD, '#6d5a44', at=q(-.125), smooth=50, **kw)]
    g = p.lathe([(.052 * s, 0), (.072 * s, .07 * s), (.050 * s, .165 * s)], GLOW, WHITE, at=q(-.288), seg=seg, smooth=180); out.append(g)
    z0 = min(v.co.z for v in g.data.vertices); at_ = g.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(g.data.vertices):
        k = 1 - abs((v.co.z - z0) / (.165 * s) - .45) * .8; at_.data[i].color = (k, k * .92, k * .8, 1)
    for i in range(bars):
        a = 2 * math.pi * (i + .5) / bars; d = Vector((math.cos(a), math.sin(a), 0)) * .080 * s; out.append(p.tube([q(-.30) + d, q(-.115) + d], .007 * s, WOOD, '#6d5a44', seg=3, caps=False, **RAW))
    if bail:
        out.append(p.tube([q(-.10) + Vector((.075 * s, 0, 0)), q(-.03) + Vector((.055 * s, 0, 0)), q(0), q(-.03) - Vector((.055 * s, 0, 0)), q(-.10) - Vector((.075 * s, 0, 0))], .007 * s, WOOD, IRON, seg=3, caps=False, **RAW))
    if hook is not None:
        h = Vector(hook); out.append(p.tube([h, (h + at) / 2 + Vector((0, 0, .05 * s)), at], .011 * s, WOOD, IRON, seg=4, caps=False, **RAW))
    return out


def sculpt(p, lumps, mat, color, tris, blend=.05, disp=None, cells=70, floor=None, fn=None, **kw):
    """Clay: ellipsoids (x, y, z, rx, ry, rz) or capsules (a, b, ra, rb) melted together, then brought down to tris."""
    lo = np.array([1e9] * 3); hi = -lo
    for l in lumps:
        if len(l) == 6:
            a, b = np.array(l[:3]) - l[3:], np.array(l[:3]) + l[3:]
        else:
            q = np.array([list(l[0]), list(l[1])], float); m = max(l[2], l[3]); a, b = q.min(0) - m, q.max(0) + m
        lo = np.minimum(lo, a); hi = np.maximum(hi, b)
    lo -= blend * 1.5; hi += blend * 1.5
    if floor is not None:
        lo[2] = max(lo[2], floor - .03)
    h = float((hi - lo).max()) / cells; G = [lo[i] + np.arange(int(math.ceil((hi[i] - lo[i]) / h)) + 2) * h for i in range(3)]
    X = np.stack(np.meshgrid(*G, indexing='ij'), -1); D = np.full(X.shape[:3], 1e3)
    for l in lumps:
        if len(l) == 6:
            k = np.linalg.norm((X - np.array(l[:3])) / np.array(l[3:]), axis=-1); d = (k - 1) * min(l[3:])
        else:
            a, b = np.array(list(l[0]), float), np.array(list(l[1]), float); t = np.clip(((X - a) @ (b - a)) / max(1e-9, (b - a) @ (b - a)), 0, 1)
            d = np.linalg.norm(X - a - t[..., None] * (b - a), axis=-1) - (l[2] + (l[3] - l[2]) * t)
        t = np.clip(.5 + .5 * (D - d) / blend, 0, 1); D = D + (d - D) * t - blend * t * (1 - t)
    if disp:
        for i, j, k in np.argwhere(np.abs(D) < 4 * h + .03):
            D[i, j, k] -= disp(X[i, j, k])
    if floor is not None:
        D = np.maximum(D, floor - X[..., 2])
    P, Q, N = _nets(_blur(-D / h, .5), lo, h)
    ob = _from('clay', P, Q); t = KDTree(len(P))
    for i, q in enumerate(P):
        t.insert(q, i)
    t.balance(); p._hi = getattr(p, '_hi', {}); p._hi[ob.name] = (t, N)
    p._add(ob, mat, WHITE if fn else color, **{'smooth': 180, **RAW, 'vary': .05, **kw}); p.decimate(ob, tris)
    if fn:                                           # painted now, while the part still stands at its own origin
        c = lin(color); at = ob.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.array([[*fn(v.co, v.normal, c), 1] for v in ob.data.vertices], np.float32).ravel())
    return ob


def check_box(p, boxes, slack, what):
    """How far the prop stands outside its colliders. boxes: (x0, x1, y0, y1, z0, z1) in Blender axes."""
    V = _tris(p.parts)[0]; V = V[V[:, 2] > .03]; best = np.full(len(V), 9.0)
    for b in boxes:
        d = np.zeros(len(V))
        for i in range(3):
            d = np.maximum(d, np.maximum(b[2 * i] - V[:, i], V[:, i] - b[2 * i + 1]))
        best = np.minimum(best, d)
    k = int(best.argmax()); print(f'BOX {what}: worst {best[k]:.3f} m outside at {np.round(V[k], 2)}; {int((best > slack).sum())} of {len(V)} corners over {slack}; top {V[:, 2].max():.3f}')


def snow_strip(p, path, half, depth, side=None, seed=0., rows=4, lumpy=.45, droop=.35):
    """A long soft bank of snow lying along a rail. path: points on its middle; half: half width; side: unit vector across."""
    G = []
    for i, q in enumerate(path):
        q = Vector(q); t = (Vector(path[min(i + 1, len(path) - 1)]) - Vector(path[max(i - 1, 0)])).normalized(); s = Vector(side) if side is not None else Z.cross(t).normalized()
        k = max(.12, 1 + lumpy * (nz(q, .9, seed) + .6 * nz(q, 2.7, seed + 3))); e = min(1, i / 1.5, (len(path) - 1 - i) / 1.5); w = half * (1 + .12 * nz(q, 3.1, seed + 8)) * (.55 + .45 * e); r = []
        for a in np.linspace(-1, 1, rows + 1):
            up = math.sqrt(max(0, 1 - abs(a) ** 2.6)); r.append(q + s * (a * w) + Z * (depth * k * up * (.25 + .75 * e) - (droop * depth * (abs(a) > .99))))
        G.append(r)
    ob = sheet(p, G, SNOW, out=(0, 0, 1), color=SNOW_TOP); return as_snow(p, ob)


def as_snow(p, ob, **kw):
    ob['smooth'] = 180; ob['paint'] = json.dumps(dict(wear=0, dirt=0, vary=0, snow=1, **kw)); ob['col'] = [float(v) for v in srgb(SNOW_TOP)]
    ob['is_snow'] = 1; ob['want'] = p.tri_count([ob]); ob['depth'] = .1; p.snow.append(ob); return ob


# ================================================================ the ship
# Ship coordinates: a = athwart (arena side +), h = up, z = the game's z (bow +). heel() leans her 12 degrees and hands over Blender axes.
TH = math.atan(.2126); CT, ST = math.cos(TH), math.sin(TH)
MIDL, HB, STR = -.11, 4.6 * math.cos(math.atan(.2126)) + .11, 13.0


def heel(a, h, z):
    return Vector((a * CT - h * ST, -z, a * ST + h * CT))


def heelM(a, h, z):
    """Local frame at a point of the ship: X = her side (+a), Y = towards the stern, Z = her up."""
    M = Matrix.Rotation(-TH, 4, 'Y'); M.translation = heel(a, h, z); return M


stem = lambda h: 21.0 + .20 * h + .025 * h * abs(h)
stern = lambda h: -20.2 - .16 * h


def rail(z):
    e = max(0, abs(z) - STR); return 5.66 + (.95 * (e / 10) ** 1.7 if z > 0 else .85 * (e / 8) ** 1.7)


def half(z, h):
    """Half breadth. Wall-sided for 26 m, then in fast near the ice (the ice collar closes round her at z 15.5) and late near the rail."""
    if z > STR:
        t = min(1, (z - STR) / (stem(h) - STR)); return max(.10, HB * (1 - t ** (1.28 + .2 * h)))
    if z < -STR:
        t = min(1, (-z - STR) / (-stern(h) - STR)); b = .25 + 3.25 * float(sm(0, 5, h)); return HB - (HB - b) * t ** (1.28 + .10 * h)
    return HB


def keelh(z):
    """Height in ship coordinates where her side meets 0.6 m under the ice."""
    h = -1.4
    for _ in range(12):
        h = (-.6 - (MIDL + half(z, h)) * ST) / CT
    return h


NS = 14                                              # strakes
def skin(s, v, out=0.0):
    """Point on the arena side. s: 0..1 along the stern, 1..2 the straight part, 2..3 the bow; v: 0 (under the ice) .. 1 (rail)."""
    def raw(s, v):
        h = 1.0
        for _ in range(7):                           # rail and ends lean, so settle z and h together
            z = -STR - (1 - s) * (-stern(h) - STR) if s < 1 else -STR + (s - 1) * 2 * STR if s < 2 else STR + (s - 2) * (stem(h) - STR)
            lo = keelh(z); h = lo + (rail(z) - lo) * v
        return heel(MIDL + half(z, h), h, z)
    q = raw(s, v)
    if out:
        e = .004; ds = raw(min(3, s + e), v) - raw(max(0, s - e), v); dv = raw(s, min(1, v + .01)) - raw(s, max(0, v - .01))
        n = dv.cross(ds).normalized() if ds.length > 1e-6 else Vector((1, 0, 0)); n = n if n.x > -.2 else -n; q = q + n * out
    return q


def s_of(z):
    return 1 + (z + STR) / (2 * STR) if abs(z) <= STR else (2 + (z - STR) / (stem(4.5) - STR) if z > 0 else 1 - (-z - STR) / (-stern(4.5) - STR))


def v_of(z, h):
    lo = keelh(z); return (h - lo) / (rail(z) - lo)


def on_hull(z, h, out=0.0):
    return skin(s_of(z), v_of(z, h), out)


def hull_frame(z, h, out=0.0):
    """X = towards the stern?, no: X runs so that X x Y looks out of the ship. Seen from the arena, X points to the viewer's right."""
    U = on_hull(z - .1, h) - on_hull(z + .1, h); W = on_hull(z, h + .1) - on_hull(z, h - .1)
    if U.cross(W).x < 0:
        U = -U
    return frame(on_hull(z, h, out), U, W)


def walrus(p):
    """Figurehead, 2.3 m tall, facing -Y, standing on the origin. Admiral of nothing: patch on one eye, telescope to the patch."""
    out = []; BODY, COAT, GOLD, IVORY = '#c39673', '#35568c', '#e8b558', '#fff6de'

    out.append(sculpt(p, [(0, .02, .72, .50, .46, .62), (0, .02, 1.05, .52, .40, .36), (0, .12, .20, .36, .36, .34), ((0, .2, .1), (0, .45, -.45), .30, .14)], WOOD, COAT, 230, blend=.14, cells=44, ao=.8, bottom='#1d2f52'))
    out.append(p.blob(.5, WOOD, CREAM, at=(0, -.10, .74), scale=(.62, .80, 1.02), sub=2, amp=0, smooth=80, **RAW))          # waistcoat, well filled
    for s in (1, -1):
        out.append(p.tube([(s * .16, -.36, 1.22), (s * .30, -.41, .92), (s * .29, -.42, .62), (s * .18, -.36, .32)], [.03, .038, .038, .03], WOOD, GOLD, seg=4, caps=False, **RAW))
    out.append(p.tube([(.36 * math.cos(t), .12 + .36 * math.sin(t), .17 + .03 * math.sin(t * 5)) for t in np.linspace(math.pi * .9, math.pi * 2.1, 9)], .045, WOOD, GOLD, seg=4, **RAW))

    def face(q, n, c):
        x, y, z = q
        if y < -.46 and z < 1.66:
            return lin('#e2bd96')
        return c * (.82 if z > 1.8 else 1)
    out.append(sculpt(p, [(0, -.10, 1.52, .40, .38, .40), (.17, -.46, 1.44, .19, .17, .16), (-.17, -.46, 1.44, .19, .17, .16), (0, -.42, 1.62, .13, .15, .11), (0, -.36, 1.30, .17, .16, .12), (.17, -.38, 1.76, .16, .10, .055), (-.17, -.38, 1.74, .17, .11, .06)], WOOD, BODY, 310, blend=.06, cells=48, fn=face, ao=.8))
    out.append(p.blob(.075, WOOD, '#4a322c', at=(0, -.60, 1.60), scale=(1.25, .7, .75), sub=1, amp=0, **RAW))
    for s in (1, -1):
        out.append(p.tube([(s * .14, -.52, 1.36), (s * .16, -.58, 1.08), (s * .15, -.52, .80)], [.060, .050, .008], WOOD, IVORY, seg=6, caps=False, smooth=80, **RAW))
        for i in range(3):
            out.append(p.tube([(s * .20, -.61, 1.47 - i * .05), (s * .44, -.66, 1.44 - i * .11)], [.014, .003], WOOD, IVORY, seg=3, caps=False, **RAW))
        out.append(p.blob(.17, WOOD, GOLD, at=(s * .50, .02, 1.20), scale=(1.0, 1.05, .48), sub=1, amp=0, **RAW))
        for i in range(5):
            a = math.radians(-70 + i * 35); out.append(p.tube([(s * (.52 + .13 * math.cos(a)), .02 + .16 * math.sin(a), 1.18), (s * (.55 + .15 * math.cos(a)), .02 + .18 * math.sin(a), 1.02)], [.030, .020], WOOD, GOLD, seg=3, caps=False, **RAW))
    # his good eye, wide open and unused; the other one has a patch, and the telescope
    out += [p.blob(.070, WOOD, '#fffdf4', at=(-.17, -.450, 1.665), scale=(1, .6, 1), sub=1, amp=0, **RAW), p.blob(.034, WOOD, '#14161c', at=(-.165, -.488, 1.668), scale=(1, .6, 1), sub=1, amp=0, **RAW)]
    out.append(p.cyl(.12, .04, WOOD, '#1d2028', at=(.18, -.475, 1.665), rot=(90, 0, 8), seg=8, **RAW))
    out.append(p.tube([(.40, -.10, 1.50), (.29, -.40, 1.60), (.02, -.50, 1.76), (-.24, -.34, 1.88), (-.38, -.05, 1.80)], .016, WOOD, '#1d2028', seg=3, caps=False, **RAW))
    T = Matrix.Translation((.19, -.49, 1.665)) @ Euler((math.radians(94), 0, math.radians(9))).to_matrix().to_4x4()
    out.append(mput(p.lathe([(.085, 0), (.085, .05), (.062, .06), (.062, .36), (.084, .37), (.080, .74), (.100, .75), (.096, 1.12), (.120, 1.13), (.120, 1.22), (.0005, 1.17)], WOOD, GOLD, seg=8, smooth=30, **RAW, vary=.03,), T))
    out.append(sculpt(p, [((.46, 0, 1.10), (.62, -.40, 1.18), .13, .12), ((.62, -.40, 1.18), (.30, -.86, 1.52), .12, .11), (.27, -.92, 1.58, .14, .12, .11)], WOOD, COAT, 130, blend=.04, cells=40, fn=lambda q, n, c: lin(BODY) if q[1] < -.76 else c))
    out.append(sculpt(p, [((-.46, 0, 1.10), (-.58, -.28, .80), .13, .12), ((-.58, -.28, .80), (-.16, -.52, .84), .12, .10)], WOOD, COAT, 110, blend=.04, cells=36, fn=lambda q, n, c: lin(BODY) if q[0] > -.30 and q[1] < -.4 else c))
    for i in range(3):
        out.append(p.blob(.035, WOOD, GOLD, at=(.11, -.46 - .01 * (i == 1), .62 + i * .20), sub=1, amp=0, **RAW))
    # bicorne: a folded crescent, gold along the edge, one cockade
    arc = [(math.cos(t), math.sin(t)) for t in np.linspace(math.pi * 1.02, -.02 * math.pi, 11)]
    G = [[(x * .70, y0 + (.05 if abs(x) > .9 else 0) * 0, 1.80 + .10 * abs(x) ** 2 + (z * .50 * (1 - .18 * abs(x)) if k else -.02)) for x, z in arc] for y0, k in ((-.36, 0), (-.20, 1), (.02, 1), (.20, 0))]
    out.append(sheet(p, G, WOOD, color='#2b4272', out=lambda m: Vector((m.x * .3, m.y + .08, .35)), smooth=50, ao=.6))
    out.append(p.tube([Vector(q) + Vector((0, -.015, .01)) for q in G[1]], .034, WOOD, GOLD, seg=4, **RAW))
    out.append(p.blob(.10, WOOD, '#d8452e', at=(.20, -.30, 2.02), scale=(1, .4, 1), sub=1, amp=0, **RAW)); out.append(p.blob(.045, WOOD, '#fff6de', at=(.20, -.345, 2.02), scale=(1, .5, 1), sub=1, amp=0, **RAW))
    out.append(snow_strip(p, [(x * .62, -.09, 1.80 + .10 * x * x + z * .50 * (1 - .18 * abs(x)) - .01) for x, z in arc[2:-2]], .12, .08, side=(0, 1, 0), rows=3))
    return out


def sf_ship_hull():
    p = Prop('sf_ship_hull', kind='hero', seed=1912); r = p.rnd
    TAR, BROWN, HONEY = lin('#38343a'), lin('#8d623f'), lin('#b98655'); FROST = lin('#c9def2')
    # ---- planking: every strake is a fat plank with a dark seam under it
    AFT, BOWS = [0, .13, .28, .46, .66, .85], [2.09, 2.20, 2.32, 2.45, 2.58, 2.71, 2.84, 2.93, 3.0]           # everything on her bends at these
    S = AFT + list(np.linspace(1, 2, 15)) + BOWS
    rows, cols = [], []; tones = [r.uniform(.80, 1.18) for _ in range(NS + 1)]
    for k in range(NS):
        for f, o, dark in ((0, -.03, .16), (.10, 0, .92), (.90, 0, 1.06)):
            v = (k + f) / NS; row, col = [], []
            for s in S:
                q = skin(s, v, o); y = q.z; w = nz((q.y * .16, k * 3.1, 0), 1, 5); g = nz((q.y * .7, y * 1.6, 2), 1, 9)
                c = TAR + (BROWN - TAR) * float(sm(.7, 2.9, y + .5 * g)); c = c + (HONEY - c) * float(sm(3.2, 6.2, y + .6 * w)) * .75
                c = c * tones[k] * (1 + .28 * w) * dark
                if k == NS - 3:                       # one strake was cream once
                    c = lin(CREAM) * (.86 + .2 * w) * dark + (c - lin(CREAM) * dark) * float(np.clip(.25 + 1.1 * g, 0, .8)) * .8
                if k >= NS - 2:
                    c = lin('#7d3f2c') * (1 + .25 * w) * dark + (c - lin('#7d3f2c') * dark) * float(np.clip(.15 + .9 * g, 0, .7))
                ice = float(sm(1.0, .0, y + .55 * nz((q.y * .8, 0, 0), 1, 3))) * .85 if dark > .5 else 0
                ice = max(ice, float(np.clip((nz((q.y * .45, y * 1.2, 7), 1, 1) - .30) * 1.6, 0, .30)) * (dark > .5))
                row.append(q); col.append((c + (FROST - c) * ice).clip(0, 1))
            rows.append(row); cols.append(col)
    rows.append([skin(s, 1.0) for s in S]); cols.append([c * .9 for c in cols[-1]])
    sheet(p, rows, PLANK, cols, out=(1, 0, 0), smooth=38, vary=.0, ao=.5)
    # ---- the side nobody sees, the transom and the deck
    zs = [stern(4)] + list(np.linspace(-18, 21.5, 11)) + [stem(4)]
    G = []
    for f in (0, .45, 1):
        row = []
        for z in zs:
            lo = (-.6 + 4 * ST) / CT * 1.0; h = lo + (rail(z) - lo) * f; zz = max(stern(h), min(stem(h), z)) if 0 < zs.index(z) < len(zs) - 1 else (stern(h) if z < 0 else stem(h)); row.append(heel(MIDL - half(zz, h), h, zz))
        G.append(row)
    sheet(p, G, PLANK, color='#4b3a30', out=(-1, 0, 0), ao=0)
    vs = [0, .2, .4, .55, .7, .85, 1]; L = [skin(0, v) for v in vs]
    def across(q, t):                                # mirror a point of the transom to the far side, in ship coordinates
        a, h = q.x * CT + q.z * ST, -q.x * ST + q.z * CT; a2 = MIDL - (a - MIDL); return heel(a + (a2 - a) * t, h, -q.y)
    TG = [[across(q, t) for t in np.linspace(0, 1, 6)] for q in L]
    sheet(p, TG, PLANK, [[(TAR + (BROWN - TAR) * float(sm(.8, 3, q.z))) * (.9 if (i + j) % 2 else 1.1) for j, q in enumerate(row)] for i, row in enumerate(TG)], out=(0, 1, 0), ao=.6)
    dz = np.linspace(-20.5, 21.5, 16); D = []
    for u in np.linspace(-1, 1, 6):
        D.append([heel(MIDL + u * (half(z, 4.9) - .10), 4.72 + (rail(z) - 5.66) + .30 * nz((u * 2, z * .5, 0), 1, 4) + .38 * abs(u) ** 3 + .14, z) for z in dz])
    as_snow(p, sheet(p, D, SNOW, out=(0, 0, 1)))

    # ---- wales, straps, rail
    def strip(v0, v1, out, color, ss, mat=WOOD, wear=True, lip=.35):
        """A timber lying along the side between two heights (as v), standing out by `out`."""
        G = [[skin(s, v0) for s in ss], [skin(s, v0 + (v1 - v0) * .10, out) for s in ss], [skin(s, v1 - (v1 - v0) * .10, out) for s in ss], [skin(s, v1) for s in ss]]
        C = [[lin(color) * k * (1 + .22 * nz((s * 30, i, 0), 1, 6)) for s in ss] for i, k in enumerate((.35, .92, 1.15, .8))]
        return sheet(p, G, mat, C, out=(1, 0, 0), smooth=50, ao=.5)
    LONG = AFT + list(np.linspace(1, 2, 4)) + BOWS
    strip(.385, .445, .072, '#5b4436', LONG); strip(.555, .600, .066, '#6d5140', LONG); strip(.795, .822, .060, OCHRE, LONG)
    for v in (.17, .25, .33):                        # iron ice-belts round the bow
        strip(v, v + .035, .035, '#67707e', BOWS[3:])
    p.nails([skin(s, v + .0175, .034) for v in (.17, .25, .33) for s in np.linspace(2.56, 2.88, 3)], r=.05, normal=(.8, -.5, 0), mat=WOOD, color='#8b95a4')
    # stem post, with an iron shoe
    hs = np.linspace(-.8, 7.0, 9)
    solid(p, [[heel(MIDL + a, h, stem(h) + d) for a, d in ((-.20, -.35), (.20, -.35), (.15, .16), (-.15, .16))] for h in hs], WOOD, [[lin('#606875' if h < 2.6 else '#7c5638')] * 4 for h in hs], smooth=30)
    # sternpost and rudder head
    solid(p, [[heel(MIDL + a, h, stern(h) + d) for a, d in ((-.12, .1), (-.12, -.55 - .1 * (h < 2)), (.12, -.55 - .1 * (h < 2)), (.12, .1))] for h in (-.4, 1, 2.4, 3.0)], WOOD, color='#5d4538', smooth=30)
    # cap rail on both sides, ochre, scrubbed pale by mittens
    for side in (1, -1):
        ss = LONG if side > 0 else [0, .5, 1, 1.5, 2, 2.4, 2.75, 3.0]; G = [[] for _ in range(5)]; C = [[] for _ in range(5)]
        for s in ss:
            q = skin(s, 1.0); a, h, z = q.x * CT + q.z * ST, -q.x * ST + q.z * CT, -q.y; b = a - MIDL
            for i, (d, u) in enumerate(((.02, -.03), (.13, -.01), (.13, .11), (-.24, .11), (-.24, -.03))):
                G[i].append(heel(MIDL + side * max(.02, b + d), h + u, z)); C[i].append(lin(OCHRE) * (.55, .9, 1.15, 1.05, .6)[i] * (1 + .25 * nz((z * .6, i, side), 1, 2)))
        sheet(p, G, WOOD, C, out=(lambda m, side=side: Vector((side * .5 * (1 if (m.x * CT + m.z * ST - MIDL) else 1), 0, .8))), smooth=30, ao=.4)
    # snow on the rail, on the wales and in the lee of the stripe
    ss = AFT + list(np.linspace(1, 2, 32)) + BOWS[:-1]
    pts = []
    for s in ss:
        q = skin(s, 1.0); a, h, z = q.x * CT + q.z * ST, -q.x * ST + q.z * CT, -q.y; pts.append(heel(max(MIDL, a - .06), h + .10, z))
    snow_strip(p, pts, .235, .20, rows=4, lumpy=.55, droop=.5)
    for v1, sd, n in ((.436, 3.3, 27), (.592, 8.1, 27), (.817, 12.7, 23)):
        ss = AFT + list(np.linspace(1, 2, n)) + BOWS[:-1]; G = [[], [], [], []]
        for i, s in enumerate(ss):
            q = skin(s, v1); e = min(1, i / 2, (len(ss) - 1 - i) / 2); t = float(np.clip(.42 + .55 * nz((q.y * .38, sd, 0), 1, sd) + .25 * nz((q.y * 1.3, sd, 0), 1, 2), .28, 1)) * e; h = .030 * t
            G[0].append(skin(s, v1 - .012 * t - .006, .050 + .010 * t)); G[1].append(skin(s, v1 + .30 * h, .052 + .026 * t)); G[2].append(skin(s, v1 + .004 + h * .85, .030 + .035 * t)); G[3].append(skin(s, v1 + .010 + h * 1.25, -.010))
        as_snow(p, sheet(p, G, SNOW, out=(1, 0, .6)))
    # icicles under the wales, in clusters, tight to the planks
    V, F, C = [], [], []
    for v, n in ((.385, 62), (.555, 48), (.795, 26)):
        for _ in range(n):
            c0 = r.choice([.45, .7, 1.08, 1.21, 1.33, 1.47, 1.6, 1.74, 1.87, 1.95, 2.15, 2.35]); s = min(2.7, max(.1, c0 + r.gauss(0, .024))); q = skin(s, v, .040); L = r.uniform(.10, .48) * (1.2 - min(1, abs(s - c0) * 18)); w = .020 + .05 * L
            t = (skin(s + .003, v) - skin(s - .003, v)).normalized() * w; o = Vector((.030, 0, 0)); k = len(V)
            V += [q - t + Z * .02, q + t + Z * .02, q + o + Z * .02, q + Z * -max(.06, L) - Vector((0, 0, 0))]; F += [(k, k + 2, k + 3), (k + 2, k + 1, k + 3)]; C += [lin('#dff2fc'), lin('#dff2fc'), lin('#ffffff'), lin('#a9dcf0')]
    F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).x > 0 else f[::-1] for f in F]
    p.mesh(V, F, SNOW, WHITE, tint=C, smooth=80, **RAW, vary=0, ao=0)
    # scratches: she has been arguing with the ice since May
    V, F, C = [], [], []
    for _ in range(15):
        s0 = r.uniform(.5, 2.75); v0 = r.uniform(.14, .34) if r.random() < .8 else r.uniform(.46, .52); L0 = r.uniform(.02, .06); dv = r.uniform(-.016, .016)
        for i in range(r.randrange(2, 5)):
            s, v, L, w = s0 + r.uniform(-.006, .012), v0 + i * r.uniform(.006, .011), L0 * r.uniform(.5, 1), r.uniform(.0006, .0016); k = len(V)
            V += [skin(s, v, .009), skin(s + L * .4, v + dv * .5 - w, .009), skin(s + L, v + dv, .009), skin(s + L * .5, v + dv * .5 + w, .009)]; F.append((k, k + 1, k + 2, k + 3)); C += [lin(mix('#8f7159', '#b9c6d6', r.random()))] * 4
    F = [f if (V[f[2]] - V[f[0]]).cross(V[f[3]] - V[f[1]]).x > 0 else f[::-1] for f in F]
    p.mesh(V, F, WOOD, WHITE, tint=C, **RAW, vary=0, ao=0)

    # ---- ports: somebody is home
    for i, z in enumerate([-11.6, -9.4, -7.2, -5.0, -.6, 1.6, 3.8, 6.0, 8.2, 10.4, 12.2, 14.6, 16.6]):
        M = hull_frame(z, 3.55 + (rail(z) - 5.66) * .5); k = [1, .9, 1, .75, 1, .35, 1, .95, .8, 1, .55, 1, .9][i]
        mput(p.lathe([(.285, -.01), (.272, .052), (.178, .050)], WOOD, '#c79a50', seg=10, smooth=40, wear=.2, dirt=0, vary=.12, ao=.5), M)
        V = [M @ Vector((0, 0, .022))] + [M @ Vector((.185 * math.cos(t * math.pi / 5), .185 * math.sin(t * math.pi / 5), .036)) for t in range(10)]
        p.mesh(V, [(0, 1 + t, 1 + (t + 1) % 10) for t in range(10)], GLOW, WHITE, tint=[np.array([1, .95, .85]) * k] + [np.array([.62, .5, .36]) * k * (1.1 if t < 6 else .8) for t in range(10)], smooth=180)
        A = np.linspace(.25, math.pi - .25, 5); G = [[M @ Vector((q_ * math.cos(t), q_ * math.sin(t) + e, o)) for t in A] for q_, o, e in ((.255, .058, -.01), (.285, .072, .045), (.300, .0, .075))]
        as_snow(p, sheet(p, G, SNOW, out=(1, 0, .4)))
    # her name on the bow, gold over a shadow; and stern first, for those who prefer to be warned late
    nm = lambda dx, dy, o: (lambda x, y: on_hull(17.35 - x + dx, 5.02 + (rail(17.35 - x) - 5.66) * .8 + y + dy, o))
    lettering(p, 'GOOD IDEA', .50, nm(0, 0, .030), WOOD, '#ffd873', font='ROCKB', squeeze=1.06)
    # stern: the great cabin
    A0, B0 = across(skin(0, .86), .5), across(skin(0, .62), .5); up = (A0 - B0).normalized(); MT = frame(A0, (heel(-1, 0, 0) - heel(0, 0, 0)), up); MT = MT if (MT.to_3x3() @ Z).y > 0 else frame(A0, heel(1, 0, 0) - heel(0, 0, 0), up)

    def cabin_window(M, w, h, k=1.0):
        q = [M @ Vector((x * w / 2, y * h / 2, .02)) for x, y in ((-1, -1), (0, -1), (1, -1), (-1, .1), (0, .1), (1, .1), (-1, 1), (0, 1.12), (1, 1))]
        p.mesh(q, [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7)], GLOW, WHITE, tint=[np.array([1, .93, .8]) * k * f for f in (.7, .85, .7, .85, 1, .85, .5, .6, .5)], smooth=180)
        for x, y, sx, sy in ((-w / 2, 0, .09, h + .12), (w / 2, 0, .09, h + .12), (0, h / 2 + .03, w + .22, .11), (0, -h / 2 - .02, w + .26, .13), (0, 0, .04, h), (0, .03 * h, w, .04)):
            V = [M @ Vector((x + a * sx / 2, y + b * sy / 2, 0)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [M @ Vector((x + a * (sx / 2 - .012), y + b * (sy / 2 - .012), .065)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            p.mesh(V, [(4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], WOOD, OCHRE, **{**RAW, 'vary': .1, 'ao': .4})
        G = [[M @ Vector((x, y + (.05 * nz((x * 4, y, 0), 1, 3) if o else 0), o)) for x in np.linspace(-w / 2 - .12, w / 2 + .12, 5)] for y, o in ((-h / 2 + .01, .085), (-h / 2 + .13, .08), (-h / 2 + .20, .0))]
        as_snow(p, sheet(p, G, SNOW, out=M.to_3x3() @ Vector((0, .5, 1))))
    for x in (-2.0, -.68, .68, 2.0):
        cabin_window(MT @ Matrix.Translation((x, -.62, .01)), .80, .95)
    lettering(p, 'GOOD IDEA', .42, on(MT @ Matrix.Translation((0, .28, 0)), .03), WOOD, '#ffd873', font='ROCKB')
    for z in (-15.3, -16.7, -18.1):                   # quarter windows, the ones the arena sees
        cabin_window(hull_frame(z, 4.45 + (rail(z) - 5.66) * .5, .0), .78, .95, .95)

    # ---- on the side: rope ladder
    for d in (-.23, .23):
        p.tube([on_hull(-3.0 + d, h, .035) for h in (5.6, 3.3, 1.4, -.35)], .026, WOOD, ROPE, seg=4, caps=False, **RAW)
    for i in range(15):
        h = 5.25 - i * .385; M = hull_frame(-3.0 + r.uniform(-.015, .015), h, .042); mput(p.box((.60, .070, .050), WOOD, '#c79b66', rot=(0, 0, r.uniform(-4, 4)), bevel=0, vary=.2, **RAW), M)
    # chain plates and a chain: hawse hole, anchor at the bow
    M = hull_frame(19.2, 4.35, 0); mput(p.lathe([(.27, -.02), (.25, .09), (.16, .10), (.13, .02), (.0005, .015)], WOOD, '#67707e', seg=9, smooth=40, **RAW), M)
    A = hull_frame(18.6, 2.55, .10) @ Matrix.Rotation(math.radians(8), 4, 'Z')
    for pts, rr in (([(0, .95, 0), (0, -.75, 0)], [.065, .085]), ([(-.62, -.28, .02), (-.42, -.62, .02), (0, -.80, .02), (.42, -.62, .02), (.62, -.28, .02)], [.02, .075, .10, .075, .02])):
        p.tube([A @ Vector(q) for q in pts], rr, WOOD, '#7a8494', seg=5, caps=False, smooth=60, **RAW)
    mput(p.box((.95, .12, .12), WOOD, '#8d6844', at=(0, .72, .02), bevel=.02, **RAW), A); mput(p.lathe([(.12, -.03), (.15, 0), (.12, .03), (.09, 0), (.12, -.03)], WOOD, '#7a8494', at=(0, 1.05, 0), seg=8, **RAW), A)
    p.tube([A @ Vector((0, 1.12, .02)), on_hull(18.9, 4.0, .10), on_hull(19.2, 4.33, .10)], .045, WOOD, '#7a8494', seg=4, caps=False, **RAW)

    # ---- above the rail: lanterns, davits with nothing in them, houses, galley pipe, cowls
    for z in (-17.2, -12.2, -8.6, -5.2, -.9, 5.2, 9.2, 13.6, 20.6):
        q = skin(s_of(z), 1.0); a, h = q.x * CT + q.z * ST, -q.x * ST + q.z * CT
        lantern(p, heel(a + .27, h - .10, z), 1.45, bars=0, bail=False, seg=5, hook=heel(a + .10, h + .06, z))
    for z in (1.4, 4.2):
        q = [heel(4.36, 4.9, z), heel(4.40, 6.9, z), heel(4.66, 7.75, z), heel(5.25, 8.12, z), heel(5.80, 7.92, z)]; p.tube(q, [.085, .080, .070, .060, .045], WOOD, '#e6e0cf', seg=6, smooth=60, **RAW)
        snow_strip(p, [v + Z * .05 for v in (q[2].lerp(q[1], .12), q[2], q[2].lerp(q[3], .5), q[3], q[3].lerp(q[4], .5), q[4])], .075, .08, side=(0, 1, 0), rows=2)
        t = q[-1]; b = t - Z * (1.55 if z > 2 else 1.15)
        for d in (-.05, .05):
            p.tube([t + Vector((0, d, 0)), b + Vector((0, d * .6, 0))], .014, WOOD, ROPE, seg=3, caps=False, **RAW)
        p.box((.10, .15, .22), WOOD, '#8d6844', at=b - Z * .08, bevel=.02, **RAW); p.tube([b - Z * .18, b - Z * .33, b + Vector((0, .09, -.40)), b + Vector((0, .14, -.30))], .018, WOOD, IRON, seg=4, caps=False, **RAW)
    p.tube([heel(5.80, 7.90, 1.4), heel(5.7, 7.35, 2.2), heel(5.72, 7.30, 3.2), heel(5.80, 7.90, 4.2)], .016, WOOD, ROPE, seg=3, caps=False, **RAW)

    def house(a0, a1, z0, z1, h1, color, lights):
        c = heelM((a0 + a1) / 2, (4.6 + h1) / 2, (z0 + z1) / 2); w, l, hh = a1 - a0, z1 - z0, h1 - 4.6
        b = mput(p.box((w, l, hh), PLANK, color, bevel=.05, vary=.1, **RAW), c); rf = mput(p.box((w + .36, l + .36, .13), WOOD, OCHRE, at=(0, 0, hh / 2 + .05), bevel=.03, vary=.1, **RAW), c)
        for y in lights:
            M = c @ Matrix.Translation((w / 2, y, hh / 2 - .42)) @ frame((0, 0, 0), (0, 1, 0), (0, 0, 1)); q = [M @ Vector((x * .30, yy * .22, .02)) for x, yy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; p.mesh(q, [(0, 1, 2, 3)], GLOW, WHITE, tint=[np.array([.95, .85, .7])] * 4)
            for x, yy, sx, sy in ((0, .25, .74, .07), (0, -.25, .74, .08), (0, 0, .05, .44)):
                mput(p.box((sx, sy, .06), WOOD, '#e9dcba', at=(x, yy, .02), bevel=0, **RAW), M)
        return rf, c, hh
    r1, c1, h1_ = house(-1.6, 2.5, -10.2, -4.2, 7.25, '#e2d5b4', (-2.2, -.75, .75, 2.2)); r2, c2, h2_ = house(-.6, 2.6, 6.6, 10.6, 7.05, '#c0603d', (-1.1, .2, 1.4))
    # skylight on the after house
    K = c1 @ Matrix.Translation((.3, 0, h1_ / 2 + .1)); pr = [(-.75, 0), (.75, 0), (.62, .42), (0, .80), (-.62, .42)]
    solid(p, [[K @ Vector((x, y, z)) for x, z in pr] for y in (-1.3, 1.3)], WOOD, color=OCHRE, smooth=20)
    for y in (-.85, 0, .85):
        for sx in (1, -1):
            q = [K @ Vector((sx * x, y + d, z + .035)) for x, d, z in ((.60, -.34, .44), (.60, .34, .44), (.10, .34, .745), (.10, -.34, .745))]; q = q if sx > 0 else q[::-1]; p.mesh(q, [(0, 1, 2, 3)], GLOW, WHITE, tint=[np.array([1, .9, .75]) * f for f in (.8, .8, 1, 1)])
    p.snow_cap([r1], depth=.24, overhang=.35, tris=230); p.snow_cap([r2], depth=.24, overhang=.35, tris=170)
    snow_strip(p, [K @ Vector((0, y, .77)) for y in np.linspace(-1.35, 1.35, 7)], .16, .13, side=(1, 0, 0), rows=2)
    # galley pipe with a tin hat, and it is still warm: no snow round its foot
    P = c2 @ Matrix.Translation((.5, .6, h2_ / 2)); mput([p.lathe([(.24, 0), (.24, .10), (.155, .14), (.15, 1.45), (.18, 1.46), (.18, 1.56), (.10, 1.56)], WOOD, '#5a5550', seg=9, smooth=40, top='#33302f', **RAW), p.lathe([(.0005, 1.70), (.30, 1.68), (.30, 1.72), (.0005, 1.90)], WOOD, '#5a5550', seg=9, smooth=30, **RAW)], P)
    snow_strip(p, [P @ Vector((x, 0, 1.80)) for x in (-.24, -.1, .06, .22)], .18, .10, side=(0, 1, 0), rows=2)
    for a, z, t in ((1.9, -2.2, 0), (1.9, 13.0, 25)):    # cowl vents listening to the arena
        M = heelM(a, 4.7 + (rail(z) - 5.66), z) @ Matrix.Rotation(math.radians(t), 4, 'Z'); A_ = np.linspace(0, 1.45, 5); q = [(0, 0, 0), (0, 0, 2.0)] + [(.42 * (1 - math.cos(t_)), 0, 2.0 + .42 * math.sin(t_)) for t_ in A_[1:]]
        p.tube([M @ Vector(v) for v in q], [.20, .20, .24, .31, .37, .40], WOOD, OCHRE, seg=8, caps=False, smooth=70, **RAW)
        e, n = M @ Vector(q[-1]), (M.to_3x3() @ Vector((1, 0, -.15))).normalized(); Q = frame(e - n * .05, n.orthogonal(), n.cross(n.orthogonal())); mput(p.cyl(.385, .02, WOOD, '#a33322', seg=9, bevel=0, **RAW), Q)
        snow_strip(p, [M @ Vector(v) for v in ((.02, 0, 2.52), (.16, 0, 2.66), (.32, 0, 2.77), (.46, 0, 2.80))], .20, .10, side=(0, 1, 0), rows=3)
    # ---- bowsprit and the admiral
    b0, b1 = heel(MIDL, 7.05, 20.0), heel(MIDL, 8.65, 28.0); B = [b0.lerp(b1, t) for t in np.linspace(0, 1, 6)]; p.tube(B, [.24, .24, .22, .19, .16, .13], WOOD, '#c08a50', seg=8, smooth=60, vary=.15, **RAW)
    for t in (.42, .68, .97):
        q = b0.lerp(b1, t); M = frame(q, (1, 0, 0), Z); rr = .25 - .10 * t; mput(p.lathe([(rr, -.07), (rr + .03, -.06), (rr + .03, .06), (rr, .07)], WOOD, IRON, seg=8, smooth=40, **RAW), M)
    snow_strip(p, [b0.lerp(b1, t) + Z * (.20 - .10 * t) for t in np.linspace(.12, .98, 13)], .15, .13, side=(1, 0, 0), rows=3)
    for t in np.linspace(.35, .95, 9):
        q = b0.lerp(b1, t) - Z * (.20 - .09 * t); L = r.uniform(.12, .42); p.tube([q, q - Z * L], [.028, .002], SNOW, '#d3eefb', seg=4, caps=False, ao=0, **RAW)
    before = walrus(p); mput(before, heelM(MIDL, 3.62, 23.10) @ Matrix.Rotation(math.radians(16), 4, 'X') @ Matrix.Scale(1.22, 4))
    for (h0, z0), z1 in (((8.6, 18.9), 20.55), ((9.2, 20.34), 21.55), ((9.6, 21.3), 22.4)):      # where the stays of sf_ship_rig come down
        q = b0.lerp(b1, (z1 - 20) / 8) + Z * .16; p.tube([heel(0, h0, z0), q], .045, WOOD, '#a08a70', seg=5, caps=False, **RAW)
    # ---- ice that would not let go: slabs jammed round bow and stern, clear of the arena
    for s in (.10, .38, .62, 2.34, 2.52, 2.68, 2.84, 2.97):
        q = skin(s, .10); w = r.uniform(1.5, 2.3); hgt = r.uniform(1.3, 2.3); n = (hull_frame(max(-19.5, min(20.5, -q.y)), 0).to_3x3() @ Z); n.z = 0; n.normalize()
        M = frame(q + n * r.uniform(.30, .50) + Z * .20, Z.cross(n), Z) @ Matrix.Rotation(math.radians(-90 + r.uniform(8, 20) * (1 if s < 1 else -1)), 4, 'X')
        plate(p, broken(p, w, hgt, r.uniform(-24, 24)), .34, M, mat=SNOW, clamp=((-9, 3.42), (-99, 99), (-.6, 3)), frost=lambda v: .25)
    from kit import _tris
    V, _ = _tris(p.parts); x, y, z = V[:, 0], V[:, 2], -V[:, 1]; m = (np.abs(z) <= 13) & (y < 5.2) & (y > .02); d = x - (4.6 - .2126 * y); e = (np.abs(z) >= 15.5)
    print(f'SHIP straight side: out {d[m].max():.3f} m (allowed .08); x beyond |z| 15.5: {x[e & (y > 0) & (y < 5.2)].max():.2f} (allowed 3.5); z {z.min():.1f} .. {z.max():.1f}; y {y.min():.2f} .. {y.max():.2f}')
    mm = m & (d > .08)
    if mm.any():
        print('  worst at', V[m][d[m].argmax()])
    p.bend(p.parts, lambda v: Vector((v.x, v.y, max(v.z, -.598))))
    p.finish(off_centre=True, ao_reach=1.1, dirt_height=.01, budget=12200)


# ================================================================ the mast that came down on the line
def sf_mast_fallen():
    p = Prop('sf_mast_fallen', kind='hero', seed=77); p.budget = 9000; r = p.rnd; PINE, PALE = '#d69a57', '#ffe2ac'
    X0, X1, NX = -3.30, 4.02, 2.7; cz = .455
    def axis(x):
        return Vector((x, .018 * math.sin(x * 1.3), cz + .012 * math.sin(x * 2.1)))
    rad = lambda x: .405 - .006 * (x - X0)

    def grain(q, n, c):                              # shakes and weathering running along the timber
        a = math.atan2(q[1], q[2] - cz); k = nz((q[0] * .35, a * 2.2, 0), 1, 4); return c * (1 + .30 * k) * (.62 if abs(math.sin(a * 5 + q[0] * .12 + 2 * nz((q[0] * .5, 0, 0), 1, 8))) < .13 else 1)
    xs = np.linspace(X0, X1, 19); spar = p.tube([axis(x) for x in xs], [rad(x) for x in xs], WOOD, PINE, seg=16, smooth=60, wear=0, dirt=.2, vary=.06); p.paint(spar, fn=grain)
    # the break: a crown of long pale splinters, longest where it held on longest
    core = p.lathe([(.36, 0), (.27, .10), (.13, .20), (.0005, .30)], WOOD, PALE, at=axis(X0), rot=(0, -90, 0), seg=9, wobble=.25, smooth=20, **RAW)
    for ring_, n, L0 in ((.355, 15, .56), (.20, 7, .72)):
        for i in range(n):
            a = 2 * math.pi * (i + r.uniform(-.2, .2)) / n; L = L0 * r.uniform(.45, 1.1); w = ring_ * math.pi / n * 1.25; o = axis(X0 + .03); d = Vector((0, math.sin(a), math.cos(a))); t = Vector((0, d.z, -d.y)); tw = r.uniform(-.10, .10)
            b = o + d * ring_; m = b + Vector((-L * .55, 0, 0)) + d * r.uniform(-.02, .035) + t * tw * .4; e = b + Vector((-L, 0, 0)) + d * r.uniform(-.05, .05) + t * tw; e.x = max(e.x, -4.08); hh = .055
            G = [[b - t * w, b + d * hh * .7, b + t * w, b - d * hh], [m - t * w * .62, m + d * hh * .5, m + t * w * .62, m - d * hh * .6], [e - t * .008, e + d * .006, e + t * .008, e - d * .006]]
            solid(p, G, WOOD, [[lin(PINE) * 1.05] * 4, [lin(PALE)] * 4, [lin('#fff3d6')] * 4], smooth=30, vary=.12, ao=.7)
    # iron hoops with their studs, and two worn leathers where the yards used to chafe
    H = []
    for x in (-2.95, -1.62, .98, 3.72):
        R_ = rad(x); H.append(p.lathe([(R_ - .01, -.075), (R_ + .034, -.065), (R_ + .034, .065), (R_ - .01, .075)], WOOD, IRON, at=axis(x), rot=(0, 90, 0), seg=16, smooth=40, wear=.6, dirt=0, vary=.1))
        for s_ in (-1, 1):
            p.nails([axis(x) + Vector((0, s_ * math.cos(t) * (R_ + .03), math.sin(t) * (R_ + .03))) for t in (.05, .75)], r=.026, normal=(0, s_, .4), mat=WOOD, color='#8d97a6')
    for x, w in ((-2.28, .52), (.30, .44)):
        R_ = rad(x); H.append(p.lathe([(R_, -w / 2), (R_ + .022, -w / 2 + .02), (R_ + .030, 0), (R_ + .022, w / 2 - .02), (R_, w / 2)], WOOD, '#8a4b34', at=axis(x), rot=(0, 90, 0), seg=16, wobble=.02, smooth=60, wear=.4, dirt=0, vary=.1))
        for s_ in (-1, 1):                           # laced shut
            P = [axis(x + (-w / 2 + .04 + w * (i + .5) / 6 * .92)) + Vector((0, s_ * math.cos(.35 + .16 * (i % 2)) * (R_ + .038), math.sin(.35 + .16 * (i % 2)) * (R_ + .038))) for i in range(6)]; p.tube(P, .012, WOOD, '#e8cf9c', seg=4, caps=False, **RAW)
    # cap iron and the last block, still holding on
    p.lathe([(.40, 0), (.415, .02), (.415, .075), (.30, .10), (.0005, .10)], WOOD, IRON, at=axis(3.96), rot=(0, 90, 0), seg=14, smooth=35, wear=.5, dirt=0)

    # ---- the crow's nest: a proper barrel, wedged upright by the ice, packed to the brim
    T = Matrix.Translation((NX, 0, 0)) @ Euler((math.radians(-2.2), math.radians(3.2), 0)).to_matrix().to_4x4()
    staves, zs = 18, [0, .16, .50, .95, 1.36, 1.60]; prof = lambda z: .625 + .085 * math.sin(math.pi * (z + .15) / 1.95); tone = [r.uniform(.78, 1.2) for _ in range(staves)]; G, C = [], []
    for z in zs:
        row, col = [], []
        for i in range(staves):
            for f, d, k in ((0, -.022, .22), (.12, 0, .95), (.88, 0, 1.05)):
                a = 2 * math.pi * (i + f) / staves; R_ = prof(z) + d; row.append(T @ Vector((R_ * math.cos(a), R_ * math.sin(a), z))); c = lin('#a86a3e') * tone[i] * k * (.8 + .25 * z / 1.6) * (1 + .3 * nz((i * 2.3, z * 2, 0), 1, 2)); col.append(c + (lin('#cfe3f4') - c) * float(sm(.45, 0, z)) * .45)
        G.append(row); C.append(col)
    sheet(p, G, WOOD, C, out=lambda m: Vector((m.x - NX, m.y, 0)), closed=True, smooth=40, ao=.6)
    for z in (.30, .84, 1.40):
        R_ = prof(z); q = p.lathe([(R_ - .01, -.055), (R_ + .024, -.048), (R_ + .024, .048), (R_ - .01, .055)], WOOD, IRON, at=(0, 0, z), seg=22, smooth=40, wear=.7, dirt=0, vary=.1); mput(q, T)
    mput(p.lathe([(.60, 1.56), (.715, 1.56), (.735, 1.60), (.715, 1.655), (.60, 1.655)], WOOD, OCHRE, seg=22, smooth=40, wear=.5, dirt=0), T)
    tp = []; C = None                                 # a penguin stands here: level, not tilted with the tub
    for R_, z in ((.001, 1.750), (.24, 1.751), (.44, 1.748), (.60, 1.738), (.68, 1.712), (.725, 1.668), (.735, 1.610), (.69, 1.565)):
        row = []
        for t in np.linspace(0, 2 * math.pi, 27)[:-1]:
            e = float(sm(.42, .70, R_)) if z > 1.56 else 1; w = nz((math.cos(t) * 1.4, math.sin(t) * 1.4, 0), 1, 5) + .5 * nz((math.cos(t) * 3.3, math.sin(t) * 3.3, 0), 1, 9); row.append(Vector((NX + .045 + R_ * (1 + .022 * e * w) * math.cos(t), R_ * (1 + .022 * e * w) * math.sin(t), z + (.060 * w - .012 if z < 1.64 else .012 * w) * e)))
        tp.append(row)
    as_snow(p, sheet(p, tp, SNOW, out=(0, 0, 1), closed=True))
    # collars where the spar goes through her
    for x in (NX - .69, NX + .69):
        p.lathe([(rad(x) + .0, -.05), (rad(x) + .075, -.03), (rad(x) + .075, .03), (rad(x), .05)], WOOD, '#6f4630', at=axis(x), rot=(0, 90, 0), seg=14, smooth=40, dirt=0)

    # ---- both teams get the same quality of wreckage. s = -1: the front (+Z in the game), 1: the back
    def rope(P, rr=.02, col=ROPE, seg=5):
        return p.tube(P, rr, WOOD, col, seg=seg, caps=False, smooth=70, vary=.12, **RAW)

    def over(x, a, out=.0):                          # a: angle round the spar, 0 = top
        q = axis(x); R_ = rad(x) + .022 + out; return Vector((x, q.y + math.sin(a) * R_, q.z + math.cos(a) * R_))
    foot = 1.95                                       # where a rope dives into the drift
    sh = [(-1.18 + i * .20, -.16 + i * .05) for i in range(5)]
    for x, lean in sh:                                # shrouds, still rattled down, slung over the spar like a blanket
        rope([over(x + lean * a * .8 + .03 * math.sin(a * 4 + x * 7), a) for a in np.linspace(-foot, foot, 13)], .021)
    for a in (-1.62, -1.24, -.86, .80, 1.18, 1.56):
        rope([over(x + lean * a * .8 + .03 * math.sin(a * 4 + x * 7) + (dx if k in (0, 4) else 0), a + .07 * math.sin(k * 2.3 + a), .014) for k, ((x, lean), dx) in enumerate(zip(sh, (-.05, 0, 0, 0, .05)))], .016, '#b99763', 4)
    for s_, xb, xc, xs_ in ((-1, 1.45, -1.72, -.28), (1, -1.95, 1.42, -.05)):
        # a block as big as a loaf, with its sheave
        M = Matrix.Translation((xb, s_ * (rad(xb) + .055), .52)) @ Matrix.Rotation(math.radians(24 * s_), 4, 'Y') @ Matrix.Rotation(math.radians(90 * -s_), 4, 'X')      # local Z looks outwards
        mput(p.lathe([(.10, -.06), (.135, -.04), (.135, .04), (.10, .06), (.0005, .06)], WOOD, '#b0733f', seg=12, smooth=40, wear=.5, dirt=0), M @ Matrix.Diagonal((1, 1.35, 1, 1)))
        mput(p.lathe([(.062, .055), (.055, .080), (.0005, .080)], WOOD, IRON, seg=9, smooth=40, **RAW), M)
        rope([M @ Vector((.055 * math.sin(q), -.225 - .055 * math.cos(q), .03)) for q in np.linspace(0, 2 * math.pi, 9)], .016, IRON, 4)
        rope([M @ Vector((.09, 0, .02)), M @ Vector((.12, .22, .02)), over(xb + .22, s_ * .7), over(xb + .30, s_ * .1), over(xb + .26, -s_ * .6), over(xb + .32, -s_ * 1.3), over(xb + .22, -s_ * foot)], .017)
        # a frozen coil, hung over a cleat and forgotten
        for k in range(4):
            c = Vector((xc + .012 * k, s_ * (.40 + .028 * k), .44 - .012 * k)); q = [c + Vector((math.cos(t) * (.165 + .01 * k), s_ * .035 * math.cos(t * 2 + k), math.sin(t) * (.235 - .012 * k))) for t in np.linspace(.4 * k, .4 * k + 2 * math.pi, 13)]; rope(q, .022, mix(ROPE, '#a07a4a', k / 5), 5)
        rope([Vector((xc - .04, s_ * .52, .74)), Vector((xc + .03, s_ * .555, .52)), Vector((xc + .05, s_ * .53, .33)), Vector((xc + .16, s_ * .52, .10))], .022)
        p.box((.055, .16, .06), WOOD, '#8d6844', at=(xc, s_ * .47, .70), bevel=.012, **RAW)
        for x in (xc - .11, xc + .02, xc + .10):
            p.tube([(x, s_ * .47, .235), (x + .005, s_ * .475, .235 - r.uniform(.08, .16))], [.020, .002], ICE, '#dff4ff', seg=4, caps=False, **RAW)
        # the lamp on the nest
        a = math.radians(-128 if s_ < 0 else 128); d = Vector((math.cos(a), math.sin(a), 0)); lantern(p, T @ (d * .80 + Z * 1.20), .92, bars=3, hook=T @ (d * .70 + Z * 1.42))
        # the notice. It was put up the day before
        M = Matrix.Translation((NX + .10, 0, 0)) @ Matrix.Rotation(math.radians(0 if s_ < 0 else 180), 4, 'Z') @ Matrix.Translation((0, -.735, 1.10)) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(-5 * s_), 4, 'Z')
        mput(p.box((.86, .37, .035), WOOD, '#efdcae', bevel=.012, wonky=.006, wear=.5, dirt=0), M); p.nails([M @ Vector((x, .13, .018)) for x in (-.38, .38)], r=.018, normal=(0, s_, 0), mat=WOOD, color='#59606b')
        lettering(p, 'MIND', .105, on(M @ Matrix.Translation((0, .075, 0)), .0225), WOOD, '#7c2f22', font='ROCKB'); lettering(p, 'THE MAST', .100, on(M @ Matrix.Translation((0, -.080, 0)), .0225), WOOD, '#7c2f22', font='ROCKB', squeeze=.92)
    # ---- where it landed: cracked ice, tipped up on both sides
    for s_ in (-1, 1):
        for x in np.arange(-3.7, 4.0, .66):
            x += r.uniform(-.12, .12); w = r.uniform(.42, .70); y = .60 if abs(x - NX) > .9 else .80
            M = Matrix.Translation((x, s_ * (y - .04), .02)) @ Matrix.Rotation(math.radians(0 if s_ < 0 else 180), 4, 'Z') @ Matrix.Rotation(math.radians(-r.uniform(52, 68)), 4, 'X')
            plate(p, broken(p, w, r.uniform(.30, .42), r.uniform(-30, 30), .14), .10, M, sides=False, core=.55, b=.03)
    # ---- snow
    p.snow_lumps([(x, y, -.02, .70, .50, h) for x, y, h in ((-3.5, .02, .30), (-2.9, -.10, .36), (-2.2, .09, .33), (-1.4, -.08, .36), (-.6, .10, .37), (.2, -.08, .33), (1.0, .06, .36), (1.7, 0, .40), (3.62, 0, .36))] + [(NX, 0, -.02, .86, .80, .20), (3.85, 0, -.05, .36, .52, .30), (-3.85, 0, -.06, .36, .46, .24)], blend=.16, rough=.030, tris=760)
    p.snow_cap([spar] + H, depth=.170, overhang=.10, angle=50, bridge=.2, under=None, tris=700, zmin=.5)
    check_box(p, [(-4.1, 4.1, -.45, .45, 0, 1.05), (NX - .75, NX + .75, -.75, .75, 0, 1.75)], .12, 'mast')
    p.finish(ao_reach=.6, dirt_height=.2)


# ================================================================ the lifeboat
def sf_lifeboat():
    """On her side: keel to the enemy (+Y here), open side to her owner (-Y), stowed solid."""
    p = Prop('sf_lifeboat', kind='hero', seed=22); p.budget = 5000; r = p.rnd; L = 2.56; H0 = .885
    WHITE_, GREY, STRAKE = '#f2ead8', '#94806a', '#b8412f'

    def beam(t):                                      # half breadth along her, t -1 (bow, -X) .. 1 (transom, +X)
        return .885 * (1 - .93 * max(0, -t) ** 2.5) if t < 0 else .885 * (1 - .42 * t ** 2.4)
    def deep(t):                                      # from gunwale to keel
        return 1.13 - .16 * abs(t) ** 2.5
    lie = lambda t: H0 - .30 * abs(t) ** 2.2          # her ends settle into the drift
    GY = -.52

    def shell(t, a, o=0.0):
        """a: 0 lower gunwale .. .5 keel .. 1 upper gunwale."""
        an = math.pi * a; c, s = -math.cos(an), math.sin(an); k = .80
        b, d = beam(t), deep(t); y = GY + d * abs(s) ** k * (1 if s >= 0 else -1); z = lie(t) + b * math.copysign(abs(c) ** (.86), c)
        n = Vector((0, s / max(d, .1), c / max(b, .1))).normalized(); x = t * L + (.16 * (1 - abs(c)) * 0) - (.0 if t > -.9 else 0)
        return Vector((x, y, z)) + n * o
    ts = [-1, -.93, -.82, -.68, -.5, -.28, -.05, .2, .44, .66, .85, 1]; N = 14; rows, cols = [], []
    for k in range(N):                                # clinker: each plank laps the next one towards the keel
        up = k >= N / 2; a0, a1 = k / N, (k + 1) / N; lap = [(a0, .034 if not up else .006), (a1, .034 if up else .006)]
        tone = r.uniform(.90, 1.08); band = k in (2, N - 3)
        for j, (a, o) in enumerate(lap):
            row, col = [], []
            for t in ts:
                q = shell(t, a, o); row.append(q); w = nz((t * 2.6, k * 1.7, 0), 1, 4) + .5 * nz((t * 8, k * 3, 0), 1, 9); worn = float(np.clip(w * 1.6 - .04, 0, 1)); c = lin(STRAKE if band else WHITE_) * tone; c = c + (lin(GREY) * tone - c) * worn * .85
                edge = (not up and j == 1) or (up and j == 0); col.append(c * (.50 if edge else 1.0))
            rows.append(row); cols.append(col)
    out_ = lambda m: Vector((0, m.y - .05, m.z - H0))
    # faces plank by plank and lap by lap, so the steps stay crisp
    for k in range(N):
        sheet(p, rows[2 * k:2 * k + 2], WOOD, cols[2 * k:2 * k + 2], out=out_, smooth=30, vary=.04, ao=.8)
        if k < N - 1:
            sheet(p, rows[2 * k + 1:2 * k + 3], WOOD, [[c * .30 for c in cols[2 * k + 1]]] * 2, out=(0, 0, 1 if k >= N / 2 else -1), smooth=20, ao=.5)      # a lap looks away from the keel
    p.nails([shell(t, (k + .5) / N, .024) for k in range(2, N - 1, 2) for t in (-.6, -.17, .32, .76)], r=.016, normal=(0, 1, 0), mat=WOOD, color='#c98f4e')
    # keel and stem in one curve, transom, gunwales, rope beading
    kp = [shell(t, .5, .03) for t in ts]; kp = [Vector((-L - .02, .30, lie(-1)))] + kp[1:]; solid(p, [[Vector((-L + a, y, lie(-1) + h)) for a, h in ((-.06, -.045), (.10, -.045), (.10, .045), (-.06, .045))] for y in (GY - .02, 0, .36)], WOOD, color='#a5673c', smooth=25, vary=.1)          # stem
    G = [[q + Vector((0, d, h)) for d, h in ((-.06, -.055), (.062, -.042), (.062, .042), (-.06, .055))] for q in kp]; solid(p, G, WOOD, color='#a5673c', smooth=25, vary=.1)
    tq = [shell(1, a, .02) for a in np.linspace(0, 1, 13)]; c0 = Vector((L, GY + .1, lie(1)))
    p.mesh([c0 + Vector((.012, .25, 0))] + [q + Vector((.012, 0, 0)) for q in tq], [(0, i + 1, i + 2) if (tq[i] - c0).cross(tq[i + 1] - c0).x > 0 else (0, i + 2, i + 1) for i in range(12)] + [(0, 13, 1) if (tq[6] - c0).cross(tq[7] - c0).x > 0 else (0, 1, 13)], WOOD, WHITE_, smooth=20, dirt=.3, vary=.08)
    for a in (0, 1):
        q = [shell(t, a, .0) for t in ts]; s_ = 1 if a else -1; solid(p, [[v + Vector((0, y, z * s_)) for y, z in ((-.045, -.055), (.055, -.055), (.055, .040), (-.045, .040))] for v in q], WOOD, color='#a8713f', smooth=25, vary=.1)
    q = [shell(t, .955, .048) for t in np.linspace(-.96, .98, 27)]; p.tube([v - Z * (.05 * abs(math.sin(i * math.pi / 3))) + Vector((0, .02, 0)) for i, v in enumerate(q)], .017, WOOD, ROPE, seg=4, caps=False, **RAW)      # grab line in loops
    # rudder irons
    for z in (.30, .72):
        p.box((.10, .10, .05), WOOD, IRON, at=(L + .035, GY + .40 + .2 * (z > .5), z), bevel=.01, **RAW)
    # her name, twice: on the transom and along the keel side
    TM = Matrix.Translation((L + .016, .14, lie(1) + .01)) @ frame((0, 0, 0), (0, 0, -1), (0, 1, 0)); TM = TM if (TM.to_3x3() @ Z).x > 0 else Matrix.Translation((L + .016, .14, lie(1) + .01)) @ frame((0, 0, 0), (0, 0, 1), (0, 1, 0))
    lettering(p, 'No. 2', .17, on(TM), WOOD, '#24334f', font='ROCKB')
    def side_name(x, y):                              # on the third plank from the upper gunwale, read from behind her
        a = .747 + y * .52; return shell((.15 - x) / L, a, .040)
    lettering(p, 'GOOD IDEA No. 2', .135, side_name, WOOD, '#24334f', font='ROCKB', squeeze=1.08, ao=.2)

    # ---- the owner's side: stowed to the brim. A wall of drifted snow with her insides showing through
    nx, nz_ = 22, 9; G = []
    for j in range(nz_ + 1):
        row = []
        for i in range(nx + 1):
            t = -.955 + 1.925 * i / nx; f = -1 + 2 * j / nz_; b = beam(t) - .035; x = t * L; z = lie(t) + f * b
            belly = .10 + .085 * nz((x * 1.1, z * 1.4, 0), 1, 5) + .05 * nz((x * 2.7, z * 2.9, 0), 1, 2) - .09 * float(sm(.1, .95, f)) * (1 - abs(t))
            belly += .10 * float(sm(-.35, -1, f)); row.append(Vector((x, GY + .02 + .07 * (abs(f) > .97) - max(-.05, belly) * (1 - .9 * max(abs(f) ** 6, abs(t) ** 14)), z)))
        G.append(row)
    C = [[np.ones(3) * (.52 + .48 * float(sm(1.0, .72, max(abs(-1 + 2 * j / nz_), abs(-1 + 2 * i / nx) ** 3)))) * np.array([.92 + .08 * j / nz_, .96 + .04 * j / nz_, 1]) for i in range(nx + 1)] for j in range(nz_ + 1)]
    as_snow(p, sheet(p, G, SNOW, C, out=(0, -1, 0)), ao=0)
    for t in (-.70, -.36, .02, .40, .74):            # ribs, up to where the snow took over
        P = [shell(t, a, -.045) + Vector((0, -.035, 0)) for a in (1.0, .965, .93)]; p.tube([P[0] + Vector((0, -.04, .0)), P[1] + Vector((0, -.09, 0)), P[2] + Vector((0, -.17, -.02))], [.034, .034, .02], WOOD, '#a8764a', seg=4, **RAW)
    TH_ = []
    for x, h, tilt in ((-1.32, 1.18, 4), (-.10, 1.52, -3), (1.18, 1.26, 5)):   # thwarts: they run from gunwale to gunwale, so now they stand on end
        TH_.append(p.box((.25, .075, h), WOOD, '#b9834f', at=(x, GY - .155, H0 - .02), rot=(0, tilt, 0), bevel=.018, wonky=.006, wear=.6, dirt=.2, vary=.12))
    # a shelf nailed to the middle thwart: somebody lives here
    sh = p.box((.62, .20, .04), WOOD, '#c99862', at=(-.10, GY - .27, 1.02), bevel=.01, wear=.5, dirt=0)
    m = [p.lathe([(.058, 0), (.062, .01), (.062, .115), (.066, .125), (.055, .125), (.052, .04), (.0005, .04)], WOOD, '#dfe6ea', at=(.08, GY - .27, 1.04), seg=10, smooth=40, bottom='#8ea0b4', **RAW)]
    m.append(p.tube([(.14, GY - .27, 1.14), (.195, GY - .28, 1.13), (.195, GY - .28, 1.075), (.14, GY - .27, 1.065)], .010, WOOD, '#dfe6ea', seg=4, caps=False, **RAW))
    p.tube([(.045, GY - .265, 1.10), (.03, GY - .255, 1.21)], .008, WOOD, '#8b95a4', seg=4, **RAW)                                 # the spoon froze in it
    for i, (x, h, c) in enumerate(((-.31, .17, '#9c3b2e'), (-.262, .20, '#3e6b57'), (-.21, .155, '#d6a04a'))):                       # three books, one read
        p.box((.040, .12, h), WOOD, c, at=(x, GY - .26, 1.04 + h / 2), rot=(0, (0, 0, 9)[i], 0), bevel=.006, **RAW)
    lantern(p, (1.18 - .30, GY - .27, 1.40), 1.05, bars=3, hook=(1.18 - .08, GY - .17, 1.47))
    # socks on a line, frozen flat and hard; one has blown sideways and stayed there
    a, b = Vector((-1.36, GY - .23, 1.44)), Vector((-.22, GY - .23, 1.50)); LN = [a.lerp(b, t) - Z * (.07 * 4 * t * (1 - t)) for t in np.linspace(0, 1, 7)]; p.tube(LN, .009, WOOD, ROPE, seg=3, caps=False, **RAW)
    SOCK = [(-.055, 0), (.055, 0), (.055, -.20), (.075, -.245), (.150, -.275), (.155, -.325), (.115, -.350), (-.005, -.340), (-.055, -.28)]
    for i, (t, col, ang) in enumerate(((.14, '#d8432f', 3), (.36, '#d8432f', -4), (.60, '#3f7fa8', 38), (.84, '#e0a93c', 2))):
        q = a.lerp(b, t) - Z * (.07 * 4 * t * (1 - t) - .012); M = Matrix.Translation(q) @ Matrix.Rotation(math.radians(ang), 4, 'Y') @ Matrix.Rotation(math.radians((-6, 5, -18, 4)[i]), 4, 'Z'); s_ = 1.15 if i < 3 else .9; hw = .022
        cut_ = [0, -.05, -.10, -.15, -.20]; V, F, C = [], [], []
        def add(poly, col_):
            k = len(V); n = len(poly)
            for y in (-hw, hw):
                V.extend(M @ Vector((x * s_, y, z * s_)) for x, z in poly); C.extend([lin(col_)] * n)
            F.append(tuple(k + j for j in range(n))[::-1]); F.append(tuple(k + n + j for j in range(n))); F.extend((k + j, k + (j + 1) % n, k + n + (j + 1) % n, k + n + j) for j in range(n))
        for j in range(4):
            add([(-.055, cut_[j + 1]), (.055, cut_[j + 1]), (.055, cut_[j]), (-.055, cut_[j])], '#f7efdf' if j % 2 else col)
        add([(.055, -.20), (-.055, -.20), (-.055, -.28), (-.005, -.340), (.115, -.350), (.155, -.325), (.150, -.275), (.075, -.245)], col)
        ob = p.mesh(V, F, 'srfw_knit', WHITE, tint=C, smooth=30, vary=.04, ao=.4, **RAW); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    # ---- snow: along the upper side, and packed under every curve of her
    up = []
    for t in np.linspace(-.93, .97, 26):
        up.append(shell(t, .985, .01) + Vector((0, .03, .012)))
    snow_strip(p, up, .165, .085, side=(0, 1, 0), rows=4, lumpy=.35)
    p.snow_lumps([(x, y, -.03, .55, w, h) for x, y, w, h in ((-2.30, -.14, .46, .74), (-1.75, .12, .50, .40), (-1.0, .16, .52, .33), (-.2, .18, .52, .30), (.6, .17, .52, .33), (1.4, .14, .52, .37), (2.1, .04, .52, .48), (2.40, .0, .42, .44))] + [(x, -.40, -.04, .50, .28, h) for x, h in ((-2.2, .34), (-1.4, .20), (-.5, .16), (.5, .18), (1.4, .21), (2.15, .34))], blend=.16, rough=.025, tris=640)
    check_box(p, [(-1.8, 1.8, -.7, .7, 0, 1.9), (-2.6, 2.6, -.55, .55, 0, 1.3)], .10, 'boat')
    p.finish(ao_reach=.6, dirt_height=.25)


# ================================================================ crates
def board(p, O, U, W, w, h, t, color, ch=.010, mat=WOOD, **kw):
    """A plank against a face: front and four chamfers (10 triangles). O: middle of its back; it stands out along U x W."""
    M = frame(O, U, W); j = lambda: p.rnd.uniform(-.004, .004); K = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    V = [M @ Vector((a * w / 2, b * h / 2, 0)) for a, b in K] + [M @ Vector((a * (w / 2 - ch) + j(), b * (h / 2 - ch) + j(), t)) for a, b in K]
    return p.mesh(V, [(4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], mat, color, **{**dict(smooth=20, wear=.35, dirt=.35, vary=.14), **kw})


def sf_crates():
    p = Prop('sf_crates', kind='hero', seed=61); r = p.rnd; TOPS = []; p.budget = 3800

    def crate(c, s, rz, col, n, lid=True, frame_=.075, sides=('f', 'b', 'l', 'r'), corners=True):
        """c: floor centre, s: size, n: boards per side."""
        M = Matrix.Translation(c) @ Matrix.Rotation(math.radians(rz), 4, 'Z'); w, d, h = s; t = .028; dark = mix(col, '#3a2418', .55)
        mput(p.box((w - 2 * t, d - 2 * t, h - .02), WOOD, dark, at=(0, 0, h / 2), bevel=0, wear=0, dirt=.3), M)
        S = {'f': ((0, -d / 2 + t, h / 2), (1, 0, 0), w), 'b': ((0, d / 2 - t, h / 2), (-1, 0, 0), w), 'l': ((-w / 2 + t, 0, h / 2), (0, -1, 0), d), 'r': ((w / 2 - t, 0, h / 2), (0, 1, 0), d)}
        R3 = M.to_3x3()
        for k in sides:
            O, U, L = S[k]; O, U = Vector(O), Vector(U); hh = h / n
            for i in range(n):
                board(p, M @ (O + Z * ((i + .5) * hh - h / 2)), R3 @ U, Z, L - .01, hh - .014, t * .62, mix(col, '#d8a868', r.random() * .45))
            for q in (-1, 1):                        # corner battens with iron on their ends
                a = M @ (O + U * q * (L / 2 - frame_ / 2) + U.cross(Z) * t * .5); board(p, a, R3 @ U, Z, frame_, h, t * .9, col, wear=.6)
                if corners and k in 'fb':
                    for z in (.055, h - .055):
                        board(p, M @ (O + U * q * (L / 2 - .055) + U.cross(Z) * t * 1.2 + Z * (z - h / 2)), R3 @ U, Z, .115, .11, .012, IRON, ch=.006, dirt=0)
        if lid:
            l = p.box((w + .02, d + .02, .035), WOOD, mix(col, '#e0b57a', .4), at=(0, 0, h - .008), bevel=.010, wonky=.004, dirt=0); TOPS.append(mput(l, M))
        return M, S

    def words(M, S, k, lines, size, col='#33261f', z=0.0, out=.0225, font='STENCIL', **kw):
        O, U, L = S[k]; O, U = Vector(O), Vector(U); n = len(lines)
        for i, w in enumerate(lines):
            F = M @ frame(O + U.cross(Z) * out + Z * (z + ((n - 1) / 2 - i) * size * 1.42), U, Z); lettering(p, w, size, on(F, .0), WOOD, col, font=font, ao=.2, **kw)

    def handle(M, S, k, z=.0, wd=.15):
        O, U, L = S[k]; O, U = Vector(O), Vector(U); N = U.cross(Z); q = [O + U * x + N * y + Z * (z + zz) for x, y, zz in ((-wd, .03, .05), (-wd * .75, .055, -.045), (0, .06, -.08), (wd * .75, .055, -.045), (wd, .03, .05))]
        p.tube([M @ v for v in q], .017, WOOD, ROPE, seg=5, caps=False, **RAW)
    # shoulders 1.0 m with their snow, middle 1.95 with its snow
    A = crate((-.88, .01, 0), (.88, 1.00, .90), 1.5, '#d9a05a', 4, sides=('f', 'b', 'l')); B = crate((.02, -.01, 0), (.90, .98, .95), -1, '#c98c4e', 4, lid=False, sides=('f', 'b')); C_ = crate((.90, 0, 0), (.86, 1.00, .90), 2, '#e0ac62', 4, sides=('f', 'b', 'r'))
    D = crate((0, .0, .95), (1.08, .94, .55), -3, '#dda257', 3, lid=False); E = crate((.02, 0, 1.545), (.94, .84, .315), 4, '#cb8a50', 2, corners=False)
    for k in 'fb':
        words(*A, k, ['TEA'], .20); words(*C_, k, ['MORE', 'TEA'], .165); words(*D, k, ['SENSIBLE', 'HATS'], .118, font='impact', squeeze=1.15); words(*E, k, ['OPTIMISM', '(EMPTY)'], .084, font='impact', squeeze=1.15)
    handle(*A, 'l', .12); handle(*C_, 'r', .12)
    # the hole somebody gnawed, front and centre in the crate nobody labelled; he is in
    O = B[0] @ Vector((-.10, -.98 / 2 + .003, .40)); V = [O + Vector((0, -.012, .02))]; n = 11
    V += [O + Vector((math.cos(t) * .125 * (1 + .10 * math.sin(i * 5)), -.012, math.sin(t) * .115 * (1 + .12 * math.cos(i * 7)) + .02)) for i, t in enumerate(np.linspace(0, 2 * math.pi, n + 1)[:-1])]; p.mesh(V, [(0, i + 1, (i + 1) % n + 1) for i in range(n)], WOOD, '#120c0a', ao=0, **RAW)
    V2 = V[1:] + [O + Vector((math.cos(t) * .155, -.010, math.sin(t) * .145 + .02)) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]]; p.mesh(V2, [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], WOOD, '#f0cf94', ao=.2, **RAW)
    for x in (-.034, .034):
        p.blob(.017, GLOW, WHITE, at=O + Vector((x, -.012, .035)), sub=1, amp=0, scale=(1, .4, 1))
    for i in range(9):                                # crumbs of crate on the snow below
        q = O + Vector((r.uniform(-.16, .16), -.05 - r.random() * .06, -.36 - .0 * i)); q.z = .06; p.box((.05, .018, .010), WOOD, '#f0cf94', at=q, rot=(r.uniform(-20, 20), r.uniform(-20, 20), r.uniform(0, 180)), bevel=0, **RAW)
    # the hats are packed in straw, and somebody has had the lid up to check
    mput(p.box((1.06, .92, .06), WOOD, '#f0cd78', at=(0, 0, .560), bevel=0, wear=0, dirt=0, vary=.2), D[0]); mput(p.box((1.12, .98, .035), WOOD, '#f0bd78', at=(0, 0, .600), rot=(0, 1.2, 0), bevel=.010, wonky=.004, dirt=0), D[0])
    p.tube([D[0] @ Vector(q) for q in ((-.34, -.42, .585), (-.36, -.52, .578), (-.40, -.60, .55), (-.47, -.625, .45), (-.50, -.62, .33))], [.012, .016, .016, .016, .018], WOOD, '#5f7fa6', seg=5, **RAW)      # crowbar
    # net over the left end, pulled tight and knotted
    net = []
    def drape(x, s_):                                # s_ 0..1 from the front foot over the top to the back
        P = [(-.545, .16), (-.545, .50), (-.545, .90), (-.36, .955), (0, .965), (.36, .955), (.55, .90), (.55, .50), (.55, .16)]; f = s_ * 8; i = min(7, int(f)); a, b = P[i], P[i + 1]; g = f - i
        return Vector((x, a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g))
    for x in (-1.24, -1.02):
        p.tube([drape(x + .01 * math.sin(i * 2), i / 8) for i in range(9)], .013, WOOD, ROPE, seg=4, caps=False, **RAW)
    for y in (-.32, 0, .32):
        p.tube([(-1.02, y + .02, .955), (-1.30, y, .940), (-1.355, y - .01, .86), (-1.365, y + .02, .50), (-1.36, y - .02, .14)], .013, WOOD, ROPE, seg=3, caps=False, **RAW)
    for z in (.22, .46, .70):
        p.tube([(-.98, -.545, z), (-1.32, -.54, z - .02), (-1.375, -.32, z), (-1.375, 0, z - .025), (-1.375, .32, z), (-1.32, .54, z - .02), (-.98, .545, z)], .013, WOOD, ROPE, seg=3, caps=False, **RAW)
    # straw spilling out of the hats
    for i in range(38):
        s_ = -1 if i % 3 else 1; q = D[0] @ Vector((r.uniform(-.40, .40), s_ * (.462 + r.uniform(-.01, .01)), .580)); d = Vector((r.uniform(-.07, .07), s_ * r.uniform(.03, .07), r.uniform(-.09, .02))); w = Vector((.012, 0, .005)); V = [q - w, q + w, q + d]; F = (0, 1, 2) if (V[1] - V[0]).cross(V[2] - V[0]).dot(Vector((0, s_, .3))) > 0 else (0, 2, 1); p.mesh(V, [F], WOOD, '#f3d584', ao=.2, **RAW)
    lantern(p, (.475, -.565, 1.60), .88, bars=3, hook=(.455, -.42, 1.70))
    # flat, trodden snow: a gramophone and a penguin stand on it
    p.snow_cap(TOPS[:1], depth=.085, overhang=.35, tris=150, res=.8); p.snow_cap(TOPS[1:2], depth=.085, overhang=.35, tris=150, res=.8); p.snow_cap([TOPS[-1]], depth=.095, overhang=.35, tris=130, res=.8)
    p.snow_lumps([(x, y, -.04, .5, .28, h) for x, y, h in ((-.9, -.36, .17), (0, -.38, .12), (.9, -.36, .16), (-.9, .36, .15), (0, .38, .17), (.9, .36, .14))] + [(-1.22, 0, -.04, .22, .45, .16), (1.22, 0, -.04, .22, .45, .17)], blend=.14, rough=.02, tris=150)
    check_box(p, [(-1.35, 1.35, -.55, .55, 0, 1.0), (-.6, .6, -.55, .55, 0, 1.95)], .08, 'crates')
    p.finish(ao_reach=.5)


# ================================================================ sawn ice
def sf_ice_block():
    p = Prop('sf_ice_block', kind='prop', seed=8); r = p.rnd; p.budget = 1900; B = []

    def block(x0, x1, z0, z1, y=0.0, d=.80, rz=0.0, melt=.05):
        """One sawn block, rounded by weather; its big faces fall away into deep blue, its corners catch the moon."""
        s = (x1 - x0 - .012, d, z1 - z0 - .010); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])) + Vector([r.uniform(-.008, .008) for _ in range(3)])
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=melt, segments=2, affect='EDGES', profile=.55)
        big = [f for f in bm.faces if len(f.verts) == 4 and f.calc_area() > .10 and max(abs(f.normal[i]) for i in range(3)) > .97 and f.normal.z > -.5]; bmesh.ops.inset_individual(bm, faces=big, thickness=.075, depth=0)
        lay = bm.verts.layers.float.new('d')
        for f in big:
            c = f.calc_center_median(); e = bmesh.ops.poke(bm, faces=[f]); e['verts'][0][lay] = 1
            for v in e['faces'][0].verts:
                pass
            for g in e['faces']:
                for v in g.verts:
                    v[lay] = max(v[lay], .55)
        V, F, C = [], [], []; bm.verts.index_update(); a, m, k = lin('#f4feff'), lin('#6fd0e2'), lin('#1d6a98')
        for v in bm.verts:
            n = nz(v.co + Vector((x0, 0, z0)), 2.5, 6); q = v[lay]; c = a + (m - a) * .45 if q == 0 else m + (k - m) * float(np.clip(q * .95 + .25 * n, 0, 1)); V.append(v.co.copy()); C.append(c)
        F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        ob = p.mesh(V, F, ICE, WHITE, tint=C, smooth=50, vary=.06, ao=.7, **RAW); p.place(ob, ((x0 + x1) / 2, y, (z0 + z1) / 2), (0, 0, rz)); B.append(ob); return ob
    block(-1.04, -.36, .0, .50, rz=.8); block(-.35, .34, .0, .50, y=.01, rz=-.6); block(.35, 1.04, .0, .50, rz=.7)
    block(-1.03, -.70, .50, 1.00, y=-.01, rz=-1.5); block(-.69, .06, .50, 1.01, rz=1.0); block(.07, .82, .50, .995, y=.01, rz=-1.2); block(.825, 1.035, .50, .80, d=.72, rz=5)
    # crack planes and bubbles, both faces
    for s_ in (-1, 1):
        for x, z, w, h, a in ((-.72, .26, .30, .20, 24), (.02, .22, .36, .15, -38), (.70, .27, .28, .24, 50), (-.32, .78, .34, .17, -22), (.45, .72, .30, .22, 33)):
            q = []; c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); y = s_ * .4075
            for i, (u, v) in enumerate(((-.5, 0), (-.1, .05), (.12, .30), (.5, .04), (.10, -.05), (-.06, -.24))):
                u, v = u * w, v * h; q.append(Vector((x + (u * c - v * s) * s_, y + s_ * .004, z + u * s + v * c)))
            f = tuple(range(6)); f = f if (q[1] - q[0]).cross(q[2] - q[0]).y * s_ > 0 else f[::-1]; p.mesh(q, [f], ICE, '#e9fbff', ao=0, **RAW)
        for i in range(11):
            x, z = r.uniform(-.95, .95), r.choice([r.uniform(.1, .4), r.uniform(.62, .9)]); p.blob(r.uniform(.007, .017), ICE, '#ffffff', at=(x, s_ * .405, z), scale=(1, .4, 1), sub=1, amp=0, ao=0, **RAW)
    # the herring. He had just thought of something
    HER = [(-.50, .0), (-.45, .10), (-.33, .155), (-.12, .19), (.0, .27), (.07, .185), (.24, .11), (.34, .06), (.52, .20), (.45, .0), (.52, -.20), (.34, -.05), (.22, -.10), (.02, -.20), (-.10, -.27), (-.14, -.20), (-.33, -.17), (-.45, -.10)]
    for s_, x, z, L, up in ((-1, -.33, .765, .47, 1), (1, .02, .26, .42, -1)):
        O = Vector((x, s_ * .402, z)); U = Vector((1 if s_ < 0 else -1, 0, .10)).normalized(); W = Vector((0, 0, up)); n = len(HER)
        for grow, o, col, col2 in ((1.13, .006, '#0f4a70', '#0f4a70'), (1.0, .010, '#d3dfe2', '#4f86a8')):
            V = [O + (U * a * grow + W * b * grow) * L + Vector((0, s_ * o, 0)) for a, b in HER] + [O + Vector((0, s_ * (o + .012 * (grow == 1)), 0)) - U * .12 * L, O + Vector((0, s_ * (o + .004), 0)) + U * .36 * L]
            F = [((i + 1) % n, i, n + (1 if 7 <= i <= 10 else 0)) for i in range(n)] + [(7, n, n + 1), (n, 11, n + 1)]; F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).y * s_ > 0 else f[::-1] for f in F]
            p.mesh(V, F, ICE, WHITE, tint=[lin(col2) if (i < n and HER[i][1] > .04) else lin(col) for i in range(n + 2)], ao=0, **RAW)
        e = O - U * .345 * L + W * .045 * L; m = O - U * .475 * L
        [mput(p.mesh([(rr * math.cos(t), rr * math.sin(t), 0) for t in np.linspace(0, 2 * math.pi, 9)[:-1]], [tuple(range(8))], ICE, cc, ao=0, **RAW), frame(e + Vector((0, s_ * oo, 0)), (-s_, 0, 0), Z)) for rr, oo, cc in ((.042, .024, '#08202e'), (.034, .027, '#ffffff'), (.013, .030, '#06121c'))]; p.nails([m + Vector((0, s_ * .016, 0))], r=.020, normal=(0, s_, 0), mat=ICE, color='#7c2f3a')
    # the saw, left standing against the +Z side
    T = Matrix.Translation((.56, -.418, .02)) @ Matrix.Rotation(math.radians(-9), 4, 'X') @ Matrix.Rotation(math.radians(11), 4, 'Y'); T = Matrix.Translation((.50, -.435, .02)) @ Matrix.Rotation(math.radians(11), 4, 'Y')
    n = 13; q = []
    for i in range(n + 1):
        z = .02 + .80 * i / n; q.append((.055 + .055 * i / n + (.030 if i % 2 else 0), z))
    prof = [(-.045, .02)] + q + [(-.045 - .02, .82)]
    V = [T @ Vector((x, y, z)) for y in (-.008, .008) for x, z in prof]; m = len(prof); F = [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(i, i + m, (i + 1) % m + m, (i + 1) % m) for i in range(m)]
    ob = p.mesh(V, F, 'srf_metal', '#c3cedb', smooth=20, wear=0, dirt=0, vary=.1); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    mput(p.cyl(.016, .20, 'srf_metal', '#9aa6b5', at=(.02, 0, .90), seg=6, **RAW), T); mput(p.cyl(.026, .30, 'srf_metal', '#d8452e', at=(.02, 0, 1.00), rot=(0, 90, 0), seg=7, **RAW), T)
    p.snow_cap(B, depth=.085, overhang=.28, bridge=1.2, tris=330); p.snow_drift(B, height=.09, reach=.13, tris=120)
    for w, x, z, h in ((1.96, 0, .29, .60), (1.76, -.10, .72, .44)):      # dark ice behind the joints: cover you cannot see through
        p.box((w, .30, h), ICE, '#0a2f4c', at=(x, 0, z), bevel=0, **RAW)
    check_box(p, [(-1.05, 1.05, -.45, .45, 0, 1.1)], .06, 'ice'); p.finish(ao_reach=.45)


# ================================================================ pressure ridges
def clipped(p, x, z, w, h, roll, x0, x1, z0, top, slope=0.0, rough=.08):
    q = [(x + a, z + b) for a, b in broken(p, w, h, roll, rough)]
    for a, b, c in ((-1, 0, -x0), (1, 0, x1), (0, -1, -z0), (-slope, 1, top - slope * x)):
        q = clip(q, a, b, c)
    return q


def sf_ridge_tall():
    p = Prop('sf_ridge_tall', kind='repeat', seed=19); r = p.rnd; S = []; fr = lambda v: .62 * float(sm(.9, 2.0, v.z)) + .25 * nz(v, 1.6, 4)
    rows = {-1: ((-1.95, 1.0, 1.9, 2.6, 24, .02), (1.75, .95, 1.7, 2.7, -30, .05), (-.75, .85, 1.35, 2.7, 34, -.06), (.62, .95, 1.55, 2.5, 13, .03), (2.25, .55, 1.0, 1.7, 16, -.05), (-2.35, .35, .9, 1.4, -28, -.09), (-.02, .30, 1.2, 1.1, -34, -.09)),
            1: ((-1.7, .95, 2.1, 2.6, -20, .04), (.25, .95, 1.6, 2.7, -38, -.03), (1.55, .95, 1.8, 2.6, 18, .03), (-.75, .75, 1.1, 2.3, 27, -.07), (2.2, .5, 1.1, 1.5, -24, -.09), (-2.2, .4, 1.1, 1.2, 30, -.09))}
    for s_, L in rows.items():
        for i, (x, z, w, h, roll, y) in enumerate(L):
            q = clipped(p, x, z, w, h, roll, -2.47, 2.47, -.08, 1.90 + r.uniform(-.05, .04), r.uniform(-.05, .05)); th = .26
            M = Matrix.Rotation(math.radians(0 if s_ < 0 else 180), 4, 'Z') @ Matrix.Translation((0, -.33 + y * .9, 0)) @ Matrix.Rotation(math.radians(r.uniform(-3, 3)), 4, 'X')
            S.append(plate(p, q, th, M, frost=fr, clamp=((-2.5, 2.5), (-.5, .5), (-.1, 1.96)), core=.60))
    for s_ in (-1, 1):                                # sawn-off looking ends that meet a neighbour squarely
        q = clipped(p, 0, .9, 1.2, 2.6, 14 * s_, -.47, .47, -.08, 1.88); M = Matrix.Rotation(math.radians(90 * s_), 4, 'Z') @ Matrix.Translation((0, -2.36, 0)); S.append(plate(p, q, .22, M, frost=fr, clamp=((-2.5, 2.5), (-.5, .5), (-.1, 1.96))))
    core = p.box((4.8, .56, 1.86), ICE, '#3fa3c4', at=(0, 0, .90), bevel=0, wonky=.03, dirt=0, wear=0); S.append(core)
    p.snow_cap(S, depth=.12, overhang=.42, angle=62, bridge=2.0, bank=.5, tris=330)
    p.snow_lumps([(x, y, -.05, rx, .20, h) for x, y, rx, h in ((-2.0, -.36, .55, .36), (-.9, -.38, .65, .22), (.4, -.36, .6, .30), (1.7, -.37, .8, .24), (-1.6, .37, .8, .24), (.0, .36, .6, .34), (1.2, .38, .7, .20), (2.1, .36, .5, .32))] + [(2.40, 0, -.05, .16, .42, .22), (-2.40, 0, -.05, .16, .42, .22)], blend=.14, rough=.02, tris=200)
    check_box(p, [(-2.5, 2.5, -.5, .5, 0, 2.05)], .1, 'ridge')
    V, T_ = _tris(p.parts); t = BVHTree.FromPolygons(V.tolist(), T_.tolist(), all_triangles=True); sky = []
    for x in np.linspace(-2.45, 2.45, 50):            # skyline as a player sees it: the highest thing anywhere across the depth
        sky.append(max([(t.ray_cast(Vector((x, y, 4)), Vector((0, 0, -1)))[0] or Vector((0, 0, 0))).z for y in np.linspace(-.4, .4, 9)]))
    print(f'RIDGE skyline {min(sky):.2f} .. {max(sky):.2f}')
    p.finish(ao_reach=.7)


def sf_ridge_giant():
    p = Prop('sf_ridge_giant', kind='repeat', seed=41); r = p.rnd; S = []; fr = lambda v: .55 * float(sm(1.4, 4.2, v.z)) + .28 * nz(v, .7, 4) + .05
    #        x     y     z    w    h    t    roll lean yaw
    for x, y, z, w, h, t, roll, lean, yaw in ((-2.5, .55, 1.75, 2.7, 6.2, .75, 17, 12, 8), (-.6, .95, 1.1, 2.8, 5.3, .7, -20, 20, -12), (1.4, .45, 1.0, 2.5, 5.0, .65, 24, 10, 14), (3.6, .8, .7, 2.9, 4.2, .7, -16, 22, -8), (5.4, .5, .2, 2.4, 3.2, .6, 22, 16, 18), (-4.6, .7, .55, 2.6, 4.4, .7, -14, 16, -14), (-5.9, .3, .0, 2.0, 2.8, .6, 26, 12, 10),
                                              (-3.6, -.7, .1, 2.6, 2.6, .5, 52, 40, 20), (.3, -.75, .1, 2.5, 2.4, .5, -48, 44, -16), (2.7, -.8, .0, 2.3, 2.2, .5, 38, 38, 12)):
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(-lean), 4, 'X'); S.append(plate(p, broken(p, w, h, roll, .13), t, M, b=.12, core=.58, frost=fr, clamp=((-6.5, 6.5), (-2.25, 2.25), (-.8, 4.7)), smooth=20, back=y > .6))
    core = [p.box((w, 1.3, h), ICE, '#1c5f8c', at=(x, 1.42, z), rot=(0, a, 0), bevel=0, wonky=.3, wear=0, dirt=0) for x, w, h, z, a in ((-3.6, 4.4, 3.0, .55, 6), (.4, 4.2, 3.0, .5, -5), (4.0, 3.2, 2.2, .3, 5))]
    nx, ny = 22, 8; G = []                            # wind-carved ramps, sharp crested, running up into the cracks
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            u, v = i / nx * 2 - 1, j / ny; x = u * 6.45 * (1 - .06 * (1 - v)); y = -2.25 + 3.4 * v; g = .5 + .5 * math.sin(x * 1.05 + 1.0 + 1.2 * nz((x * .3, v, 0), 1, 2)); e = max(0, 1 - abs(u) ** 5)
            h = (.35 + 2.1 * g ** 1.6 + .40 * nz((x * .6, y * .6, 0), 1, 7)) * v ** 1.3 * e; row.append(Vector((x, y, .12 + h if j else -.8)))
        G.append(row)
    as_snow(p, sheet(p, G, SNOW, out=(0, -.2, 1)))
    G = [[Vector((x, y, z + .25 * nz((x, y, 0), .7, 3))) for x in np.linspace(-6.0, 6.0, 9)] for y, z in ((.9, .9), (1.7, .4), (2.25, -.8))]; as_snow(p, sheet(p, G, SNOW, out=(0, .3, 1)))
    p.snow_cap(S, depth=.30, overhang=.4, angle=60, bridge=.3, bank=.5, zmin=1.0, tris=236)
    # a marker flag on bamboo: somebody claimed this, then the wind did
    b = Vector((-1.35, .35, 3.0)); q = [b, b + Vector((.10, 0, .9)), b + Vector((.32, 0, 1.66))]; q[2].z = 4.66; p.tube(q, [.045, .038, .025], WOOD, '#dcc07c', seg=4, caps=False, **RAW)
    pts = [(0, 0), (.38, .05), (.72, -.04), (1.10, .03), (.86, .14), (1.02, .24), (.74, .30), (.90, .42), (.48, .47), (.30, .55), (0, .56)]; f0 = [q[2] + Vector((-.01 + a, .06 * math.sin(a * 6), -.06 - z - .10 * a)) for a, z in pts]; n = len(pts)
    tri = [(0, 10, 9), (0, 9, 1), (1, 9, 8), (1, 8, 2), (2, 8, 6), (8, 7, 6), (2, 6, 4), (6, 5, 4), (2, 4, 3)]; V = f0 + [v + Vector((0, .012, 0)) for v in f0]; F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).y < 0 else f[::-1] for f in tri]; p.mesh(V, F + [tuple(n + i for i in f[::-1]) for f in F], WOOD, '#e2452f', smooth=60, ao=.2, **RAW)
    p.bend(p.parts, lambda v: Vector((v.x, max(-2.25, min(2.25, v.y)), max(-.8, v.z))))
    p.finish(ao_reach=1.6)


# ================================================================ duckboards
def sf_planks():
    p = Prop('sf_planks', kind='repeat', seed=33); r = p.rnd; TOP = .040

    def plank(x, w, y0, y1, col, top=TOP, cut0=0.0, cut1=0.0, n=4, yaw=0.0):
        """Only what a boot can see: top, chamfers, sides. cut: how far one corner of the end is broken back."""
        t = [0, .012]; rows, C = [], []; ys = np.linspace(0, 1, n + 1); base = lin(col) * r.uniform(.88, 1.14)
        for k, (dx, dz) in enumerate(((-1, -.12), (-1, -.012), (-.90, 0), (.90, 0), (1, -.012), (1, -.12))):
            row, cc = [], []
            for v in ys:
                a, b = y0 + cut0 * (.5 - dx * .5), y1 - cut1 * (.5 + dx * .5); y = a + (b - a) * v; z = top + dz + .003 * nz((x * 3, y * 1.4, 0), 1, 2) * (k in (2, 3)); row.append(Vector((x + dx * w / 2 + yaw * y, y, min(TOP, z))))
                g = nz((x * 5, y * 2.1, dx), 1, 4); c = base * (1 + .22 * g) * (.35 if k in (0, 5) else .72 if k in (1, 4) else 1.0); f = float(np.clip(nz((x * 2, y * 1.1, 3), 1, 7) * 1.5 - .15, 0, .45)); e = float(sm(.12, 0, min(v, 1 - v))) * .25; cc.append(c + (lin('#dfeaf7') - c) * max(f, e))
            rows.append(row); C.append(cc)
        ob = sheet(p, rows, PLANK, C, out=(0, 0, 1), smooth=25, vary=0, ao=.5)
        for v in (0, n):                              # end grain, pale
            q = [rows[k][v] for k in range(6)]; F = tuple(range(6)); s_ = -1 if v == 0 else 1; F = F if (q[1] - q[0]).cross(q[3] - q[0]).y * s_ > 0 else F[::-1]; p.mesh(q, [F], PLANK, mix(col, '#e8cfa4', .5), vary=.1, **RAW)
        return ob
    G1, G2, G3 = '#a08a74', '#8f7a66', '#b19a80'
    plank(-.408, .172, -1.49, 1.47, G1, cut0=.03); plank(-.206, .178, -1.45, 1.50, G3, cut1=.05); plank(.204, .180, -1.50, 1.46, G2, cut1=-.04); plank(.410, .168, -1.44, 1.49, G1, cut0=-.05, yaw=.004)
    # the split one: two halves that no longer agree
    plank(-.046, .086, -1.47, .15, G2, cut1=.32, n=3); plank(.050, .088, -1.47, .38, G3, top=.036, cut1=-.28, n=3)
    # the other half of it was a crate side once
    M = plank(.0, .186, .47, 1.49, '#e0b06c', n=3)
    lettering(p, 'THIS WAY UP', .082, lambda x, y: Vector((-y + .0, .98 + x, TOP + .0015)), PLANK, '#8c2f22', font='arialbd', ao=0, vary=0)
    for y in (-1.12, 0, 1.12):
        for s_ in (-1, 1):
            q = Vector((s_ * .497, y, -.02)); board(p, q - Vector((s_ * .03, 0, 0)), (0, s_, 0), Z, .15, .10, .03, '#7a6350', mat=PLANK, dirt=0)
        for x in (-.408, -.206, .204, .41):
            p.mesh([Vector((x + a, y + b + r.uniform(-.01, .01), TOP + .0012)) for a, b in ((-.013, -.013), (.013, -.013), (.013, .013), (-.013, .013))], [(0, 1, 2, 3)], PLANK, '#3b3f47', ao=0, **RAW)
    # snow trodden into the gaps, and a wedge at each end
    for x, y0, y1, w in ((-.307, -1.3, -.35, .03), (-.307, .3, 1.35, .034), (-.112, -.7, .2, .026), (.107, -1.35, -.5, .024), (.307, -.9, .3, .034), (.307, .7, 1.4, .028), (.02, .16, .47, .13)):
        n = 4; G = [[Vector((x + a * w * (.35 + .65 * math.sin(math.pi * (i + .3) / (n + .6))), y0 + (y1 - y0) * i / n, z)) for i in range(n + 1)] for a, z in ((-1, .012), (0, .037), (1, .012))]; as_snow(p, sheet(p, G, SNOW, out=(0, 0, 1)))
    V, _ = _tris(p.parts); print(f'PLANKS top {V[:, 2].max():.4f}, bottom {V[:, 2].min():.3f}'); p.finish(ao_reach=.15)


# ================================================================ the dog
def sf_sled_dog():
    p = Prop('sf_sled_dog', kind='repeat', seed=12); r = p.rnd; GREY, CREAM_, MASK, DARK = lin('#aeb4be'), lin('#fff6e4'), lin('#5a5d69'), lin('#8b909c')
    # nose at the front left, tail coming round from the right to cover it
    spine = [(-.205, -.045, .165), (-.225, .045, .185), (-.13, .115, .195), (.02, .135, .195), (.15, .09, .190), (.215, .0, .185)]
    head = Vector((-.105, -.105, .228)); nose = Vector((.066, -.168, .158))
    tail = [(.235, -.07, .13), (.195, -.150, .105), (.105, -.200, .095), (-.01, -.215, .090)]
    L = [(spine[i], spine[i + 1], a, b) for i, (a, b) in enumerate(((.105, .115), (.115, .118), (.118, .120), (.120, .124), (.124, .118)))]
    L += [(.185, -.045, .155, .115, .125, .135), (-.205, -.055, .12, .095, .100, .115), (0, .01, .13, .20, .14, .13), ((-.215, -.09, .085), (-.05, -.175, .055), .055, .042), ((.17, -.13, .07), (.02, -.205, .045), .050, .038)]
    body = L + [((-.20, -.05, .20), head, .088, .080)]

    def flow(q):                                      # which way the fur lies: along the curl, nose to tail
        a = math.atan2(q[1] / .7, q[0]); return Vector((math.sin(a), -math.cos(a) * .8, -.35)).normalized()

    def tufts(q):                                     # big soft clumps, combed along the body
        f = flow(q); t = Vector(q).dot(f); s = Vector(q) - f * t; a = nz((s.x * 16 + 3, s.y * 16, s.z * 16 + t * 5), 1, 3); return .013 * a + .006 * nz((s.x * 34, s.y * 34, s.z * 34 + t * 9), 1, 8)

    def coat(q, n, c):
        k = float(sm(.10, .21, q.z + .05 * nz(q, 9, 2))); return (CREAM_ + (GREY * (1 + .25 * nz(q, 12, 5)) - CREAM_) * k)
    p1 = sculpt(p, body, 'srfw_fur', WHITE, 330, blend=.045, disp=tufts, cells=64, fn=coat, floor=-.01, vary=.03, ao=.8)

    d = (nose - head).normalized(); side = Z.cross(d).normalized()
    def face(q, n, c):
        v = q - head; f = v.dot(d); s = abs(v.dot(side)); u = v.z + f * .45
        if f > .095 or u < .012: return CREAM_
        return CREAM_ if s < .014 and f > .02 else MASK if f > .035 else GREY * .85
    sculpt(p, [(*head, .098, .096, .090), (head + d * .05, nose - d * .012, .060, .040), (*(head + side * .066 - Z * .022), .046, .055, .048), (*(head - side * .066 - Z * .022), .046, .055, .048)], 'srfw_fur', WHITE, 210, blend=.03, disp=lambda q: .3 * tufts(q), cells=52, fn=face, vary=.03, ao=.8)
    p.blob(.024, 'srfw_leather', '#24222a', at=nose + d * .022 + Z * .016, scale=(1, 1, .8), sub=1, amp=0, **RAW)
    for s_ in (-1, 1):                                # eyes shut, and he means it
        e = head + d * .080 + side * s_ * .052 + Z * .030; p.tube([e - d * .024 + Z * .010 + side * s_ * .010, e - Z * .006 + side * s_ * .010, e + d * .026 - Z * .004 - side * s_ * .006], .0070, 'srfw_leather', '#15141a', seg=4, **RAW)
    # ears: one still on duty
    for s_, up, tip in ((1, 1.0, Vector((0, 0, .115))), (-1, .5, Vector((0, 0, .050)))):
        b = head - d * .012 + side * s_ * .054 + Z * .066; w = .042; V = [b - d * w * .9 - Z * .01, b + d * w + side * s_ * .008 - Z * .012, b + side * s_ * .034 - Z * .02, b + tip * 1.0 + side * s_ * .012] if s_ > 0 else [b - d * w - Z * .01, b + d * w * .8 - Z * .01, b + side * s_ * .03 - Z * .02, b + tip + side * s_ * .012]
        ob = p.mesh(V, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], 'srfw_fur', WHITE, tint=[MASK, MASK, MASK, DARK], smooth=50, **RAW); bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
        V = [V[0].lerp(V[1], .2) + d * .004 + Z * .008, V[1] + d * .003 + Z * .006, V[3] - Z * .022 + d * .004]; f = (0, 1, 2) if (V[1] - V[0]).cross(V[2] - V[0]).dot(d + side * -.4 * s_) > 0 else (0, 2, 1); p.mesh([v + d * .006 for v in V], [f], 'srfw_fur', '#e8b3a0', **RAW)
        if s_ < 0:                                    # and one off: folded over
            q = b + tip + side * s_ * .012; V = [q - d * .026, q + d * .026, q + side * s_ * .045 + d * .012 - Z * .040]; p.mesh(V + [v - Z * .004 for v in V], [(0, 1, 2), (3, 5, 4)], 'srfw_fur', '#565a66', smooth=60, **RAW); ob = p.parts[-1]; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    # tail over the nose
    sculpt(p, [(tail[0], tail[1], .062, .072), (tail[1], tail[2], .072, .066), (tail[2], tail[3], .066, .034)], 'srfw_fur', WHITE, 170, blend=.03, disp=lambda q: 1.5 * tufts(q), cells=56, fn=lambda q, n, c: (GREY + (CREAM_ - GREY) * float(sm(.15, .02, q.x + .03 * nz(q, 20, 3)))) * (1 + .1 * nz(q, 20, 1)), floor=-.01, vary=.03, ao=.8)
    # loose locks along back, haunch and tail tip break the outline
    T = BVHTree.FromPolygons(*[a.tolist() for a in _tris([p1])], all_triangles=True); V, F, C = [], [], []
    for i in range(28):
        a = r.uniform(-.5, 3.6); q0 = Vector((.42 * math.cos(a), .32 * math.sin(a), r.uniform(.12, .42))); h = T.ray_cast(q0, (Vector((.1 * math.cos(a), .06 * math.sin(a), .17)) - q0).normalized())
        if h[0] is None: continue
        q, n = h[0], h[1]; f = flow(q); f = (f - n * f.dot(n)).normalized(); s = n.cross(f); w, l = r.uniform(.014, .022), r.uniform(.05, .08); k = len(V); V += [q - s * w - n * .004, q + s * w - n * .004, q + n * .014 + f * l * .35, q + f * l + n * .010]; c = coat(q, n, 0); C += [c * .85, c * .85, c * 1.12, c * 1.2]; F += [(k, k + 1, k + 2), (k + 1, k + 3, k + 2), (k + 3, k, k + 2)]
    p.mesh(V, F, 'srfw_fur', WHITE, tint=C, smooth=60, ao=.4, vary=.03, **RAW)
    # harness: worn leather, a brass ring, snow on top of all of it
    def strap(pts, w=.018):
        G = [[], []]
        for i, q in enumerate(pts):
            h = T.find_nearest(Vector(q)); t = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized(); s = h[1].cross(t).normalized()
            for g, k in zip(G, (-1, 1)): g.append(h[0] + h[1] * .010 + s * w * k)
        N = T.find_nearest(Vector(pts[len(pts) // 2]))[1]; return sheet(p, G, 'srfw_leather', color='#b5482f', out=N, smooth=60, ao=.4)
    strap([(-.33, -.03, .10), (-.33, .02, .22), (-.25, .05, .33), (-.14, .03, .33), (-.10, .0, .28)]); strap([(-.25, .06, .32), (-.12, .13, .33), (.02, .15, .34), (.14, .10, .33)], .014); strap([(.06, .28, .10), (.05, .26, .24), (.04, .16, .34), (.03, .05, .31)])
    h = T.find_nearest(Vector((.04, .155, .36))); mput(p.lathe([(.019, -.005), (.025, 0), (.019, .005), (.014, 0), (.019, -.005)], 'srfw_leather', '#f0b94e', seg=8, smooth=60, **RAW), frame(h[0] + h[1] * .016, h[1].orthogonal(), h[1].cross(h[1].orthogonal())))
    p.snow_cap([p1], depth=.026, overhang=.2, angle=34, patchy=.30, zmin=.27, tris=80, res=1.2, under=[o for o in p.parts if o is not p1])
    p.snow_lumps([(.325 * math.cos(a), .205 * math.sin(a), -.012, .085, .070, .055 + .018 * math.sin(a * 3 + 1)) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], blend=.05, rough=.008, tris=170, floor=-.03)
    check_box(p, [(-.40, .40, -.26, .26, 0, .36)], .02, 'dog'); p.finish(ao_reach=.16, dirt_height=.02)
