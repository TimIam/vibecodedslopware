"""Black Ice props, part 1: truck, shacks, ice blocks, edge ridge, Ember's sledge, fishing hole, bench, far cabin.
Every prop is one function; tools/art/props/<name>.py calls it. Build: node tools/art/make.mjs <name> --mood aurora
Blender axes: Z up, front -Y (the game's +Z)."""
from kit import *

ICE_DEEP, ICE_MID, ICE_RIM = '#3aa8bf', '#92dbe7', '#f6fdff'
WHITE = '#ffffff'


# ---------------------------------------------------------------- shared tools
def tint(ob, c):
    """Give a part its own linear multiplier; glow_ffffff takes its colour from here, so all lamps share a material."""
    c = lin(c) if isinstance(c, str) else np.asarray(c, float)
    n = len(ob.data.vertices)
    at = ob.data.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.tile([*c, 1.0], n).astype(np.float32))
    return ob


def ico(p, r, mat, color, at, sub=1, scale=(1, 1, 1), **kw):
    return p.blob(r, mat, color, at=at, scale=scale, sub=sub, amp=0, **kw)


def slab(p, w, h, t, at, rot=(0, 0, 0), shape='tooth', deep=ICE_DEEP, mid=ICE_MID, rim=ICE_RIM, back=True, frost=0.0, seg=1, rough=1.0):
    """A broken plate of lake ice standing on its lower edge: dark in the core, white where it broke.
    rot (x, y, z) degrees; frost 0..1 whitens the upper part."""
    r = p.rnd; j = lambda a: r.uniform(-a, a) * rough
    if shape == 'tooth':
        out = [(-w * .5, 0), (w * .5, 0), (w * (.52 + j(.05)), h * (.42 + j(.1))), (w * (.40 + j(.08)), h * (.80 + j(.08))), (w * (.12 + j(.16)), h),
               (-w * (.20 + j(.08)), h * (.90 + j(.06))), (-w * (.46 + j(.05)), h * (.66 + j(.12)))]
    else:       # 'plate': squarer, a level top edge
        out = [(-w * .5, 0), (w * .5, 0), (w * (.51 + j(.03)), h * (.5 + j(.1))), (w * (.47 + j(.03)), h * (.93 + j(.03))), (w * (.1 + j(.1)), h * (.985 + j(.015))),
               (-w * (.44 + j(.04)), h * (.95 + j(.04))), (-w * (.52 + j(.03)), h * (.45 + j(.1)))]
    n = len(out); cx = sum(q[0] for q in out) / n; cz = h * .45
    V, F, C = [], [], []
    ldeep, lmid, lrim = lin(deep), lin(mid), lin(rim)
    b = min(.065, t * .28, w * .1)

    def ring(k, y, c, sink=0):
        s = len(V)
        for x, z in out:
            dx, dz = x - cx, z - cz; L = math.hypot(dx, dz)
            q = k if k <= 1 else 1
            V.append((cx + dx * q - (dx / L * sink), y + (j(.012) if k < 1 else 0), max(0, cz + dz * q - (dz / L * sink))))
            f = frost * float(sm(.35, 1.0, z * q / h)); C.append(c + (lrim - c) * f)
        return s

    def join(a, b_):
        for i in range(n):
            k = (i + 1) % n; F.append((a + i, a + k, b_ + k, b_ + i))
    y0, y1 = -t / 2, t / 2
    f0 = ring(1, y0, lrim * .92, b); f1 = ring(1, y0 + b, lmid + (lrim - lmid) * .35); f2 = ring(1, y1 - b, lmid + (lrim - lmid) * .25); f3 = ring(1, y1, lrim * .92, b)
    join(f0, f1) if False else None
    # front face looks along -Y: listed so that the normals point outward
    f4 = ring(.76, y0 + t * .02, lmid); f5 = ring(.42, y0 + t * .05, ldeep); V.append((cx + j(.1) * w, y0 + t * .05, cz + j(.1) * h)); C.append(ldeep * .8); mid0 = len(V) - 1
    for a, c in ((f1, f0), (f0, f4), (f4, f5)):
        join(a, c)
    for i in range(n):
        F.append((f5 + i, f5 + (i + 1) % n, mid0))
    join(f2, f1)
    join(f3, f2)
    if back:
        g4 = ring(.7, y1 - t * .03, lmid + (ldeep - lmid) * .4); join(g4, f3); V.append((cx, y1 - t * .03, cz)); C.append(ldeep)
        for i in range(n):
            F.append((g4 + (i + 1) % n, g4 + i, len(V) - 1))
    else:
        F.append(tuple(f3 + i for i in range(n))[::-1])
    ob = p.mesh(V, F, 'srfw_ice', WHITE, tint=C, smooth=28, wear=0, dirt=0, vary=.10, ao=.55)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return p.place(ob, at, rot)


def split(p, V, F, mat, color, uv, tint, **kw):
    """p.mesh for faces that keep their own vertices: colours may jump from face to face, nothing is welded."""
    ob = p.mesh(V, F, mat, color, tint=tint, **kw)
    ob.data.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(uv, np.float32).ravel())
    return ob


def chunk(p, s, at, rot=(0, 0, 0), color=ICE_MID, **kw):
    """A knocked-off lump of ice."""
    return p.box(s, 'srfw_ice', color, at=at, rot=rot, bevel=0, wonky=min(s) * .11, wear=.9, dirt=0, vary=.15, ao=.8, **kw)


def rope(p, pts, r=.016, mat='srf_paint', color='#c9ab74', seg=5, **kw):
    return p.tube(pts, r, mat, color, seg=seg, caps=False, wear=0, dirt=0, **kw)


def grid(p, nx, ny, fn, mat, color, two=False, **kw):
    """Cloth: fn(u, v) -> (x, y, z), u and v in 0..1. Faces look towards +Z when u runs along +X and v along +Y."""
    V = [fn(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
    F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    if two:
        F += [f[::-1] for f in F]
    L = (Vector(V[nx]) - Vector(V[0])).length, (Vector(V[-1]) - Vector(V[nx])).length
    kw.setdefault('smooth', 70)
    ob = _grid_mesh(p, V, F, mat, color, **kw)
    return ob


def _grid_mesh(p, V, F, mat, color, **kw):
    return p.mesh(V, F, mat, color, **kw)


# ================================================================ the truck
def bi_truck():
    p = Prop('bi_truck', kind='hero', seed=5)
    r = p.rnd
    a = p.sculta()
    MUST, CREAM, RUST = lin('#f0a838'), lin('#efe2be'), lin('#7a3a1c')
    # rounder bodywork than flat chamfers
    for k, w, s in (('cab', .10, 2), ('hood', .11, 2), ('wingl', .16, 2), ('wingr', .16, 2), ('roof', .055, 2), ('fenderl', .06, 1), ('fenderr', .06, 1), ('bumper', .035, 2)):
        p.bevel(a[k], w, s, 40)
    p.tess([a['cab'], a['gate']], .5)
    p.tess(a['bumper'], .5)
    p.bend(a['bumper'], lambda v: v + Vector((-.10 * max(0, v.y - .2) ** 1.6 * 1.6, 0, -.30 * max(0, v.y - .1) ** 1.7 + .02 * math.sin(v.y * 9))))
    # a dent in the tailgate: something parked here before
    for k in ('gate', 'gatepanel'):
        p.bend(a[k], lambda v: v + Vector((-.045 * math.exp(-((v.y + .42) ** 2 + (v.z - .82) ** 2) / .03), 0, 0)))

    def rusty(pos, n, c):
        # local frame is gone by now, so rust follows the wheel arch and the sills through noise and height above the ice
        d = math.hypot(pos[0] - WX, pos[2] - WZ)
        q = max(0, 1 - abs(d - .47) / .20) * .95 + max(0, .30 - abs(nz(pos, 1.7, 3))) * .5
        q = q * (.55 + .8 * nz(pos, 6, 9)) + max(0, nz(pos, 3.1, 21) - .28) * 2.2
        q = min(1, max(0, q)); sh = c.max() / max(1e-6, max(MUST.max(), CREAM.max()))
        return c + (RUST * (.5 + 1.0 * min(1, sh * 1.1)) - c) * q
    body = [a[k] for k in a if a[k]['mat'] == 'srf_paint']
    for o in body:                       # night eats yellow: paint it brighter than it should be
        if abs(o['col'][2] - .17) < .02 and o['col'][0] > .7:
            o['col'] = [.95, .67, .21]
    p.paint(body, wear=.45, dirt=0, vary=.05)
    for k in ('bed', 'fenderl', 'fenderr', 'cab', 'step1', 'step2', 'raill', 'railr', 'gate', 'wingl', 'wingr'):
        a[k]['mat'] = 'srf_paint'; p.paint(a[k], fn=rusty)
    for k in ('redl', 'redr'):
        tint(a[k], '#ff3322')
    tint(a['ambl'], '#ffa01e')
    ambr = p.copy(a['ambl'], (0, -1.86, 0))
    # frost creeping in from the corners of the windows
    p.tess(a['glassin'], .24)
    p.paint(a['glassin'], wear=0, dirt=0, vary=0, ao=.35, fn=lambda q, n, c: c + (lin('#bfe3ee') - c) * float(np.clip((nz(q, 5, 2) + .1) * 1.3 + .25 * nz(q, 16, 5), 0, .75)))
    # rear wheels, hanging off a tired axle
    for s in (1, -1):
        prof = [(.17, -.10), (.30, -.13), (.385, -.12), (.42, -.07), (.42, .07), (.385, .12), (.30, .13), (.27, .10), (.235, .095), (.22, .06)]
        t = p.lathe(prof, 'srf_paint', '#34343a', at=(-1.12, .90 * s, .35), rot=(-90 * s, 0, 0), seg=17, wear=.25, dirt=0, smooth=40); a['tire%d' % s] = t
        h = p.lathe([(.23, .05), (.17, .075), (.14, .045), (.085, .05), (.07, .10), (.0005, .115)], 'srf_paint', '#e6d9b4', at=(-1.12, .90 * s, .35), rot=(-90 * s, 0, 0), seg=12, wear=.5, dirt=0); a['hub%d' % s] = h
        a['nut%d' % s] = p.nails([(-1.12 + .11 * math.cos(q * 1.2566), (.90 + .052) * s, .35 + .11 * math.sin(q * 1.2566)) for q in range(5)], r=.018, normal=(0, s, 0), mat='srf_paint', color='#777d84')
    TIP = Matrix.Translation((3.30, 0, .93)) @ Matrix.Rotation(math.radians(-22), 4, 'Y')
    w = TIP @ Vector((-1.12, 0, .56)); WX, WZ = w.x, w.z
    truck = list(p.parts)
    for o in truck:
        o.matrix_world = TIP @ o.matrix_world; o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    T = lambda x, y, z: TIP @ Vector((x, y, z))

    # fuzzy dice: slung out of the rear window on one string, so each team gets a die. They hang straight down; nothing else does.
    top = T(-2.24, 0, 1.56)
    rope(p, [top + Vector((.06, y, dz)) for y, dz in ((-.93, -.24), (-.925, -.03), (-.80, .02), (0, -.02), (.80, .02), (.925, -.03), (.93, -.20))], .009, color='#f3ead2', seg=4)
    for s, L, rot in ((-1, .30, (6, 10, 24)), (1, .26, (-5, 8, -31))):
        c = top + Vector((.06, .95 * s, -L))
        p.box((.17,) * 3, 'srf_paint', '#ff86aa', at=c, rot=rot, bevel=.04, segs=2, wear=.3, dirt=0, ao=.3)
        M = Euler([math.radians(q) for q in rot]).to_matrix()
        for nrm, dots in (((1, 0, 0), ((-.045, -.045), (0, 0), (.045, .045))), ((-1, 0, 0), ((-.045, -.045), (.045, .045))), ((0, s, 0), ((-.045, .045), (.045, -.045), (.045, .045), (-.045, -.045), (0, 0)))):
            nv = Vector(nrm); u = nv.orthogonal().normalized(); v = nv.cross(u)
            p.nails([c + M @ (nv * .087 + u * i + v * j) for i, j in dots], r=.019, normal=M @ nv, mat='srf_paint', color='#fff6e6')

    # ---- the load, level because he stacked it after the truck went in
    CR = ['#a9794a', '#8d6a49', '#b98a55']
    load = []

    def crate(cx, cy, cz, sx, sy, sz, rz, col):
        c = p.box((sx, sy, sz), 'srf_paint', mix(col, '#40291a', .45), at=(cx, cy, cz), rot=(0, 0, rz), bevel=.01, wear=.1, dirt=0); load.append(c)
        M = Matrix.Rotation(math.radians(rz), 3, 'Z'); at = lambda x, y, z: Vector((cx, cy, cz)) + M @ Vector((x, y, z))
        n = max(2, round(sz / .17))
        for s in (1, -1):
            for i in range(n):
                z = -sz / 2 + (i + .5) * sz / n
                load.append(p.box((sx + .03, .028, sz / n - .022), 'srf_paint', mix(col, '#d2a36a', r.random() * .4), at=at(0, s * (sy / 2 + .012), z), rot=(0, 0, rz), bevel=0, wear=0, dirt=0, vary=.16))
            for q in (1, -1):
                load.append(p.box((.075, .03, sz + .01), 'srf_paint', col, at=at(q * (sx / 2 - .02), s * (sy / 2 + .036), 0), rot=(0, 0, rz), bevel=.006, wear=.5, dirt=0, vary=.1))
    crate(1.98, -.40, 1.56, .70, .72, .62, 4, CR[0])
    crate(1.96, .44, 1.54, .68, .66, .62, -6, CR[1])
    # tarp over whatever is behind the cab
    def tarp(u, v):
        x = .78 + .84 * u; y = -1.0 + 2.0 * v; e = abs(y) / 1.0
        z = 1.84 - .05 * nz((x, y, 0), 2.2, 4) - .04 * math.sin(x * 9 + y * 3) * .6
        z -= .62 * float(sm(.70, 1.0, e)); z -= .16 * float(sm(.35, 0, u)) + .10 * float(sm(.8, 1, u))
        y = y * (1 - .06 * float(sm(.7, 1, e))) + .035 * math.sin(x * 16) * float(sm(.7, 1, e))
        return x, y, z + .03 * math.sin(x * 16 + 1) * float(sm(.8, 1, e))
    tp = grid(p, 9, 14, tarp, 'srf_paint', '#7d8a4c', wear=0, dirt=0, vary=.12, top='#93a05c')
    fill = p.box((.78, 1.44, .80), 'srf_paint', '#4d5636', at=(1.20, 0, 1.36), bevel=.05, dirt=0, wear=0)
    for x in (.98, 1.42):
        load.append(rope(p, [(x, y, tarp((x - .78) / .84, (y + 1) / 2)[2] + .012) for y in (-.985, -.86, -.72, -.4, 0, .4, .72, .86, .985)], .017, color='#d9bd84'))
    # a life ring, still tied on (Frost side) and a cool box with a snow shovel (Ember side)
    ring = p.lathe([(.20 + .075 * math.cos(t), .075 * math.sin(t)) for t in [math.pi * 2 * i / 6 - math.pi for i in range(7)]], 'srf_paint', '#ff7a35', at=(2.02, -.87, 1.68), rot=(80, 0, 4), seg=12, wear=.2, dirt=0, vary=.03, smooth=60)
    p.paint(ring, fn=lambda q, n, c: c if math.sin(math.atan2(q[2] - 1.68, q[0] - 2.02) * 4 + .6) > -.25 else lin('#f7f1e2') * (c.max() / lin('#ff7a35').max()))
    # (.. the ring is drawn twice, because both teams deserve to see it unused)
    r2 = p.copy(ring, (3.94, 0, 0), (0, 0, 180)); p.paint(r2, fn=lambda q, n, c: c if math.sin(math.atan2(q[2] - 1.68, q[0] - 1.92) * 4 + .6) > -.25 else lin('#f7f1e2') * (c.max() / lin('#ff7a35').max()))
    cool = p.box((.44, .60, .34), 'srf_paint', '#d8433a', at=(2.56, .28, 1.74), rot=(0, 0, 8), bevel=.03, segs=2, dirt=0)
    lid = p.box((.47, .63, .09), 'srf_paint', '#f2ede0', at=(2.56, .28, 1.92 - .01), rot=(0, 0, 8), bevel=.025, segs=2, dirt=0)
    bag = p.blob(.30, 'srf_paint', '#b99a68', at=(2.55, -.36, 1.68), scale=(.85, 1.15, .75), sub=2, amp=.14, dirt=0)
    load += [cool, lid, bag, tp]

    # ---- the hole it made: slabs all round the nose, faces to both teams
    S = []
    for s, row in ((-1, [(-2.93, .74, 1.72, 7), (-2.36, .86, 1.93, -5), (-1.72, .80, 1.78, 6), (-1.12, .86, 1.90, -7)]),
                   (1, [(-2.86, .80, 1.86, -6), (-2.22, .86, 1.75, 7), (-1.62, .84, 1.94, -4), (-1.04, .78, 1.74, 8)])):
        for i, (x, w_, h, roll) in enumerate(row):
            S.append(slab(p, w_, h + .15, r.uniform(.20, .27), (x, s * (.86 + .07 * (i % 2)), -.14), (-s * r.uniform(5, 10), roll, (0 if s < 0 else 180) + r.uniform(-14, 14)), frost=.55, back=False))
    for x, y, h, t in ((-2.95, 0, 1.86, 9), (-2.1, .05, 1.98, -8), (-1.12, .05, 1.96, -12)):
        S.append(slab(p, 1.55, h + .15, .26, (x, y, -.14), (0, 0, 90 + r.uniform(-12, 12)), shape='plate', frost=.5, back=False))
        p.bend(S[-1], lambda v, x=x, t=t: v + Vector((math.sin(math.radians(t)) * max(0, v.z), 0, 0)))
    def lit(q, n, c):                    # the headlight, still on, reaches the feet of the slabs
        d = (q[0] + 1.95) ** 2 * .8 + q[2] ** 2 * 1.3
        return c + np.array([.45, .85, .55]) * math.exp(-d / .28) * 1.1
    p.paint(S, fn=lit)
    for s, x, h in ((-1, -2.0, 1.86), (1, -1.92, 1.90)):      # closes the notch between the big ones
        S.append(slab(p, .95, h + .15, .22, (x, s * .60, -.14), (0, -3 * s, 0 if s < 0 else 180), shape='plate', frost=.55, back=False))
    S.append(p.box((1.75, 1.36, 1.78), 'srfw_ice', ICE_MID, at=(-2.22, 0, .87), bevel=0, dirt=0, wear=0))     # fills the pit in the middle
    # lower plates climbing over the bonnet towards the windscreen
    for x, y, z, w_, h, rot in ((-.72, -.55, .10, .95, 1.15, (4, 24, 8)), (-.70, .60, .05, .95, 1.25, (-4, 20, 172)), (-.52, 0, .5, 1.1, .75, (0, 0, 84))):
        S.append(slab(p, w_, h, .20, (x, y, z), rot, frost=.4))
    # ---- under the tail: rubble and packed snow, solid
    for x, y, w_, h, roll, s in ((.95, -.88, .9, .92, 8, -1), (2.62, -.86, .95, 1.12, -10, -1), (3.02, -.55, .6, .95, 6, -1), (.90, .88, .9, .86, -7, 1), (2.60, .86, 1.0, 1.02, 9, 1), (3.0, .5, .7, 1.05, -8, 1), (.20, -.90, .9, .60, -9, -1), (.18, .90, .95, .66, 7, 1)):
        S.append(slab(p, w_, h + .1, .22, (x, y, -.1), (-s * 9, roll, (0 if s < 0 else 180) + r.uniform(-18, 18)), frost=.35, back=False))
    S.append(slab(p, 1.6, 1.42, .24, (3.05, 0, -.1), (0, 0, 92), shape='plate', frost=.3)); p.bend(S[-1], lambda v: v + Vector((-.12 * v.z, 0, 0)))
    for i in range(12):
        s = -1 if i % 2 else 1; x = r.choice((r.uniform(-3.05, -.6), r.uniform(.1, 3.0))); q = r.uniform(.14, .30)
        chunk(p, (q * 1.3, q, q * .8), (x, s * r.uniform(.96, 1.04), q * .3), (r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 90)), color=mix(ICE_MID, ICE_RIM, r.random() * .6))
    # ---- collar: a refrozen puddle with the headlight still on underneath
    seg = 44; V, F, C = [(0, 0, .024)], [], [lin('#0f3040')]
    rings = [(.45, .026), (.72, .028), (.88, .022), (.97, .012), (1.0, -.03)]
    for k, (q, z) in enumerate(rings):
        for i in range(seg):
            t = 2 * math.pi * i / seg; cs, sn = math.cos(t), math.sin(t)
            sq = (abs(cs) ** 2.6 + abs(sn) ** 2.6) ** (-1 / 2.6); e = 1 - .055 * (1 + nz((cs * 2.2, sn * 2.2, 0), 1.2, 6)) * (q > .8)
            V.append((3.98 * q * sq * cs * e, 1.79 * q * sq * sn * e, z + (.004 * nz((cs * 9, sn * 9, k), 1, 2) if k < 4 else 0)))
            C.append(lin(mix(('#12384a', '#174a5e', '#2f7287', '#9fcfdc', '#d6eef5')[k], '#8cc4d3', max(0, nz((cs * 4, sn * 4, k * 2), 1.3, 12)) * (.15 + .1 * k))))
    F = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    for k in range(len(rings) - 1):
        F += [(1 + k * seg + i, 1 + (k + 1) * seg + i, 1 + (k + 1) * seg + (i + 1) % seg, 1 + k * seg + (i + 1) % seg) for i in range(seg)]
    p.mesh(V, F, 'srfw_ice', WHITE, tint=C, smooth=60, wear=0, dirt=0, vary=0, ao=.45)
    for s in (-1, 1):       # light coming up through the ice, brightest at the slabs, ragged at the rim
        V, F, C = [(-1.95, s * .85, .034)], [], [np.array([.40, .72, .50])]
        n = 14; K = ((.3, .62), (.52, .34), (.76, .13), (1.0, .0))
        for k, (q, f) in enumerate(K):
            for i in range(n + 1):
                t = math.pi * i / n; e = 1 + .16 * nz((math.cos(t) * 3, s * 3, 0), 1.3, 7)
                V.append((-1.95 - 1.0 * q * e * math.cos(t), s * (.85 + .72 * q * e * math.sin(t)), .034 - .0015 * k))
                g = f * (.75 + .6 * nz((math.cos(t) * 5, k, s), 2, 3)); C.append(np.array([.003, .016, .026]) + np.array([.42, .78, .55]) * max(0, g))
        F = [(0, 1 + i, 2 + i) for i in range(n)]
        for k in range(len(K) - 1):
            b0, b1 = 1 + k * (n + 1), 1 + (k + 1) * (n + 1); F += [(b0 + i, b1 + i, b1 + i + 1, b0 + i + 1) for i in range(n)]
        ob = p.mesh(V, F, 'glow_ffffff', WHITE, tint=C)
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for f in bm.faces:
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
        bm.to_mesh(ob.data); bm.free()
    # icicles off the bumper and the rails
    bx = lambda y, dx=0, dz=0: T(.15 + dx, y, .45 + dz)
    p.icicles(bx(-.85), bx(.35), n=9, length=.30, r=.026)
    p.icicles(bx(.4, 0, -.1), bx(.85, 0, -.2), n=3, length=.22, r=.022)
    for s in (1, -1):
        p.icicles(T(-.10, s * .82, .56), T(-.55, s * .82, .56), n=3, length=.2, r=.02)
    # ---- snow
    hard = [o for o in p.parts if not o.get('is_snow')]
    p.snow_lumps([(1.75, 0, .3, 1.05, .74, .78), (2.6, 0, .55, .62, .88, .72), (.9, 0, .3, .8, .9, .55), (1.2, -.9, -.12, 1.3, .55, .38), (2.5, .9, -.12, 1.0, .55, .40), (2.4, -.9, -.14, .9, .5, .36), (.8, .9, -.12, 1.2, .5, .38), (3.0, 0, -.1, .55, .95, .36),
                  (-1.35, 0, .4, .72, .80, 1.36), (-2.4, 0, .4, .80, .80, 1.42), (-2.9, -.9, -.1, .7, .4, .34), (-1.0, .9, -.1, .7, .4, .36), (-3.1, 0, -.1, .36, .9, .5), (-.4, -.9, -.12, .8, .5, .40), (-.4, .9, -.12, .8, .5, .42)], blend=.16, rough=.03, tris=720)
    p.snow_cap([a['roof'], a['drip']], depth=.10, overhang=.35, tris=280)
    p.snow_cap([a['hood'], a['wingl'], a['wingr'], a['hoodrib']], depth=.09, overhang=.2, angle=60, tris=160)
    p.snow_cap(load, depth=.10, overhang=.4, angle=48, tris=600)
    p.snow_cap([a['gatetop'], a['gate']], depth=.07, overhang=.4, tris=130)
    p.snow_cap([a['fenderl'], a['fenderr'], a['step1'], a['step2'], a['raill'], a['railr']], under=[tp], depth=.055, overhang=.3, angle=50, tris=300)
    p.snow_cap(S, under=[tp, a['bed'], a['cab'], a['roof'], a['gate']], depth=.12, overhang=.4, angle=60, tris=940)
    if os.environ.get('KIT_COUNT'):
        for o in p.parts: print('COUNT', p.tri_count([o]), o.name, o['mat'], [round(v, 2) for v in o['col']])
    p.finish()


# ================================================================ things the smaller props share
def face(p, mat, color, O, U, W, w, h, t, ch=.012, **kw):
    """A plank lying against a wall: front face and four chamfers, nothing behind (10 triangles).
    O = middle of the back, U = unit vector along w, W = along h; it stands out by t along U x W."""
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); N = U.cross(W)
    V = [O + U * (a * w / 2) + W * (b * h / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    j = lambda: p.rnd.uniform(-.004, .004)
    V += [O + U * (a * (w / 2 - ch) + j()) + W * (b * (h / 2 - ch) + j()) + N * (t + j()) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    F = [(4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
    uo = p.rnd.random() * 3
    uv = lambda q: ((q - O).dot(U) + uo, (q - O).dot(W) + uo * .7)
    kw.setdefault('smooth', 20)
    return p.mesh(V, F, mat, color, uv=[uv(V[i]) for f in F for i in f] if mat.startswith(('srf_', 'team_')) else None, **kw)


FISH = [(-.50, .0), (-.42, .10), (-.26, .19), (-.10, .22), (.0, .30), (.10, .20), (.24, .10), (.32, .055), (.50, .20), (.445, .0), (.50, -.20), (.32, -.055), (.24, -.10), (.06, -.21), (-.02, -.28), (-.12, -.21), (-.28, -.17), (-.43, -.08)]


def fish(p, mat, color, O, U, W, L, out=.004, tall=1.0, grow=0.0, **kw):
    """Flat fish, nose towards -U, L long."""
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); N = U.cross(W)
    g = 1 + grow
    P = [(x * g, y * g) for x, y in FISH]; n = len(P)
    V = [O + (U * x + W * y * tall) * L + N * out for x, y in P] + [O - U * (.12 * L) + N * out * 1.0, O + U * (.34 * L) + N * out]
    F = []
    for i in range(n):
        k = (i + 1) % n; c = n + (1 if 6 <= i <= 10 else 0); F.append((k, i, c))
    F += [(6, n, n + 1), (n, 11, n + 1)]
    F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).dot(N) > 0 else f[::-1] for f in F]
    uv = [((V[i] - O).dot(U), (V[i] - O).dot(W)) for f in F for i in f] if mat.startswith('srf_') else None
    return p.mesh(V, F, mat, color, uv=uv, wear=0, dirt=0, **kw)


def pane(p, O, U, W, w, h, color, out=.02, nu=4, nv=4, frost=.8):
    """A lit window with frost grown in from its corners."""
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); N = U.cross(W); V, C = [], []
    c = lin(color); cold = c * .10 + lin('#9fc4d6') * .10
    for j in range(nv + 1):
        for i in range(nu + 1):
            a, b = i / nu * 2 - 1, j / nv * 2 - 1
            q = O + U * (a * w / 2) + W * (b * h / 2) + N * out; V.append(q)
            e = float(sm(.95, 1.36, math.hypot(a, b * (1.0 if b < 0 else .85)) + .16 * nz(q, 6, 3))) * frost
            C.append((c * (.62 + .38 * (1 - .5 * (a * a + b * b))) + (cold - c) * e).clip(0, 1))
    F = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    return p.mesh(V, F, 'glow_ffffff', WHITE, tint=C)


def window(p, O, U, W, w, h, color, mat='srf_wood', frame='#efe0c2', bars=True, fw=.07, t=.055, **kw):
    out = [pane(p, O, U, W, w, h, color, out=.022, **kw)]
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); q = dict(wear=.5, dirt=0, vary=.12)
    for s in (1, -1):
        out.append(face(p, mat, frame, O + U * s * (w / 2 + fw * .4), W, -U, h + fw * 1.6, fw, t, **q))
        out.append(face(p, mat, frame, O + W * s * (h / 2 + fw * .4), U, W, w + fw * 1.7, fw, t + (.03 if s < 0 else .006), **q))
    if bars:
        out.append(face(p, mat, frame, O + (U.cross(W)) * .01, W, -U, h, .032, .03, ch=.006, **q)); out.append(face(p, mat, frame, O + (U.cross(W)) * .008, U, W, w, .032, .03, ch=.006, **q))
    return out


def corrugated(p, O, U, W, w, h, waves, amp, color, mat='srf_paint', **kw):
    """Wavy tin: ridges run along W."""
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); N = U.cross(W); n = waves * 2; V = []
    for b in (-1, 1):
        for i in range(n + 1):
            V.append(O + U * (w * (i / n - .5)) + W * (b * h / 2 + p.rnd.uniform(-.008, .008)) + N * (amp * (1 + (1 if i % 2 else -1))))
    F = [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)]
    uv = [((V[i] - O).dot(U), (V[i] - O).dot(W)) for f in F for i in f]
    return p.mesh(V, F, mat, color, uv=uv, smooth=50, wear=0, **kw)


SIDES = {'front': ((0, -1, 0), (1, 0, 0)), 'back': ((0, 1, 0), (-1, 0, 0)), 'right': ((1, 0, 0), (0, 1, 0)), 'left': ((-1, 0, 0), (0, -1, 0))}
Z = Vector((0, 0, 1))


def lamp_bulb(p, at, r, c):
    """A dozen triangles are plenty for something this bright."""
    x, y, z = at; q = r * .95; V = [(x, y, z - r * 1.25)] + [(x + q * math.cos(t * math.pi / 3), y + q * math.sin(t * math.pi / 3), z - r * .3 + r * .6 * (t % 2)) for t in range(6)] + [(x, y, z + r)]
    return p.mesh(V, [f for i in range(6) for f in ((0, 1 + (i + 1) % 6, 1 + i), (7, 1 + i, 1 + (i + 1) % 6))], 'glow_ffffff', WHITE, tint=[lin(c)] * 8, smooth=180)


# ================================================================ Ember's shack
def bi_shack_red():
    p = Prop('bi_shack_red', kind='prop', seed=11); r = p.rnd
    HX, HY, z0, eave, ridge = 1.36, 1.16, .16, 2.12, 2.36
    core = [(x * HX, y * HY, z) for z in (z0, eave) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(-HX, 0, ridge), (HX, 0, ridge)]
    p.mesh(core, [(3, 2, 1, 0), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 9, 5), (3, 0, 4, 8, 7)], 'srf_wood', '#8a4436', wear=0, dirt=.3)
    REDS = ['#f5745c', '#ea6450', '#fb8a70', '#e0604e', '#f5745c', '#ffa48c']; skids = []
    for y in (-.85, .85):
        skids.append(p.box((2.78, .20, .20), 'srf_wood', '#8a6a4e', at=(0, y, .08), bevel=.03, wear=.6))
    rows = 8; hh = (eave - z0) / rows
    for sd, (N, U) in SIDES.items():
        N, U = Vector(N), Vector(U); half, off = (HX, HY) if abs(N.y) else (HY, HX)
        for k in range(rows):
            z = z0 + (k + .5) * hh; cut = r.uniform(-.55, .55) * half if k % 2 or r.random() < .5 else None
            for a, b in (((-half, cut), (cut, half)) if cut is not None else ((-half, half),)):
                col = '#d2b08c' if r.random() < .10 else r.choice(REDS)
                face(p, 'srf_wood', col, N * off + U * ((a + b) / 2) + Z * (z + r.uniform(-.006, .006)), U, Z, b - a - .008, hh - .012, .04 + r.uniform(-.008, .006), wear=.6, dirt=.5, vary=.16)
        for s in (1, -1):       # corner posts
            face(p, 'srf_wood', '#f0dcc0', N * (off + .035) + U * s * (half - .025) + Z * (z0 + eave) / 2, Z, -U, eave - z0, .11, .022, wear=.6, dirt=.5)
    for s in (1, -1):           # gable boards
        for k, (w, z) in enumerate(((1.5, eave + .06), (.75, eave + .16))):
            face(p, 'srf_wood', REDS[k], (s * HX, 0, z), (0, s, 0), Z, w, .1, .03, dirt=0)
    # windows on three sides
    W = '#ffb347'
    window(p, (-.38, HY + .058, 1.36), (-1, 0, 0), Z, .86, .66, W); window(p, (-HX - .055, .1, 1.38), (0, -1, 0), Z, .80, .66, W); window(p, (HX + .055, -.28, 1.38), (0, 1, 0), Z, .74, .66, W)
    # door, braces, horseshoe (open end up, or the luck runs out)
    dx = -.46; dy = -HY - .035
    for i in range(4):
        face(p, 'srf_wood', mix('#ecc894', '#cfa272', r.random()), (dx - .315 + i * .21, dy, 1.02), Z, (-1, 0, 0), 1.68, .20, .035, wear=.6, dirt=.6, vary=.14)
    for z in (.45, 1.60):
        face(p, 'srf_wood', '#b98a62', (dx, dy - .035, z), (1, 0, 0), Z, .80, .12, .028, wear=.5)
    face(p, 'srf_wood', '#b98a62', (dx, dy - .034, 1.02), Vector((.72, 0, 1.0)), Vector((-1.0, 0, .72)), 1.22, .10, .026, wear=.5)
    for s in (1, -1):
        face(p, 'srf_wood', '#f0dcc0', (dx + s * .47, dy, 1.04), Z, (-1, 0, 0), 1.80, .10, .05, wear=.6)
    face(p, 'srf_wood', '#f0dcc0', (dx, dy, 1.95), (1, 0, 0), Z, 1.12, .12, .055, wear=.6)
    p.tube([(dx + math.sin(t) * .085 * (1 if abs(t) < 2.2 else .86), dy - .085, 1.60 - math.cos(t) * .10) for t in np.linspace(-2.6, 2.6, 8)], .020, 'srf_paint', '#eef3f7', seg=4, dirt=0, wear=0)
    p.tube([(dx + .27, dy - .04, .98), (dx + .27, dy - .10, 1.02), (dx + .27, dy - .10, 1.16), (dx + .27, dy - .04, 1.20)], .014, 'srf_paint', '#aeb6bd', seg=4, dirt=0, wear=0)
    # the trophy: one boot, size enormous
    bx, bz, by = .62, 1.52, -HY - .04
    sh = [(-.25, .22), (-.27, -.05), (-.17, -.24), (0, -.34), (.17, -.24), (.27, -.05), (.25, .22), (0, .29)]
    V = [(bx + x * 1.05, by, bz + z * 1.05) for x, z in sh] + [(bx + x * .9, by - .045, bz + z * .9) for x, z in sh] + [(bx, by - .05, bz)]
    p.mesh(V, [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)] + [(8 + i, 8 + (i + 1) % 8, 16) for i in range(8)], 'srf_wood', '#bb8658', wear=.5, dirt=0, smooth=25)
    p.tube([(bx + .06, by - .02, bz + .17), (bx + .05, by - .10, bz + .15), (bx + .03, by - .125, bz + .02), (bx, by - .13, bz - .07)], [.095, .098, .088, .085], 'srf_paint', '#b4d678', seg=8, dirt=0, wear=0)
    p.blob(.105, 'srf_paint', '#b4d678', at=(bx - .07, by - .13, bz - .10), scale=(1.55, .85, .72), sub=1, amp=.04, dirt=0)
    p.box((.36, .19, .035), 'srf_paint', '#f0e2c0', at=(bx - .06, by - .13, bz - .175), bevel=.012, dirt=0)
    p.cyl(.112, .05, 'srf_paint', '#f0e2c0', at=(bx + .06, by - .055, bz + .17), rot=(66, 0, 0), seg=8, dirt=0, bevel=.012)
    # patches: a fish-crossing sign and tin
    O = Vector((HX + .045, .60, 1.12)); U = Vector((0, 1, 1)).normalized(); Wv = Vector((0, -1, 1)).normalized()
    face(p, 'srf_paint', '#2a2a2c', O, U, Wv, .62, .62, .010, ch=.03, dirt=0); face(p, 'srf_paint', '#ffc53a', O + Vector((.010, 0, 0)), U, Wv, .57, .57, .008, ch=.02, dirt=0, wear=.7)
    fish(p, 'srf_paint', '#27231f', O + Vector((.020, 0, 0)), (0, 1, 0), Z, .50, out=.006, tall=.9, ao=.3)
    p.nails([O + Vector((.02, 0, s * .34)) for s in (1, -1)], r=.02, normal=(1, 0, 0), mat='srf_paint', color='#c8ced2')
    corrugated(p, (-HX - .045, -.72, .62), (0, -1, 0), Z, .66, .80, 5, .013, '#a9b7bb', dirt=.7)
    corrugated(p, (.72, HY + .045, .70), (-1, 0, 0), Z, .84, .94, 6, .013, '#c98d63', dirt=.7)
    corrugated(p, (.76, -HY - .045, .56), (1, 0, 0), Z, .90, .72, 6, .013, '#a9b7bb', dirt=.7)
    # tin roof
    roof = []
    for s in (1, -1):
        d = Vector((0, -s * (HY + .10), eave - .02 - ridge)); L = d.length; d.normalize()
        O = Vector((0, -s * (HY + .10) / 2, (eave - .02 + ridge) / 2 + .03))
        roof.append(p.box((2.92, L, .05), 'srf_paint', '#93a3a8', at=O, rot=(s * math.degrees(math.atan2(ridge - eave + .02, HY + .10)), 0, 0), bevel=.012, dirt=0))
    # stovepipe with opinions
    pipe = [p.tube([(.72, .30, 2.1), (.72, .30, 2.62), (.80, .28, 2.84), (.74, .30, 3.16)], .085, 'srf_paint', '#a9b3ba', seg=9, dirt=0, wear=0)]
    pipe.append(p.cyl(.115, .05, 'srf_paint', '#59636a', at=(.722, .30, 2.66), seg=9, dirt=0)); pipe.append(p.cyl(.17, .09, 'srf_paint', '#a9b3ba', r2=.02, at=(.74, .30, 3.185), rot=(6, -9, 0), seg=9, dirt=0))
    # one string of bulbs from three different boxes
    cols = ['#ff5a3c', '#ffd35a', '#5fe08a', '#5ab4ff', '#ff7ad0', '#ffb347']; k = 0
    for (x0, y0), (x1, y1), n in (((-1.44, -1.27), (1.44, -1.27), 8), ((1.47, -1.2), (1.47, 1.2), 6), ((-1.47, 1.2), (-1.47, -1.2), 6)):
        P = []
        for i in range(n * 2 + 1):
            t = i / (2 * n); P.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 2.10 - .055 * math.sin(math.pi * (t * 4 % 1))))
            if i % 2:
                lamp_bulb(p, (P[-1][0], P[-1][1], P[-1][2] - .05), .036 if k % 4 else .05, cols[(k * 5 + k // 3) % 6]); k += 1
        p.tube(P[::1], .008, 'srf_paint', '#2f3a30', seg=3, caps=False, dirt=0, wear=0)
    # everything a little out of true
    p.bend([o for o in p.parts], lambda v: v + Vector((.022 * (v.z - 1.1) * (1 if v.z > .3 else 0), .012 * math.sin(v.x * 1.7) * min(1, max(0, v.z - .2)), .012 * math.sin(v.x * 2.1 + .6) * min(1, max(0, v.z - .3)))))
    p.snow_cap(roof, under=[], depth=.20, overhang=.40, bank=0, tris=350)
    p.snow_cap(pipe[2], depth=.06, overhang=.3, angle=60, tris=60)
    p.snow_lumps([(0, 0, .02, 1.42, 1.22, .22), (-1.2, -1.0, 0, .45, .4, .26), (1.15, -1.0, 0, .55, .42, .34), (1.2, 1.0, 0, .5, .42, .36), (-1.1, 1.05, 0, .6, .36, .28), (0, 1.15, 0, .8, .24, .22), (1.35, 0, 0, .26, .8, .26), (-1.35, 0, 0, .26, .8, .24)], blend=.15, rough=.02, tris=230)
    p.finish()


# ================================================================ the hut that is definitely for fishing
def bi_shack_tall():
    p = Prop('bi_shack_tall', kind='prop', seed=23); r = p.rnd
    H, z0 = .91, .06; G = '#d8e06a'; top = lambda x: 2.02 + .10 * (x / H)         # roof falls to -X
    core = [(x * H, y * H, z0) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(x * H, y * H, top(x * H) + .035) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    p.mesh(core, [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'srf_wood', '#6e5a48', wear=0, dirt=.3)
    BARN = ['#cbb498', '#b8a288', '#d8bf9e', '#ae9880', '#c2ab94']
    for sd, (N, U) in SIDES.items():
        N, U = Vector(N), Vector(U); xs = [-H]
        while xs[-1] < H - .24:
            xs.append(xs[-1] + r.uniform(.17, .25))
        xs = [(-H + (x + H) * 2 * H / (xs[-1] + H)) for x in xs]
        for i, (a, b) in enumerate(zip(xs, xs[1:])):
            c = (a + b) / 2; x = (N * H + U * c).x; h1 = top(x) - .01 - r.uniform(0, .02); low = z0 + r.uniform(0, .05)
            face(p, 'srf_wood', r.choice(BARN), N * H + U * c + Z * (h1 + low) / 2, Z, -U, h1 - low, b - a - .012, .038 + r.uniform(-.008, .01), wear=.7, dirt=.6, vary=.16)
            if i and sd != 'front' and i % 3 == 1:      # light through the cracks
                q = N * (H + .012) + U * a; p.mesh([q - U * .009 + Z * .5, q + U * .009 + Z * .5, q + U * .009 + Z * 1.75, q - U * .009 + Z * 1.75], [(0, 1, 2, 3)], 'glow_ffffff', WHITE, tint=[lin(G) * k for k in (.02, .02, .26, .26)])
        for z in ((.42, 1.62) if sd != 'front' else ()):
            face(p, 'srf_wood', '#b0947a', N * (H + .036) + Z * z, U, Z, 2 * H - .06, .12, .026, wear=.6, dirt=.4)
    # door
    dy = -H - .038
    for i in range(5):
        face(p, 'srf_wood', mix('#e8cda4', '#cbae8a', r.random()), (-.40 + i * .20, dy, 1.0), Z, (-1, 0, 0), 1.72, .19, .035, wear=.6, dirt=.6, vary=.14)
    for z in (.42, 1.02):
        face(p, 'srf_wood', '#b08e6c', (0, dy - .034, z), (1, 0, 0), Z, .98, .12, .028, wear=.5)
    for s in (1, -1):
        face(p, 'srf_wood', '#b0947a', (s * .60, dy, .97), Z, (-1, 0, 0), 1.76, .12, .055, wear=.6)
    face(p, 'srf_wood', '#b0947a', (0, dy, 1.875), (1, 0, 0), Z, 1.32, .10, .06, wear=.6)
    fish(p, 'srf_wood', '#3b2a1c', (0, dy - .034, 1.48), (1, 0, 0), Z, .62, out=.004, grow=.10, tall=.98, ao=.4)
    fish(p, 'glow_ffffff', WHITE, (0, dy - .034, 1.48), (1, 0, 0), Z, .60, out=.010, tall=.94, tint=[lin(G)] * (len(FISH) + 2))
    p.nails([(-.17, dy - .046, 1.51)], r=.026, mat='srf_wood', color='#3b2a1c')
    for z in (.42, 1.02):       # rope for hinges
        for k in (0, .035):
            p.tube([(-.50, dy - .062, z + k), (-.555, dy - .095, z + .03 - k * .5), (-.62, dy - .07, z + .01 + k)], .017, 'srf_wood', '#d8b982', seg=5, dirt=0, wear=0)
    p.tube([(.36, dy - .03, 1.02), (.36, dy - .10, 1.02), (.36, dy - .10, 1.16), (.36, dy - .03, 1.18)], .016, 'srf_paint', '#8f979d', seg=5, dirt=0, wear=0)
    # paper, for wrapping the fish, obviously
    p.tube([(.76, dy - .01, 1.13), (.76, dy - .16, 1.13)], .012, 'srf_paint', '#8f979d', seg=4, dirt=0, wear=0)
    p.lathe([(.025, -.06), (.066, -.06), (.066, .06), (.025, .06), (.02, .0)], 'srf_paint', '#fbf7ec', at=(.76, dy - .10, 1.13), rot=(90, 0, 0), seg=10, dirt=0, wear=0)
    p.mesh([(.694, dy - .16, 1.13), (.694, dy - .04, 1.13), (.70, dy - .045, .86), (.70, dy - .155, .84)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'srf_paint', '#fbf7ec', uv=[(0, 0), (.1, 0), (.1, .3), (0, .3)] * 2, dirt=0, wear=0, vary=0)
    # lantern on a hook
    lx, ly = .76, dy - .15
    p.tube([(lx, dy, 1.78), (lx, ly, 1.82), (lx, ly - .02, 1.79), (lx, ly, 1.755)], .012, 'srf_paint', '#5c646b', seg=4, dirt=0, wear=0)
    tint(p.cyl(.05, .13, 'glow_ffffff', WHITE, at=(lx, ly, 1.60), seg=8, bevel=.015), '#ffc870')
    L = [p.cyl(.075, .07, 'srf_paint', '#6a747c', r2=.02, at=(lx, ly, 1.70), seg=8, dirt=0), p.cyl(.07, .035, 'srf_paint', '#6a747c', at=(lx, ly, 1.52), seg=8, dirt=0)]
    for t in range(4):
        x, y = lx + .058 * math.cos(t * 1.5708 + .78), ly + .058 * math.sin(t * 1.5708 + .78); p.tube([(x, y, 1.53), (x, y, 1.67)], .006, 'srf_paint', '#6a747c', seg=3, caps=False, dirt=0, wear=0)
    # roof
    a = math.degrees(math.atan2(.10, H)); roof = []
    for i in range(5):
        roof.append(p.box((1.98, .39, .05), 'srf_wood', r.choice(BARN), at=(0, -.77 + i * .385, 2.05 + r.uniform(-.006, .006)), rot=(0, -a, 0), bevel=.01, wear=.5, dirt=0))
    p.bend(list(p.parts), lambda v: v + Vector((-.028 * max(0, v.z - .3), .010 * math.sin(v.z * 2), 0)))
    p.snow_cap(roof, depth=.25, overhang=.30, bank=0, tris=430)
    p.bend(p.snow[-1], lambda v: v + Vector((0, 0, .05 * math.sin((v.x + .2) * 1.7) * float(sm(2.1, 2.25, v.z)))))
    p.snow_cap(L[0], depth=.03, overhang=.3, angle=70, tris=40)
    p.snow_lumps([(0, 0, 0, .95, .95, .24), (-.8, .8, 0, .4, .4, .55), (.2, .92, 0, .7, .30, .42), (-.92, 0, 0, .28, .8, .46), (.9, .55, 0, .26, .6, .34), (.75, -.9, 0, .4, .26, .30), (-.75, -.92, 0, .38, .24, .24), (0, -.98, -.02, .5, .24, .10)], blend=.16, rough=.02, tris=420)
    p.icicles((-.98, -.7, 1.90), (-.98, .8, 1.90), n=6, length=.26, r=.02, seg=4, mat='srf_paint', color='#d8f0fa')
    p.finish()


# ================================================================ sawn lake ice
def iceblock(p, s, at, rz=0.0, deep='#2f9dbb', mid='#7fd2e2', rim='#f6fdff', tilt=(0, 0), fade=.0, faces=None):
    """One sawn block: milky sawn edges, clear blue inside. faces: which sides get the deep centre."""
    sx, sy, sz = s; r = p.rnd; b = .028
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz)) + Vector([r.uniform(-.010, .010) for _ in range(3)])
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, affect='EDGES', profile=.6)
    big = [f for f in bm.faces if f.calc_area() > .3 * min(sx * sy, sy * sz, sx * sz) and len(f.verts) == 4 and max(abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)) > .95]
    big = [f for f in big if f.normal.z > -.5]
    lay = bm.verts.layers.float.new('d'); bmesh.ops.inset_individual(bm, faces=big, thickness=min(s) * .20, depth=0)
    for f in big:
        k = r.uniform(.75, 1.1)
        for v in f.verts:
            v[lay] = k
    bm.verts.ensure_lookup_table(); D = [v[lay] for v in bm.verts]
    V = [v.co.copy() for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    a, m, d = lin(rim), lin(mid), lin(deep); C = []
    for v, k in zip(V, D):
        n = nz(v + Vector(at), 3, 5); c = (d + (m - d) * (.25 + .3 * n)) if k else (m + (a - m) * (.62 + .3 * n))
        C.append(c + (a - c) * fade)
    ob = p.mesh([tuple(v) for v in V], F, 'srfw_ice', WHITE, tint=C, smooth=30, wear=.12, dirt=0, vary=.10, ao=.6)
    return p.place(ob, at, (*tilt, rz))


def bi_ice_blocks():
    p = Prop('bi_ice_blocks', kind='prop', seed=31); r = p.rnd; B = []
    xs = [-.82, -.27, .28, .83]
    for i, x in enumerate(xs):              # bottom course: clear and deep
        for y in (-.24, .24):
            B.append(iceblock(p, (.53, .465, .47), (x, y, .275), r.uniform(-2.5, 2.5)))
    for i, (x, w) in enumerate(((-.74, .68), (-.02, .70), (.72, .72))):    # top course: wider, milkier, one of them shoved
        for y in (-.24, .24):
            B.append(iceblock(p, (w, .465, .47), (x + (.02 if y > 0 else 0), y + (.012 if i != 1 else (-.018 if y < 0 else 0)), .765), (r.uniform(-3, 3), 5, -4, 2, 3, -2)[i * 2 + (y > 0)] * (.6 if i == 1 else 1), deep='#48b4cd', mid='#9be0ec', fade=.10))
    # snow rammed into every joint
    p.box((2.03, .85, .96), 'srfw_snow', '#dbe9f8', at=(0, 0, .53), bevel=.02, wear=0, dirt=0, vary=0)
    # somebody was sawn out with the ice, and has not taken it well
    fish(p, 'srfw_ice', '#f08a3c', (-.72, -.500, .775), (1, 0, 0), Z, .40, out=.004, tall=.85, ao=.3)
    fish(p, 'srfw_ice', '#ffd08a', (-.71, -.501, .755), (1, 0, 0), Z, .28, out=.006, tall=.45, ao=.3)
    p.nails([(-.845, -.505, .80)], r=.024, mat='srfw_ice', color='#ffffff'); p.nails([(-.845, -.512, .80)], r=.012, mat='srfw_ice', color='#101418')
    fish(p, 'srfw_ice', '#e8b04a', (.62, .500, .26), (1, 0, 0), -Z, .34, out=.004, tall=.8, ao=.3)
    # ice tongs, bitten into the end block (Z up, on the front)
    IR, tx, tz, ty = '#c4ced6', .60, .80, -.535
    for s in (1, -1):
        p.tube([(tx + s * .015, ty - .012 * s, tz + .02), (tx + s * .13, ty - .012 * s, tz - .06), (tx + s * .215, ty, tz - .20), (tx + s * .20, ty, tz - .34), (tx + s * .115, ty + .03, tz - .43)], [.026, .028, .028, .025, .008], 'srf_paint', IR, seg=6, dirt=0, wear=0)
        p.tube([(tx + s * .015, ty - .012 * s, tz + .02), (tx - s * .07, ty - .012 * s, tz + .10), (tx - s * .11, ty - .01, tz + .17)], .017, 'srf_paint', IR, seg=6, dirt=0, wear=0)
        p.tube([(tx - s * .11 + .055 * math.cos(t), ty - .01, tz + .215 + .05 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 8)], .013, 'srf_paint', '#c65a34', seg=5, caps=False, dirt=0, wear=0)
    p.cyl(.03, .05, 'srf_paint', '#a9b3bb', at=(tx, ty - .02, tz + .02), rot=(90, 0, 0), seg=7, dirt=0)
    # straw
    V, F = [], []
    for i in range(130):
        t = r.random() * 6.3; e = r.uniform(.86, 1.04); x = 1.08 * e * max(-1, min(1, 1.35 * math.cos(t))); y = .50 * e * max(-1, min(1, 1.35 * math.sin(t)))
        a = r.uniform(0, 6.3); L = r.uniform(.07, .16); d = Vector((math.cos(a), math.sin(a), 0)) * L; q = Vector((-d.y, d.x, 0)).normalized() * .011; z = r.uniform(.04, .085)
        k = len(V); V += [Vector((x, y, z)) - d - q, Vector((x, y, z)) - d + q, Vector((x, y, z + r.uniform(0, .05))) + d]; F.append((k + 1, k, k + 2)) if (V[k] - V[k + 1]).cross(V[k + 2] - V[k + 1]).z > 0 else F.append((k, k + 1, k + 2))
    p.mesh(V, F, 'srf_paint', '#ffe08a', uv=[(0, 0), (.02, 0), (0, .2)] * len(F), dirt=0, wear=0, vary=.1, ao=.5)
    p.snow_cap(B, depth=.095, overhang=.28, bridge=1.1, patchy=.0, tris=520)
    p.snow_drift(B, height=.09, reach=.20, tris=240)
    p.finish()


# ================================================================ pressure ridge that climbed out of the bank
def bi_ridge_edge():
    p = Prop('bi_ridge_edge', kind='prop', seed=47); r = p.rnd; S = []
    kw = dict(deep='#339fb6', mid='#86d6e3', rim='#f8feff')
    for s in (-1, 1):
        for i, (x, w, h, roll) in enumerate(((-1.02, .60, 1.72, 5), (-.62, .72, 1.93, -4), (-.10, .74, 1.80, 6), (.38, .70, 1.95, -6), (.86, .66, 1.76, 4), (1.08, .46, 1.60, -5)) if s < 0 else ((-1.06, .54, 1.66, -5), (-.72, .70, 1.86, 5), (-.22, .72, 1.94, -5), (.30, .72, 1.78, 6), (.80, .70, 1.92, -4), (1.08, .46, 1.68, 5))):
            S.append(slab(p, w, h + .1, r.uniform(.17, .24), (x, s * (.36 - .11 * (i % 2)), -.1), (-s * r.uniform(2, 6), roll, (0 if s < 0 else 180) + r.uniform(-12, 12)), frost=.75 if s < 0 else .35, back=False, **kw))
    for x, h, rz in ((-1.19, 1.62, -90), (1.19, 1.70, 90)):       # finished ends, both of them
        S.append(slab(p, .86, h + .1, .20, (x, 0, -.1), (0, 0, rz + r.uniform(-6, 6)), frost=.5, **kw)); S[-1]['end'] = 1
    for x, h in ((-.5, 1.90), (.12, 1.95), (.66, 1.88)):
        S.append(slab(p, .84, h + .1, .20, (x, 0, -.1), (4, 0, 74 + r.uniform(-16, 16)), shape='plate', frost=.7, back=False, **kw))
    core = p.box((2.3, .50, 1.72), 'srfw_ice', '#5fc0d2', at=(0, 0, .84), bevel=.12, wonky=.05, dirt=0)
    for i in range(12):
        s = -1 if i % 2 else 1; q = r.uniform(.12, .26); chunk(p, (q * 1.4, q, q * .8), (r.uniform(-1.15, 1.15), s * r.uniform(.38, .46), q * .4 + .05), (r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 90)), color=mix(ICE_MID, ICE_RIM, r.random() * .7))
    p.bend(S, lambda v: Vector((max(-1.31, min(1.31, v.x)), max(-.53, min(.53, v.y)), v.z)))
    # wind-blown snow plastered in ledges between the teeth
    p.snow_cap(S + [core], depth=.10, overhang=.45, angle=62, bank=.6, bridge=1.4, tris=720)
    p.snow_lumps([(-.7, -.42, -.03, .55, .22, .34), (.1, -.44, -.03, .55, .20, .24), (.85, -.40, -.03, .5, .24, .38), (-.9, .42, -.03, .45, .22, .30), (-.1, .43, -.03, .6, .2, .36), (.8, .42, -.03, .5, .2, .24), (-1.22, 0, -.03, .2, .5, .3), (1.22, 0, -.03, .2, .5, .3)], blend=.13, rough=.02, tris=520)
    p.finish()


# ================================================================ Ember's sledge
def bi_sledge_wood():
    p = Prop('bi_sledge_wood', kind='prop', seed=59); r = p.rnd; load = []
    for y in (-.36, .36):       # runners, turned up at the nose (-X), with an iron shoe
        p.tube([(1.12, y, .06), (.3, y, .05), (-.75, y, .05), (-1.02, y, .12), (-1.16, y, .26), (-1.15, y, .40)], [.045, .045, .045, .042, .04, .035], 'srf_wood', '#a5673a', seg=6, wear=.3, dirt=.4)
        for x in (-.8, 0, .85):
            p.box((.08, .08, .20), 'srf_wood', '#8a5a38', at=(x, y, .16), bevel=0)
    for i in range(7):
        p.box((.325, .92, .05), 'srf_wood', mix('#c08a55', '#96683f', r.random()), at=(-1.02 + i * .345, 0, .285 + r.uniform(-.005, .005)), rot=(0, 0, r.uniform(-1.5, 1.5)), bevel=.01, wear=.6, dirt=.3, vary=.16)
    # split logs across the sledge: ends face the players
    def log(x, z, R, a0, kind):
        L = .88 + r.uniform(-.03, .03); y0 = r.uniform(-.015, .015); bark, cutc, wood = lin('#7a5a42'), lin('#f0cf98'), lin('#dba868')
        if kind == 'round':
            P = [(R * math.cos(t), R * math.sin(t)) for t in [a0 + 2 * math.pi * i / 7 for i in range(7)]]; arc = 7
        else:
            P = [(R * 1.25 * math.cos(t), R * 1.25 * math.sin(t)) for t in [a0 + math.radians(100) * i / 3 for i in range(4)]] + [(0, 0)]; mx = sum(q[0] for q in P) / 5; mz = sum(q[1] for q in P) / 5; P = [(a - mx, b - mz) for a, b in P]; arc = 3
        n = len(P); V, F, C, uv = [], [], [], []
        for i in range(n):          # each side has its own vertices, so bark and split wood keep their colours
            k = (i + 1) % n; c = bark if i < arc else wood; b = len(V)
            if 0 < i < arc:         # bark runs on: share the edge with the side before
                V += [(x + P[k][0], y0 - L / 2, z + P[k][1]), (x + P[k][0], y0 + L / 2, z + P[k][1])]; C += [c] * 2; F.append((last[0], b, b + 1, last[1])); last = (b, b + 1); uv += [(0, i * .1), (0, i * .1 + .1), (L, i * .1 + .1), (L, i * .1)]; continue
            last = (b + 1, b + 2)
            V += [(x + P[i][0], y0 - L / 2, z + P[i][1]), (x + P[k][0], y0 - L / 2, z + P[k][1]), (x + P[k][0], y0 + L / 2, z + P[k][1]), (x + P[i][0], y0 + L / 2, z + P[i][1])]; C += [c] * 4; F.append((b, b + 1, b + 2, b + 3)); uv += [(0, i * .1), (0, i * .1 + .1), (L, i * .1 + .1), (L, i * .1)]
        for s in (-1, 1):
            b = len(V); V += [(x + a, y0 + s * L / 2, z + c) for a, c in P] + [(x, y0 + s * (L / 2 + .004), z)]; C += [cutc * .8] * n + [cutc * 1.05]
            for i in range(n):
                t = (b + i, b + (i + 1) % n, b + n); F.append(t if s < 0 else t[::-1]); uv += [(0, 0), (.05, 0), (.02, .05)]
        # keep the split vertices: the usual weld would mix bark into the cut
        ob = split(p, V, F, 'srf_wood', WHITE, uv, C, smooth=62, wear=0, dirt=.15, vary=.16)
        bm = bmesh.new(); bm.from_mesh(ob.data); 
        for f in bm.faces:
            f.normal_update(); c = f.calc_center_median() - Vector((x, y0, z))
            if c.dot(f.normal) < 0:
                f.normal_flip()
        bm.to_mesh(ob.data); bm.free(); load.append(ob); return ob
    p.box((1.62, .74, .52), 'srf_wood', '#4a3324', at=(-.18, 0, .56), bevel=0, dirt=0)
    for row, (z, n, x0) in enumerate(((.405, 9, -.98), (.555, 9, -.90), (.70, 9, -.98), (.835, 8, -.88))):
        for i in range(n):
            log(x0 + i * .195 + r.uniform(-.012, .012), z + r.uniform(-.01, .01), r.uniform(.082, .096), r.uniform(0, 6.3), 'round' if r.random() < .35 else 'split')
    # jerry can, tarp corner, axe, chair
    jx = .93
    can = [p.box((.36, .22, .50), 'srf_paint', '#d9483a', at=(jx, -.30, .57), rot=(0, 0, 3), bevel=.04, dirt=.2), p.box((.05, .24, .26), 'srf_paint', '#b8382e', at=(jx, -.30, .55), rot=(0, 40, 3), bevel=.01, dirt=0), p.box((.05, .24, .26), 'srf_paint', '#b8382e', at=(jx, -.30, .55), rot=(0, -40, 3), bevel=.01, dirt=0),
           p.cyl(.035, .07, 'srf_paint', '#efe6d0', at=(jx - .12, -.30, .85), rot=(0, -20, 0), seg=8, dirt=0)]
    p.tube([(jx - .04, -.30, .81), (jx - .02, -.30, .88), (jx + .12, -.30, .88), (jx + .14, -.30, .81)], .016, 'srf_paint', '#b8382e', seg=5, dirt=0, wear=0); load += can
    box2 = p.box((.42, .50, .42), 'srf_paint', '#7f8b52', at=(.90, .14, .53), bevel=.05, segs=1, dirt=0); load.append(box2)
    def tarp(u, v):
        x = .62 + .56 * u; y = -.12 + .585 * v; z = .87 + .03 * nz((x * 2, y * 2, 0), 2, 5) - .50 * float(sm(.80, 1, v)) - .34 * float(sm(.82, 1, u)); z = max(z, .335 + .03 * u * v); return x + .012 * math.sin(y * 25) * float(sm(.7, 1, u)), y + .014 * math.sin(x * 24) * float(sm(.7, 1, v)), z
    tp = grid(p, 6, 6, tarp, 'srf_paint', '#93a05c', wear=0, dirt=0, vary=.1); load.append(tp)
    # lawn chair, upside down on top, woven seat to the sky
    cx, cz, A, B = -.42, .955, .44, .33; AL = '#d6dde2'
    q = [(-A, -B), (A, -B), (A, B), (-A, B), (-A, -B)]; tl = 4
    M = Matrix.Rotation(math.radians(tl), 3, 'Z'); at = lambda x, y, z=0: Vector((cx, 0, cz + z)) + M @ Vector((x, y, 0))
    ch = [p.tube([at(*a_), at(*b_)], .017, 'srf_paint', AL, seg=4, dirt=0, wear=0) for a_, b_ in zip(q, q[1:])]
    for i in range(6):
        ch.append(face(p, 'srf_paint', ('#ff7a4a', '#fff0d0')[i % 2], at(-A + .08 + i * .145, 0, -.004), M @ Vector((0, 1, 0)), M @ Vector((-1, 0, 0)), 2 * B, .085, .010, ch=.004, dirt=0, wear=0))
    for i in range(4):
        ch.append(face(p, 'srf_paint', ('#fff0d0', '#ff7a4a')[i % 2], at(0, -B + .10 + i * .15, .004), M @ Vector((1, 0, 0)), M @ Vector((0, 1, 0)), 2 * A, .07, .010, ch=.004, dirt=0, wear=0))
    for s in (1, -1):           # its legs, folded down the side of the wood
        ch.append(p.tube([at(-A + .1, s * B, 0), at(-A + .16, s * (B + .095), -.08), at(-A + .42, s * (B + .10), -.30), at(-A + .58, s * (B + .10), -.30), at(A - .1, s * (B + .095), -.07), at(A - .06, s * B, 0)], .015, 'srf_paint', AL, seg=3, dirt=0, wear=0))
    axe = [p.tube([(.10, .22, .945), (.36, .10, .95), (.60, -.06, .945)], [.018, .016, .021], 'srf_wood', '#e2b36e', seg=5, dirt=0, wear=0)]
    V = [(-.10, -.035), (.02, -.04), (.12, -.10), (.13, .10), (.02, .04), (-.10, .035)]; Ma = Matrix.Rotation(math.radians(56), 3, 'Z')
    vs = [Vector((.12, .22, .945 + zz)) + Ma @ Vector((x, y, 0)) for zz in (-.022, .022) for x, y in V]
    axe.append(p.mesh(vs, [(5, 4, 3, 2, 1, 0), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)], 'srf_paint', '#e05a3e', smooth=20, dirt=0))
    p.paint(axe[1], fn=lambda q_, n, c: c + (lin('#e8eff4') - c) * float(sm(.05, .085, (Ma.transposed() @ (Vector(q_) - Vector((.12, .22, .945)))).x)))
    # far too much rope, and one belt
    for x, c, rr in ((-.93, '#e6c58a', .016), (-.80, '#e6c58a', .016), (-.02, '#e6c58a', .016), (.30, '#e6c58a', .016), (.42, '#e6c58a', .016)):
        w = r.uniform(-.05, .05); p.tube([(x, -.462, .27), (x + w * .3, -.468, .60), (x + w * .6, -.452, .90), (x + w, -.33, .975), (x + w, 0, .985), (x + w, .33, .975), (x + w * .6, .452, .90), (x, .468, .6), (x, .462, .27)], rr, 'srf_paint', c, seg=3, caps=False, dirt=0, wear=0)
    for s in (-1, 1):
        p.tube([(-.93, s * .468, .33), (-.42, s * .474, .62), (.05, s * .474, .34), (.42, s * .47, .72)], .014, 'srf_paint', '#e6c58a', seg=3, caps=False, dirt=0, wear=0)
    bl = [(-.455, .27), (-.462, .6), (-.455, .92), (-.33, .984), (0, .99), (.33, .984), (.455, .92), (.462, .6), (.455, .27)]
    V = [(.14 + e, y, z) for y, z in bl for e in (-.032, .032)]; n = len(bl); p.mesh(V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)], 'srf_paint', '#a5552c', uv=[(0, 0), (.06, 0), (.06, .3), (0, .3)] * (n - 1), dirt=0, wear=0, smooth=60)
    p.mesh([(.14 + a, -.474, .64 + b) for a, b in ((-.05, -.045), (.05, -.045), (.05, .045), (-.05, .045))], [(0, 1, 2, 3)], 'srf_paint', '#ffd36a', uv=[(0, 0), (.1, 0), (.1, .1), (0, .1)], dirt=0, wear=0)
    # snow: solid under the runners, dusted on top
    p.snow_lumps([(-.75, 0, .06, .50, .46, .24), (-.25, 0, .06, .55, .46, .24), (.3, 0, .06, .55, .46, .24), (.82, 0, .06, .40, .46, .24), (-1.02, 0, 0, .24, .42, .2), (-.6, -.36, .04, .6, .16, .22), (.5, -.36, .04, .7, .16, .23), (-.5, .36, .04, .6, .16, .23), (.6, .36, .04, .6, .16, .22)], blend=.10, rough=.018, tris=170)
    p.snow_cap(load + ch, under=axe, depth=.05, overhang=.3, bridge=1.2, patchy=.52, angle=50, tris=230)
    p.finish()


# ================================================================ a hole with a tidy owner
def bi_hole():
    p = Prop('bi_hole', kind='repeat', seed=67); r = p.rnd; n = 18
    # water, with the green light of the deep round its edge
    V, C = [(0, 0, .012)], [lin('#06131a')]
    for q, c in ((.105, '#0a2028'), (.142, '#2f9a80')):
        V += [(q * math.cos(2 * math.pi * i / n), q * math.sin(2 * math.pi * i / n), .012 if q < .13 else .016) for i in range(n)]; C += [lin(c)] * n
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    p.mesh(V, F, 'srfw_ice', WHITE, tint=C, smooth=60, wear=0, dirt=0, vary=0, ao=0)
    # trodden slush
    V, C, rings = [], [], ((.138, .014, '#8fc7cf'), (.165, .046, '#cfe6f0'), (.225, .038, '#e6f1fa'), (.29, .016, '#dbe8f5'), (.345, -.012, '#eef4fc'))
    for k, (q, z, c) in enumerate(rings):
        for i in range(n):
            t = 2 * math.pi * i / n; w = nz((math.cos(t) * 2, math.sin(t) * 2, k * .8), 1.5, 8); e = 1 + (.05 * w if 0 < k < 4 else 0)
            V.append((q * e * math.cos(t), q * e * math.sin(t), max(z + (.016 * w if 0 < k < 4 else 0), -.012))); C.append(lin(c) * (1 + .12 * w))
    F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(4) for i in range(n)]
    p.mesh(V, F, 'srfw_snow', WHITE, tint=np.clip(C, 0, 1), smooth=80, wear=0, dirt=0, vary=0, ao=.6)
    for i in range(7):
        t = r.uniform(0, 6.3); q = r.uniform(.19, .28); s = r.uniform(.016, .03); chunk(p, (s * 1.6, s, s), (q * math.cos(t), q * math.sin(t), .046), (r.uniform(0, 40), 0, r.uniform(0, 90)), color='#a9e0ea')
    # three perch, by height, for the photograph
    for k, L in enumerate((.105, .14, .185)):
        o = Vector((-.185 + .012 * k, -.045 - .072 * k - .012 * k * k, .055 + .002 * k)); U = Vector((1, .10, 0)); W = Vector((-.10, 1, 0))
        a = fish(p, 'srf_paint', '#b8a545', o + Vector((.02 + L * .25, -.06, 0)), U, W, L, out=.010, tall=.9, ao=.2)
        for v in a.data.vertices[:]:
            if v.index < len(FISH):
                v.co.z -= .010
        p.paint(a, vary=0, fn=lambda q_, nn, c, o=o, L=L: c)
        for i in range(3):
            x = o + Vector((.02 + L * (.10 + .15 * i), -.06, .0112)); p.mesh([x + W * L * h + U * d * L for d, h in ((-.022, .15), (0, -.10), (.022, .15))], [(1, 2, 0)], 'srf_paint', '#3f4a22', uv=[(0, 0), (.02, 0), (0, .02)], wear=0, dirt=0, ao=0)
        p.nails([o + Vector((.02 - L * .13, -.06 + L * .03, .010))], r=.007, normal=(0, 0, 1), mat='srf_paint', color='#151515')
    # slotted scoop, flat on the snow
    sx, sy, sz = .175, .135, .052
    p.lathe([(.060, -.02), (.068, .010), (.056, .012), (.050, .002), (.0004, .001)], 'srf_paint', '#dfe7ec', at=(sx, sy, sz), seg=9, dirt=0, wear=0, smooth=50)
    p.nails([(sx + .032 * math.cos(q), sy + .032 * math.sin(q), sz + .002) for q in (0, 1.257, 2.513, 3.77, 5.027)] + [(sx, sy, sz)], r=.009, normal=(0, 0, 1), mat='srf_paint', color='#22303a')
    p.tube([(sx - .055, sy + .02, sz + .006), (sx - .15, sy + .062, sz + .012), (sx - .29, sy + .115, sz + .004)], [.008, .008, .012], 'srf_paint', '#e0663e', seg=5, dirt=0, wear=0)
    p.finish()


# ================================================================ the losers' bench
def bi_bench():
    p = Prop('bi_bench', kind='prop', seed=71); r = p.rnd; T = 'team_cloth'
    # half a tree
    n, m = 8, 8; V, F, C, uv = [], [], [], []; bark, cutc = lin('#6a4c38'), lin('#e2b679')
    R = lambda x: .30 + .02 * math.sin(x * 2.2) + .018 * nz((x, 0, 0), 1.6, 3)
    P = lambda i, k: Vector((-2.5 + 5.0 * i / n, R(-2.5 + 5 * i / n) * 1.05 * math.cos(math.pi + math.pi * k / m), .44 + R(-2.5 + 5 * i / n) * .84 * math.sin(math.pi + math.pi * k / m) + (.006 * math.sin(i * 2.3) if k in (0, m) else 0)))
    for i in range(n):
        for k in range(m):
            b = len(V); V += [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)]; C += [bark * (1.5 if k in (0, m - 1) else 1)] * 4; F.append((b, b + 3, b + 2, b + 1)); uv += [(0, k * .1), (.62, k * .1), (.62, k * .1 + .1), (0, k * .1 + .1)]
        b = len(V); V += [P(i, 0), P(i + 1, 0), P(i + 1, m), P(i, m)]; C += [cutc] * 4; F.append((b, b + 1, b + 2, b + 3)); uv += [(0, 0), (.62, 0), (.62, .6), (0, .6)]
    for i, s in ((0, -1), (n, 1)):
        b = len(V); V += [P(i, k) for k in range(m + 1)] + [Vector((s * 2.503, 0, .40))]; C += [cutc * .8] * (m + 1) + [cutc * 1.1]
        for k in range(m):
            t = (b + k, b + k + 1, b + m + 1); F.append(t if s > 0 else t[::-1]); uv += [(0, 0), (.1, 0), (.05, .2)]
        t = (b + m, b, b + m + 1); F.append(t if s > 0 else t[::-1]); uv += [(0, 0), (.1, 0), (.05, .2)]
    log = split(p, V, F, 'srf_wood', WHITE, uv, C, smooth=40, wear=0, dirt=.1, vary=.06, grain=(1, 0, 0))
    bm = bmesh.new(); bm.from_mesh(log.data)
    for f in bm.faces:
        f.normal_update(); c = f.calc_center_median(); c = Vector((c.x if abs(f.normal.x) > .9 else 0, c.y, c.z - .36))
        if c.dot(f.normal) < 0:
            f.normal_flip()
    bm.to_mesh(log.data); bm.free()
    feet = []
    for x, rz in ((-1.85, 4), (0, -5), (1.85, 7)):
        feet.append(iceblock(p, (.55, .62, .58), (x, .02, -.01), rz))
    # sheepskins and plaid, draped over seat and front edge. The plaid is woven in the team's colour.
    def drape(x0, w, y0, back, drop, mat, col, nx, ny, thick=.016, wool=0.0, tintf=None):
        L = back + drop
        def f(u, v):
            x = x0 + w * (u - .5) + .02 * math.sin(v * 7 + x0); d = v * L; hang = d - back; y = y0 - min(d, back); z = .462 + thick
            if hang > 0:
                y = y0 - back - .035 * float(sm(0, .06, hang)) + .05 * hang + .018 * math.sin(u * 14 + x0) * float(sm(.05, .3, hang)); z -= hang * (.97 + .06 * math.sin(u * 9))
            q = wool * (nz((x * 3, d * 3, x0), 3, 2) * .6 + .5); e = min(u, 1 - u, v, 1 - v)
            return x, y - (q if hang > .04 else 0), z + (q if hang <= .04 else 0) - (.02 if e < .01 else 0)
        V = [f(i / nx, j / ny) for j in range(ny + 1) for i in range(nx + 1)]
        F = [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(ny) for i in range(nx)]
        uv_ = [((V[i][0]), V[i][1] - V[i][2]) for f_ in F for i in f_]
        if tintf:       # one colour per square: split the vertices
            V2, F2, C2 = [], [], []
            for q, f_ in enumerate(F):
                b = len(V2); V2 += [V[i] for i in f_]; F2.append((b, b + 1, b + 2, b + 3)); C2 += [np.array(tintf(q % nx, q // nx))] * 4
            return split(p, V2, F2, mat, col, uv_, C2, smooth=80, wear=0, dirt=0, vary=.04)
        return p.mesh(V, F, mat, col, smooth=80, wear=0, dirt=0, vary=.10)
    plaid = lambda a, b: lambda i, j: (np.ones(3) * (.95 if (i % a == 0) == (j % b == 0) else .38)) if (i % a == 0 or j % b == 0) else np.ones(3) * .72
    drape(-1.45, 1.05, .29, .60, .30, T, WHITE, 9, 8, tintf=plaid(3, 3)); drape(1.62, .95, .29, .60, .24, T, WHITE, 8, 7, tintf=plaid(4, 3))
    for x, w in ((-.30, .72), (.62, .62), (-2.16, .32)):
        drape(x, w, .27, .56, .16, 'srfw_snow', '#f3e6cf', 5, 6, thick=.02, wool=.085)
    # poles with pennants
    for s in (1, -1):
        p.tube([(s * 2.42, .20, .2), (s * 2.44, .20, .75), (s * 2.42, .20, 1.10)], [.022, .02, .016], 'srf_wood', '#b98a58', seg=5, dirt=0, wear=0)
        N = 5; V, F = [], []
        for i in range(N + 1):
            t = i / N; w_ = .03 * math.sin(t * 7) * t; V += [(s * (2.42 - .56 * t), .20 + w_, 1.07 - .06 * t), (s * (2.42 - .56 * t), .20 + w_, 1.07 - .06 * t - .28 * (1 - t) - .004)]
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)]; F += [f[::-1] for f in F]
        p.mesh(V + V, [f if k < N else tuple(q + len(V) for q in f) for k, f in enumerate(F)], T, WHITE, uv=[(V[i][0], V[i][2]) for f in F for i in f], smooth=60, wear=0, dirt=0, vary=0, ao=.3)
        p.tube([(s * 2.42, .20, 1.03), (s * 2.47, .19, .98), (s * 2.46, .18, .90)], .009, 'srf_wood', '#e6c58a', seg=3, dirt=0, wear=0)
    # cowbell, thermos, mugs: enamel and brass borrow the ice's gloss
    I = 'srfw_ice'
    p.lathe([(.075, .0), (.078, .012), (.050, .13), (.02, .145), (.0005, .147)], I, '#f0b84a', at=(1.03, -.12, .47), rot=(0, 0, 20), seg=8, dirt=0, smooth=50); p.tube([(1.0, -.12, .61), (1.0, -.12, .665), (1.06, -.12, .665), (1.06, -.12, .61)], .010, I, '#f0b84a', seg=4, dirt=0, wear=0)
    p.lathe([(.05, 0), (.052, .20), (.036, .23), (.040, .235), (.040, .30), (.0005, .305)], I, '#3f9a78', at=(.18, .06, .47), seg=9, dirt=0, smooth=45); p.cyl(.053, .03, I, '#f3ead4', at=(.18, .06, .53), seg=9, bevel=0, dirt=0)
    for x, y, c in ((.05, -.10, '#f4f0e6'), (.28, -.14, '#e8b84a'), (-.80, .06, '#f4f0e6')):
        p.lathe([(.038, 0), (.042, .085), (.036, .085), (.034, .06), (.0005, .06)], I, c, at=(x, y, .47), seg=8, dirt=0, smooth=45); p.tube([(x + .04, y, .54), (x + .075, y, .53), (x + .07, y, .49), (x + .038, y, .485)], .007, I, c, seg=3, dirt=0, wear=0)
    # snow heaped behind, and on the bare ends of the log
    p.snow_lumps([(-2.2, .36, .02, .5, .2, .36), (-1.4, .38, .02, .7, .2, .44), (-.5, .37, .02, .7, .2, .38), (.4, .38, .02, .7, .2, .46), (1.3, .37, .02, .7, .2, .40), (2.1, .37, .02, .55, .2, .44), (-1.85, -.2, -.02, .5, .24, .14), (0, -.2, -.02, .5, .24, .14), (1.85, -.2, -.02, .5, .24, .14)], blend=.16, rough=.025, floor=-.30, tris=520)
    p.snow_cap(log, under=[o for o in p.parts if o is not log and not o.get('is_snow')], depth=.05, overhang=.35, patchy=.25, tris=260)
    p.finish()


# ================================================================ warm light on the far shore
def bi_cabin_far():
    p = Prop('bi_cabin_far', kind='hero', seed=83); r = p.rnd; W = 'srf_wood'; AMB = '#ffb45a'
    LOG = ['#94694b', '#825c43', '#a07353', '#8a6248']
    HX, YF, YB, eave, ridge = 3.5, -1.6, 3.7, 3.0, 6.55; ox = -1.0; cy = (YF + YB) / 2       # main house, gable to the lake
    core = [(ox - HX, YF, 0), (ox + HX, YF, 0), (ox + HX, YB, 0), (ox - HX, YB, 0), (ox - HX, YF, eave), (ox + HX, YF, eave), (ox + HX, YB, eave), (ox - HX, YB, eave), (ox, YF, ridge), (ox, YB, ridge)]
    house = p.mesh(core, [(0, 1, 5, 8, 4), (2, 3, 7, 9, 6), (1, 2, 6, 5), (3, 0, 4, 7)], W, '#4c3628', dirt=0, wear=0)
    k = 0; z = .18
    while z < ridge - .35:
        hw = HX if z < eave else HX * (ridge - z) / (ridge - eave)
        ext = .28 if z < eave else -.05
        for y in (YF, YB):
            p.tube([(ox - hw - ext, y, z), (ox + hw + ext, y, z)], .17, W, LOG[k % 4], seg=5, caps=z < eave, dirt=.2, wear=0, vary=.14)
        if z < eave - .1:
            for x in (ox - HX, ox + HX):
                p.tube([(x, YF - .28, z + .15), (x, YB + .28, z + .15)], .17, W, LOG[(k + 1) % 4], seg=5, dirt=.2, wear=0, vary=.14)
        z += .31; k += 1
    # side wing
    wx0, wx1, wy0, wy1 = ox + HX, 5.0, -.5, 3.1
    p.mesh([(wx0, wy0, 0), (wx1, wy0, 0), (wx1, wy1, 0), (wx0, wy1, 0), (wx0, wy0, 3.0), (wx1, wy0, 2.25), (wx1, wy1, 2.25), (wx0, wy1, 3.0)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], W, '#4c3628', dirt=0, wear=0)
    for i in range(7):
        z = .2 + i * .31; p.tube([(wx0, wy0, z), (wx1 + .2, wy0, z)], .16, W, LOG[i % 4], seg=5, dirt=.2, wear=0, vary=.14); p.tube([(wx1, wy0 - .2, z + .1), (wx1, wy1, z + .1)], .16, W, LOG[(i + 2) % 4], seg=5, dirt=.2, wear=0, vary=.14)
    # windows
    X = (1, 0, 0); f = dict(frame='#3f2c20', fw=.16, t=.24, frost=.55)
    yy = YF - .17
    window(p, (ox - 1.95, yy, 1.65), X, Z, 1.75, 1.45, AMB, **f); window(p, (ox + 1.95, yy, 1.65), X, Z, 1.75, 1.45, AMB, **f)
    window(p, (ox, yy, 4.35), X, Z, 1.45, 1.35, AMB, **f); window(p, (wx0 + 1.3, wy0 - .16, 1.45), X, Z, 1.3, 1.1, AMB, **f)
    window(p, (wx1 + .16, 1.3, 1.45), (0, 1, 0), Z, 1.3, 1.1, AMB, **f); window(p, (ox - HX - .17, .9, 1.6), (0, -1, 0), Z, 1.6, 1.3, AMB, **f)
    # door, with its own small light
    p.box((1.05, .16, 2.15), W, '#a34a34', at=(ox, YF - .19, 1.35), bevel=.03, dirt=0); pane(p, (ox, YF - .27, 1.85), X, Z, .5, .55, AMB, nu=2, nv=2)
    # porch: deck, posts, rail, steps on the lake side
    PY = -4.2; zd = .42
    p.box((7.3, PY * -1 + YF, .18), W, '#8a6648', at=(ox, (PY + YF) / 2, zd - .09), bevel=.02, dirt=0); p.box((7.1, 2.3, .4), W, '#33261c', at=(ox, (PY + YF) / 2, .12), bevel=0, dirt=0)
    for x in (-3.5, -1.15, 1.15, 3.5):
        p.tube([(ox + x, PY + .15, zd), (ox + x, PY + .15, 2.66)], .12, W, '#7a573f', seg=6, dirt=0, wear=0)
        for s in (1, -1):
            if abs(x + s * .5) < 3.6:
                p.tube([(ox + x, PY + .15, 2.15), (ox + x + s * .5, PY + .15, 2.62)], .07, W, '#7a573f', seg=4, caps=False, dirt=0, wear=0)
    rail = []
    for s in (1, -1):
        rail.append(p.tube([(ox + s * 1.15, PY + .15, 1.15), (ox + s * 3.5, PY + .15, 1.15)], .07, W, '#8a6648', seg=5, dirt=0, wear=0))
        for i in range(4):
            p.tube([(ox + s * (1.6 + i * .5), PY + .15, zd), (ox + s * (1.6 + i * .5), PY + .15, 1.12)], .04, W, '#7a573f', seg=4, caps=False, dirt=0, wear=0)
    beam = p.tube([(ox - 3.7, PY + .15, 2.70), (ox + 3.7, PY + .15, 2.70)], .13, W, '#7a573f', seg=6, dirt=0, wear=0)
    steps = [p.box((1.9, .36, .16), W, '#8a6648', at=(ox, PY - .14 - i * .33, .30 - i * .13), bevel=.02, dirt=0) for i in range(2)]
    # firewood along the porch, and two rocking chairs turned towards the lake
    for i in range(6):
        for j in range(4):
            q = p.cyl(.115, .5, W, '#e0b57c', at=(ox - 3.15 + i * .215 + (j % 2) * .1, YF - .50, zd + .11 + j * .195), rot=(90, 0, 0), seg=6, bevel=0, dirt=0, vary=.25)
    for x, a in ((ox + 1.55, -14), (ox + 2.65, 12)):
        M = Matrix.Translation((x, -2.75, zd)) @ Matrix.Rotation(math.radians(a), 4, 'Z'); c = '#d9b27a'; k0 = len(p.parts)
        for s in (1, -1):
            p.tube([(s * .28, -.42, .10), (s * .28, 0, .03), (s * .28, .45, .13)], .03, W, c, seg=4, dirt=0, wear=0); p.box((.05, .05, .62), W, c, at=(s * .28, -.24, .34), bevel=0); p.box((.05, .06, 1.15), W, c, at=(s * .28, .28, .62), rot=(-10, 0, 0), bevel=0); p.box((.07, .56, .04), W, c, at=(s * .28, 0, .66), bevel=0)
        p.box((.56, .52, .05), W, c, at=(0, 0, .42), bevel=0); [p.box((.09, .03, .62), W, c, at=(q, .30, .82), rot=(-10, 0, 0), bevel=0) for q in (-.15, 0, .15)]; p.box((.62, .05, .12), W, c, at=(0, .355, 1.15), rot=(-10, 0, 0), bevel=0)
        for o in p.parts[k0:]:
            o.data.transform(M)
    # chimney
    ch = [p.box((1.0, 1.0, 7.1), 'srfw_stone', '#8d8f96', at=(ox - 1.9, 1.7, 3.55), bevel=.06, wonky=.04, dirt=0)]
    for i in range(16):
        z = r.uniform(4.7, 6.9); s = r.choice(((0, -1), (1, 0), (-1, 0), (0, 1))); t = r.uniform(-.36, .36)
        p.box((.30, .30, .18), 'srfw_stone', r.choice(('#a5a6ab', '#7a7c84', '#96918c')), at=(ox - 1.9 + s[0] * .40 + s[1] * t, 1.7 + s[1] * .40 + s[0] * t, z), bevel=0, wonky=.03, dirt=0)
    ch.append(p.box((1.2, 1.2, .16), 'srfw_stone', '#8d8f96', at=(ox - 1.9, 1.7, 7.12), bevel=.04, dirt=0))
    for i in range(7):
        p.box((.42, .3, .32), 'srfw_stone', r.choice(('#a5a6ab', '#7a7c84', '#96918c')), at=(ox - HX + .5 + i * 1.02, PY + .02, .14), bevel=.05, wonky=.04, dirt=0) if i != 3 else None
    # roofs
    R = []; L = math.hypot(HX + .55, (ridge - eave) * (HX + .55) / HX); a = math.degrees(math.atan2(ridge - eave, HX))
    for s in (1, -1):
        mx = ox + s * (HX + .55) / 2; mz = ridge + .12 - (HX + .55) / 2 * (ridge - eave) / HX
        R.append(p.box((L, YB - YF + 1.15, .16), W, '#5a4030', at=(mx, cy, mz), rot=(0, s * a, 0), bevel=.03, dirt=0))
    pr = p.box((7.7, 2.95, .14), W, '#5a4030', at=(ox, PY + 1.25, 2.98), rot=(11, 0, 0), bevel=.03, dirt=0)
    wr = p.box((2.95, 4.2, .14), W, '#5a4030', at=(3.86, 1.3, 2.72), rot=(0, 15, 0), bevel=.03, dirt=0)
    p.snow_cap(R, under=ch, depth=.50, overhang=.42, angle=66, bank=.2, tris=460)
    p.snow_cap(pr, under=R, depth=.36, overhang=.45, bank=.3, tris=210); p.snow_cap(wr, under=R, depth=.36, overhang=.45, bank=.3, tris=160)
    p.snow_cap(ch, under=R, depth=.26, overhang=.4, zmin=6.5, tris=70)
    p.snow_cap(steps, under=[pr, beam], depth=.16, overhang=.3, tris=80)
    p.snow_drift(house, height=.8, reach=1.0, tris=130)
    p.snow_lumps([(ox - 3.2, PY - .1, 0, 1.2, .7, .45), (ox - 1.9, PY - .1, 0, .9, .6, .36), (ox + 2.0, PY - .1, 0, .9, .6, .38), (ox + 3.3, PY, 0, 1.2, .8, .5), (4.7, -.7, 0, 1.0, .7, .6), (5.1, 1.5, 0, .6, 1.8, .55)], blend=.4, rough=.05, tris=200)
    p.finish(budget=5000, off_centre=True)
