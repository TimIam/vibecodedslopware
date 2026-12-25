"""Black Ice props, part 2: Frost's shack, the camp wall, low ridge, goal, Frost's sledge, fire barrel, tip-up, rink litter, boathouse.
Every prop is one function; tools/art/props/<name>.py calls it. Build: node tools/art/make.mjs <name> --mood aurora
Blender axes: Z up, front -Y (the game's +Z). Small tools (slab, face, fish, pane ...) are shared with part 1."""
from kit import *
import importlib.util as _iu
_s = _iu.spec_from_file_location('black_ice_1', os.path.join(HERE, 'black-ice_1.py')); _m = _iu.module_from_spec(_s); _s.loader.exec_module(_m)
tint, slab, chunk, rope, face, fish, pane, window, iceblock, split, grid, lamp_bulb = (getattr(_m, k) for k in 'tint slab chunk rope face fish pane window iceblock split grid lamp_bulb'.split())
FISH, SIDES, Z, WHITE, ICE_DEEP, ICE_MID, ICE_RIM = (getattr(_m, k) for k in 'FISH SIDES Z WHITE ICE_DEEP ICE_MID ICE_RIM'.split())
X = Vector((1, 0, 0))
V3 = lambda *a: Vector(a)


def glow(obs, name):
    """Lit parts from part 1 are white glow with a tint; keep the tint and use this prop's own lamp colour."""
    for o in _list_(obs):
        if o['mat'] == 'glow_ffffff':
            o['mat'] = name


_list_ = lambda o: o if isinstance(o, (list, tuple)) else [o]


def outward(ob, c):
    """Turn every face away from the point c (closed, roughly convex things)."""
    bm = bmesh.new(); bm.from_mesh(ob.data); c = Vector(c)
    for f in bm.faces:
        f.normal_update()
        if (f.calc_center_median() - c).dot(f.normal) < 0:
            f.normal_flip()
    bm.to_mesh(ob.data); bm.free(); return ob


def flat(p, pts, O, U, W, mat, color, out=.004, **kw):
    """A flat cut-out: pts (u, w) counter-clockwise, seen from U x W."""
    O, U, W = Vector(O), Vector(U).normalized(), Vector(W).normalized(); N = U.cross(W)
    V = [O + U * a + W * b + N * out for a, b in pts]; F = [(0, i, i + 1) for i in range(1, len(pts) - 1)]
    return p.mesh(V, F, mat, color, uv=[pts[i] for f in F for i in f] if mat.startswith(('srf_', 'team_')) else None, **kw)


def disc(r, n=8, a0=0.0, e=1.0):
    return [(r * math.cos(a0 + 2 * math.pi * i / n), r * e * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def points(p, tips, mat, color):
    """Neat icicles, 4 triangles each: [(top centre, radius, length)]."""
    V, F = [], []
    for q, rr, L in tips:
        q = Vector(q); b = len(V); V += [q + V3(rr * math.cos(t), rr * math.sin(t), 0) for t in (.6, 2.7, 4.8)] + [q - V3(0, 0, L)]
        F += [(b + 1, b, b + 3), (b + 2, b + 1, b + 3), (b, b + 2, b + 3)]
    return p.mesh(V, F, mat, color, uv=[(0, 0), (.02, 0), (.01, .2)] * len(F) if mat.startswith('srf_') else None, smooth=80, wear=0, dirt=0, vary=0, ao=.3)


# ================================================================ Frost's shack
def bi_shack_blue():
    p = Prop('bi_shack_blue', kind='prop', seed=12); r = p.rnd
    HX, HY, z0, eave, ridge = 1.35, 1.15, .16, 2.12, 2.32; G = 'glow_ffc977'; WT = '#fbf4e6'; BR = '#ffc451'
    core = [(x * HX, y * HY, z) for z in (z0, eave) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(-HX, 0, ridge), (HX, 0, ridge)]
    p.mesh(core, [(3, 2, 1, 0), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 9, 5), (3, 0, 4, 8, 7)], 'srf_wood', '#2f8f92', wear=0, dirt=.2)
    for y in (-.85, .85):
        p.box((2.78, .18, .20), 'srf_wood', '#d9b98a', at=(0, y, .08), bevel=.03, wear=.5)
    # clapboard, ruler straight: each board laps over the one below
    rows = 10; hh = (eave - z0) / rows; cols = [lin(c) for c in ('#46cfc9', '#3fc4c0', '#52d8cf', '#48cac6')]
    for sd, (N, U) in SIDES.items():
        N, U = Vector(N), Vector(U); half, off = (HX, HY) if abs(N.y) else (HY, HX); V, F, C, uv = [], [], [], []
        for k in range(rows):
            zb = z0 + k * hh; c = cols[(k * 3 + len(sd)) % 4]; 
            for a, b, lip in ((-half, 0, 0), (0, half, 0), (-half, half, 1)):
                for q in ([(a, .012, zb), (b, .012, zb), (b, .048, zb), (a, .048, zb)] if lip else [(a, .048, zb), (b, .048, zb), (b, .014, zb + hh), (a, .014, zb + hh)],):
                    s = len(V); V += [N * (off + n) + U * u + Z * z for u, n, z in q]; F.append((s, s + 1, s + 2, s + 3)); C += [c * (.45 if q[0][1] < .02 else 1)] * 4; uv += [(u + k * 1.3, z * 1.0 + n) for u, n, z in q]
        split(p, V, F, 'srf_wood', WHITE, uv, C, smooth=20, wear=0, dirt=.35, vary=.05)
        for s in (1, -1):
            face(p, 'srf_wood', WT, N * (off + .03) + U * s * (half - .035) + Z * (z0 + eave) / 2, Z, -U, eave - z0, .13, .03, wear=.3, dirt=.3)
        if abs(N.x):        # gable: a row of white scallops under the roof line
            for i in range(9):
                u = -1.04 + i * .26; zt = ridge - abs(u) * (ridge - eave) / HY - .005
                flat(p, [(-.125, 0), (-.10, -.085), (0, -.125), (.10, -.085), (.125, 0)], N * (off + .05) + U * u + Z * zt, U, Z, 'srf_paint', WT, wear=0, dirt=0, ao=.6)
    # windows, curtains, boxes of frozen flowers
    def win(O, U, w, h):
        k0 = len(p.parts); O, U = Vector(O), Vector(U); N = U.cross(Z)
        window(p, O, U, Z, w, h, '#ffffff', mat='srf_paint', frame=WT, fw=.085, t=.05, nu=3, nv=3, frost=.35)
        for s in (1, -1):           # tied back halfway down
            V, F, C = [], [], []; ks = ((1.0, .34), (.62, .27), (.36, .13), (.0, .24))
            for v, wd in ks:
                for i in range(6):
                    t = i / 5; V.append(O + U * s * (w / 2 - t * wd * w) + Z * ((v - .5) * h) + N * .026); C.append(np.array([.62, .17, .10]) * (1.0 if i % 2 else .55))
            F = [(j * 6 + i, j * 6 + i + 1, j * 6 + 7 + i, j * 6 + 6 + i) for j in range(3) for i in range(5)]
            F = [f if s > 0 else f[::-1] for f in F]
            o = p.mesh(V, F, G, WHITE, tint=C)
            bm = bmesh.new(); bm.from_mesh(o.data)
            for f in bm.faces:
                f.normal_update()
                if f.normal.dot(N) < 0: f.normal_flip()
            bm.to_mesh(o.data); bm.free()
        glow(p.parts[k0:], G)
        b = O - Z * (h / 2 + .17) + N * .085; rz = math.degrees(math.atan2(U.y, U.x))
        p.box((w + .12, .15, .15), 'srf_paint', WT, at=b, rot=(0, 0, rz), bevel=.012, dirt=0, wear=.2)
        fr = lambda q, n, c: c + (np.array([.8, .9, 1.0]) - c) * float(np.clip(n[2] * .75, 0, .6))
        n_ = 7
        for i in range(n_):         # planted by size, naturally
            q = b + U * ((i - 3) * (w - .06) / 6) + Z * (.10 + .035 * (3 - abs(i - 3)) / 3) + N * .01
            V = [q + (U * math.cos(t) + Z * math.sin(t)) * .062 + N * .02 for t in [k * math.pi / 3 for k in range(6)]] + [q + N * .062, q + Z * .05 - N * .05]
            fl = p.mesh(V, [(k, (k + 1) % 6, 6) for k in range(6)] + [((k + 1) % 6, k, 7) for k in range(3)], 'srf_paint', ('#ff6f9c', '#ffe27a')[i % 2], uv=[((V[a] - q).dot(U), (V[a] - q).z) for f in [(k, (k + 1) % 6, 6) for k in range(6)] + [((k + 1) % 6, k, 7) for k in range(3)] for a in f], smooth=60, wear=0, dirt=0, ao=.3); p.paint(fl, fn=fr)
        lf = p.box((w + .02, .12, .07), 'srf_paint', '#5fc88a', at=b + Z * .085, rot=(0, 0, rz), bevel=0, wonky=.014, dirt=0, wear=0); p.paint(lf, fn=fr)
    win((0, HY + .05, 1.36), (-1, 0, 0), 1.02, .72); win((HX + .05, 0, 1.36), (0, 1, 0), .92, .72); win((-HX - .05, 0, 1.36), (0, -1, 0), .92, .72)
    # door
    dy = -HY - .042
    for i in range(3):
        face(p, 'srf_paint', '#fff3d2', (-.235 + i * .235, dy, .90), Z, -X, 1.40, .228, .03, wear=.3, dirt=.3, vary=.03)
    for s in (1, -1):
        face(p, 'srf_paint', WT, (s * .42, dy, .92), Z, -X, 1.50, .11, .05, wear=.3, dirt=.3)
    face(p, 'srf_paint', WT, (0, dy, 1.62), X, Z, 1.02, .10, .06, wear=.3, dirt=0)
    p.nails([(.27, dy - .05, .86)], r=.035, mat='srf_paint', color=BR)
    face(p, 'srf_paint', BR, (0, dy - .03, .27), X, Z, .64, .12, .008, dirt=0)
    # wreath: a green ring in lumps, berries, bow
    V, F, n, m = [], [], 14, 5; wr = V3(0, dy - .06, 1.24)
    for i in range(n):
        t = 2 * math.pi * i / n; e = .046 * (1.25 if i % 2 else .85)
        for k in range(m):
            a = 2 * math.pi * k / m; R = .165 + e * math.cos(a); V.append(wr + V3(R * math.cos(t), -e * math.sin(a) * .9, R * math.sin(t)))
    F = [(i * m + k, i * m + (k + 1) % m, (i + 1) % n * m + (k + 1) % m, (i + 1) % n * m + k) for i in range(n) for k in range(m)]
    w = p.mesh(V, F, 'srf_paint', '#4fb35c', uv=[(0, 0), (.05, 0), (.05, .05), (0, .05)] * len(F), smooth=25, wear=0, dirt=0)
    bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(w.data); bm.free()
    p.nails([wr + V3(.17 * math.cos(t), -.05, .17 * math.sin(t)) for t in (.3, 1.2, 2.2, 2.9, 3.7, 5.6)], r=.024, mat='srf_paint', color='#ff4a3a')
    for s in (1, -1):
        flat(p, [(0, 0), (s * .11, -.05), (s * .11, .055)][::s], wr + V3(0, -.055, -.165), X, Z, 'srf_paint', '#ff4a3a', wear=0, dirt=0, ao=0); flat(p, [(0, 0), (s * .03, -.14), (s * .085, -.12)][::s], wr + V3(0, -.05, -.165), X, Z, 'srf_paint', '#d93a30', wear=0, dirt=0, ao=0)
    # the winner: two metres of carved pike, with the rosette it awarded itself
    O = V3(-.02, dy + .01, 1.885); L = 2.10; tall = .37; n = len(FISH); V, C = [], []
    top, bel, fin = lin('#ffae66'), lin('#fff0c8'), lin('#ff7a4a')
    def fc(x, y):
        c = top + (bel - top) * float(sm(.03, -.10, y)); return fin if (x > .33 or y > .21 or y < -.215) else c
    for sc, out in ((1, 0), (1, .045), (.86, .085)):
        for x, y in FISH:
            y2 = y * (sc if sc == 1 else .62); x2 = x * (1 if sc == 1 else .93); V.append(O + X * x2 * L + Z * y2 * L * tall - V3(0, out, 0)); C.append(fc(x, y) * (.55 if out == 0 else 1))
    b = len(V); V += [O + X * (-.12 * L) - V3(0, .115, 0), O + X * (.34 * L) - V3(0, .09, 0)]; C += [top * .5 + bel * .5, fin]
    F = [(k * n + i, k * n + (i + 1) % n, k * n + n + (i + 1) % n, k * n + n + i) for k in range(2) for i in range(n)]; F = [f[::-1] for f in F]
    for i in range(n):
        F.append((2 * n + i, 2 * n + (i + 1) % n, b + (1 if 6 <= i <= 10 else 0))[::-1])
    F += [(2 * n + 6, b, b + 1)[::-1], (b, 2 * n + 11, b + 1)[::-1]]
    F = [f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).dot(sum(((V[i] - O) * 1 for i in f), Vector()) * V3(1, 0, 1).length * .0 + V3(0, -1, 0) + (Vector(((V[f[0]] - O).x * 0, 0, (V[f[0]] - O).z * 2)))) > 0 else f[::-1] for f in F]
    p.mesh(V, F, 'srf_wood', WHITE, tint=C, uv=[((V[i] - O).x, (V[i] - O).z) for f in F for i in f], smooth=40, wear=0, dirt=0, vary=.02)
    p.nails([O + V3(-.385 * L, -.092, .03)], r=.052, mat='srf_paint', color='#ffffff'); p.nails([O + V3(-.387 * L, -.115, .03)], r=.026, mat='srf_paint', color='#101418')
    p.tube([O + V3(-.488 * L, -.05, -.012), O + V3(-.45 * L, -.092, -.032), O + V3(-.405 * L, -.105, -.018)], .010, 'srf_paint', '#7a2a1c', seg=3, caps=False, dirt=0, wear=0)      # a smile
    p.tube([O + V3(-.295 * L, -.108, .115), O + V3(-.275 * L, -.12, 0), O + V3(-.30 * L, -.10, -.09)], .013, 'srf_paint', '#b8481f', seg=3, caps=False, dirt=0, wear=0)
    for j in range(3):
        for i in range(6 - j % 2):
            c = O + V3((-.20 + .072 * i + .036 * (j % 2)) * L, -.118 + .012 * (abs(j - 1)) + .006 * max(0, i - 2), .062 - .062 * j); p.mesh([c + V3(.022, 0, .032), c + V3(.05, -.002, 0), c + V3(.022, 0, -.032), c + V3(.034, -.004, 0)], [(0, 3, 1), (3, 2, 1)], 'srf_paint', '#ffd27a' if j < 2 else '#e0853a', uv=[(0, 0), (.02, 0), (0, .02)] * 2, wear=0, dirt=0, ao=0, vary=0)
    ro = O + V3(.60, -.135, .02); k = 20; V = [ro - V3(0, .02, 0)] + [ro + V3(.158 * math.cos(2 * math.pi * i / k), .018 * (i % 2), .158 * math.sin(2 * math.pi * i / k)) for i in range(k)]
    p.mesh(V, [(0, 1 + i, 1 + (i + 1) % k) for i in range(k)], 'srf_paint', WHITE, tint=[lin('#4a7dff')] + [lin(('#6fa0ff', '#2f55d8')[i % 2]) for i in range(k)], uv=[(0, 0), (.1, 0), (0, .1)] * k, smooth=5, wear=0, dirt=0, ao=0)
    flat(p, disc(.082, 10), ro - V3(0, .022, 0), X, Z, 'srf_paint', '#ffd35a', wear=0, dirt=0, ao=0)
    face(p, 'srf_paint', '#a8401f', ro + V3(.004, -.030, 0), X, Z, .026, .105, .006, ch=.003, wear=0, dirt=0, ao=0)      # a 1, in case anyone asks
    flat(p, [(-.036, .022), (-.010, .024), (-.010, .052)], ro + V3(.004, -.030, 0), X, Z, 'srf_paint', '#a8401f', out=.006, wear=0, dirt=0, ao=0); flat(p, [(-.034, -.055), (.036, -.055), (.036, -.038), (-.034, -.038)], ro + V3(.004, -.030, 0), X, Z, 'srf_paint', '#a8401f', out=.007, wear=0, dirt=0, ao=0)
    for s in (1, -1):
        flat(p, [(-.045, 0), (-.045, -.27), (0, -.235), (.045, -.27), (.045, 0)], ro + V3(s * .055, .015, -.10), V3(1, 0, s * .22), V3(-s * .22, 0, 1), 'srf_paint', '#3f68ea', wear=0, dirt=0, ao=0)
    # brass lamp
    lx, ly, lz = .74, dy - .10, 1.30
    p.tube([(lx, dy + .02, lz + .10), (lx, ly - .01, lz + .24), (lx, ly, lz + .13)], .014, 'srf_paint', BR, seg=4, dirt=0, wear=0); flat(p, disc(.055, 8), (lx, dy - .004, lz + .10), X, Z, 'srf_paint', BR, wear=0, dirt=0)
    lamp_bulb(p, (lx, ly, lz), .062, '#ffffff'); glow(p.parts[-1], G)
    p.cyl(.085, .07, 'srf_paint', BR, at=(lx, ly, lz + .105), r2=.025, seg=8, dirt=0); p.cyl(.06, .03, 'srf_paint', BR, at=(lx, ly, lz - .095), seg=8, bevel=0, dirt=0)
    # a boot scraper-neat rack of matching augers would be too much; one framed rule will do: no boots
    face(p, 'srf_paint', WT, (-.80, dy, 1.18), X, Z, .40, .46, .02, wear=.2, dirt=0); face(p, 'srf_paint', '#2c6f86', (-.80, dy - .02, 1.18), X, Z, .34, .40, .006, ch=.004, wear=0, dirt=0)
    flat(p, [(-.10, .11), (-.10, -.09), (.10, -.09), (.12, -.04), (.0, .0), (-.005, .11)], (-.80, dy - .026, 1.17), X, Z, 'srf_paint', '#f7f1e0', wear=0, dirt=0, ao=0)
    q = [(-.15, -.115), (-.125, -.14), (.15, .115), (.125, .14)]; flat(p, q, (-.80, dy - .031, 1.18), X, Z, 'srf_paint', '#ff5040', wear=0, dirt=0, ao=0)
    # roof
    roof = []
    for s in (1, -1):
        d = Vector((0, -s * (HY + .09), eave - .015 - ridge)); 
        roof.append(p.box((2.84, d.length, .05), 'srf_wood', WT, at=(0, -s * (HY + .09) / 2, (eave - .015 + ridge) / 2 + .03), rot=(s * math.degrees(math.atan2(ridge - eave + .015, HY + .09)), 0, 0), bevel=.012, dirt=0))
    p.tube([(.78, .34, 2.1), (.78, .34, 3.08)], .08, 'srf_paint', '#c3cdd2', seg=9, caps=False, dirt=0, wear=0); p.cyl(.10, .05, 'srf_paint', BR, at=(.78, .34, 2.70), seg=9, bevel=0, dirt=0)
    cap = p.cyl(.155, .08, 'srf_paint', '#c3cdd2', r2=.02, at=(.78, .34, 3.11), seg=9, dirt=0)
    # icicles trimmed to length
    points(p, [((-1.30 + i * 2.6 / 12, s * (HY + .075), 2.115), .019, .13) for i in range(13) for s in (1, -1)], 'srf_paint', '#dcf3fb')
    p.snow_cap(roof, depth=.215, overhang=.22, bank=0, tris=300)
    p.snow_cap(cap, depth=.05, overhang=.3, angle=60, tris=50)
    p.snow_lumps([(0, 0, .02, 1.40, 1.20, .22), (0, -1.10, 0, 1.3, .16, .17), (0, 1.12, 0, 1.3, .22, .26), (1.32, 0, 0, .20, 1.1, .26), (-1.32, 0, 0, .20, 1.1, .26), (-1.2, 1.0, 0, .34, .34, .30), (1.2, 1.0, 0, .34, .34, .32)], blend=.14, rough=.015, tris=230)
    p.bend(p.snow, lambda v: V3(max(-1.47, min(1.47, v.x)), max(-1.29, min(1.29, v.y)), v.z))
    p.finish()


# ================================================================ the camp wall
def bi_rampart():
    p = Prop('bi_rampart', kind='hero', seed=19); r = p.rnd; B, T, LOW = [], [], []
    XE, BACK, F0, F1 = 3.37, .395, -.435, -.285       # half length, enemy face, foot of our face, upper face
    def course(z0, z1, yf, n, first, rowk):
        w = [r.uniform(.86, 1.16) for _ in range(n)]
        w[0] *= first; w[-1] *= 1.55 - first; k = 2 * XE / sum(w); x = -XE; out = []
        for i, q in enumerate(w):
            q *= k; e = r.random(); deep, mid = [('#2a93b4', '#78cfe0'), ('#3aa3a8', '#8ad9d6'), ('#4a8fc0', '#9ad2ec')][int(e * 3)]
            jy = r.uniform(-.012, .012)
            b = iceblock(p, (q - .035, BACK - yf - .02, z1 - z0 - .03), (x + q / 2, (BACK + yf) / 2 + jy, (z0 + z1) / 2), r.uniform(-.7, .7), deep=deep, mid=mid, rim='#f2fcff', fade=.04 * rowk); out.append((b, x + q / 2, q, jy))
            # saw marks: pale strokes across the faces, bubbles in rising strings
            for s, y in ((-1, yf + .010 + jy), (1, BACK - .010 + jy)):
                U = X * -s; V, F = [], []
                for _ in range(r.randint(3, 5)):
                    zz = r.uniform(z0 + .10, z1 - .10); L = r.uniform(.25, .75) * q * .8; cx = x + q / 2 + r.uniform(-.5, .5) * (q * .8 - L); sl = r.uniform(-.02, .02); h = r.uniform(.004, .009); c = len(V)
                    V += [V3(cx - L / 2, y + s * .004, zz - sl), V3(cx, y + s * .004, zz - h), V3(cx + L / 2, y + s * .004, zz + sl), V3(cx, y + s * .004, zz + h)]; F.append((c, c + 1, c + 2, c + 3) if s < 0 else (c + 3, c + 2, c + 1, c))
                p.mesh(V, F, 'srfw_ice', '#c9eff6', wear=0, dirt=0, vary=0, ao=.2)
                bx = x + q * r.uniform(.25, .75); V, F = [], []
                for i2 in range(r.randint(3, 6)):
                    q2 = V3(bx + r.uniform(-.05, .05), y + s * .004, z0 + .1 + (z1 - z0 - .2) * r.random()); rr = r.uniform(.008, .022); c = len(V); V += [q2 + V3(a, 0, b_) for a, b_ in disc(rr, 5)]; F.append(tuple(range(c, c + 5)) if s < 0 else tuple(range(c, c + 5))[::-1])
                p.mesh(V, F, 'srfw_ice', '#e9fbff', wear=0, dirt=0, vary=0, ao=.2)
            x += q
        return out
    LOW = course(0, .67, F0, 6, .9, 0); M = course(.68, 1.29, F1, 7, .55, 1); T = course(1.30, 1.68, F1, 6, 1.0, 2)
    low, up = [b[0] for b in LOW], [b[0] for b in M + T]
    # snow for mortar, standing a little proud of the joints here and there
    p.box((2 * XE - .06, BACK - F0 - .075, .64), 'srfw_snow', '#dfecfb', at=(0, (BACK + F0) / 2, .33), bevel=0, wear=0, dirt=0, vary=0)
    p.box((2 * XE - .06, BACK - F1 - .075, 1.0), 'srfw_snow', '#dfecfb', at=(0, (BACK + F1) / 2, 1.16), bevel=0, wear=0, dirt=0, vary=0)
    for row, z, h, yf in ((M, .985, .60, F1), (T, 1.49, .36, F1), (LOW, .335, .60, F0)):
        for i, (b, cx, q, jy) in enumerate(row[:-1]):
            xx = cx + q / 2
            for s, y in ((-1, yf + .005), (1, BACK - .005)):
                if r.random() < .85:
                    g = h * r.uniform(.6, 1); p.tube([(xx + r.uniform(-.01, .01), y, z - g / 2), (xx, y + s * .010, z - g * .15), (xx + r.uniform(-.01, .01), y + s * .006, z + g * .2), (xx, y, z + g / 2)], [.010, .034, .026, .012], 'srfw_snow', SNOW_TOP, seg=6, caps=False, wear=0, dirt=0, vary=0, smooth=90, ao=.6)
    for z, y, s in ((1.295, F1, -1), (1.295, BACK, 1), (.675, BACK, 1)):
        x = -XE + .1
        while x < XE - .5:
            L = r.uniform(.5, 1.3); L = min(L, XE - .05 - x); p.tube([(x, y - s * .01, z), (x + L * .3, y + s * .010, z - .006), (x + L * .7, y + s * .006, z + .004), (x + L, y - s * .01, z)], [.008, .030, .026, .008], 'srfw_snow', SNOW_TOP, seg=6, caps=False, wear=0, dirt=0, vary=0, smooth=90, ao=.6); x += L + r.uniform(.05, .5)
    # the resident: one fish, seen from both sides, surprised in both
    b, cx, q, jy = M[4]
    for s, y in ((-1, F1 + .010 + jy), (1, BACK - .010 + jy)):
        U = X * (1 if s < 0 else -1); fl = s if s < 0 else s; W = Z if s < 0 else Z
        O = V3(cx - .02, y, .985)
        flat(p, [(a * 1.0, b_) for a, b_ in disc(.345, 20, e=.52)], O, U, Z, 'srfw_ice', '#62b4cc', out=.0045, wear=0, dirt=0, ao=.2, vary=0)
        fish(p, 'srfw_ice', '#ff9450', O, U, Z, .60, out=.008, tall=.85, ao=.2, vary=0); fish(p, 'srfw_ice', '#ffdca0', O + U * .01 - Z * .015, U, Z, .44, out=.011, tall=.5, ao=.2, vary=0)
        for i in range(3):
            flat(p, [(-.012, .055), (-.022, 0), (-.012, -.055), (.006, 0)], O + U * (-.03 + i * .08), U, Z, 'srfw_ice', '#c04a20', out=.014, wear=0, dirt=0, ao=0)
        e = O + U * -.205 + Z * .025; flat(p, disc(.036, 10), e, U, Z, 'srfw_ice', '#ffffff', out=.015, wear=0, dirt=0, ao=0); flat(p, disc(.013, 6), e, U, Z, 'srfw_ice', '#0c1218', out=.018, wear=0, dirt=0, ao=0)
        flat(p, disc(.018, 6), O + U * -.285 - Z * .012, U, Z, 'srfw_ice', '#5a1c10', out=.013, wear=0, dirt=0, ao=0)
        for i, (a, h, rr) in enumerate(((-.34, .06, .016), (-.36, .12, .022), (-.33, .19, .013))):
            flat(p, disc(rr, 7), O + U * a + Z * h, U, Z, 'srfw_ice', '#f4feff', out=.008, wear=0, dirt=0, ao=0)
    # patches. Enemy side: an old front door, letter slot and all. Both sides: planks.
    W_ = 'srf_wood'; N = -X; ry = math.radians(-3.5); U = V3(-math.cos(ry), 0, math.sin(ry)); W = V3(math.sin(ry), 0, math.cos(ry)); D = V3(-1.75, BACK - .005, .87)
    P = lambda u, w, n=0: D + U * u + W * w + V3(0, n, 0)
    GR = '#f0684a'
    face(p, W_, GR, P(0, 0), U, W, .84, 1.62, .038, wear=.7, dirt=.5, vary=.02)
    for u, w, a, h in ((-.19, .42, .27, .50), (.19, .42, .27, .50), (-.19, -.42, .27, .56), (.19, -.42, .27, .56)):
        face(p, W_, '#a83e2c', P(u, w, .038), U, W, a, h, .003, ch=.002, wear=0, dirt=.3); face(p, W_, '#ff8a68', P(u, w, .040), U, W, a - .07, h - .07, .012, ch=.02, wear=.5, dirt=.3)
    face(p, W_, '#ffcf6a', P(0, .02, .038), U, W, .26, .075, .012, wear=.6, dirt=0); face(p, W_, '#3a2418', P(0, .02, .050), U, W, .19, .022, .002, ch=.002, wear=0, dirt=0)
    p.nails([P(-.345, -.02, .045)], r=.045, normal=(0, 1, 0), mat=W_, color='#ffcf6a')
    for w in (.62, -.62):
        face(p, W_, '#59616a', P(.33, w, .038), U, W, .22, .07, .008, wear=.4, dirt=0)
    for s, y, items in ((1, BACK - .004, ((2.42, 1.06, 1.45, 13), (2.46, .72, 1.25, -7), (-.42, 1.36, .74, 82))), (-1, F1 + .006, ((-.72, 1.17, 1.30, -9), (-.66, .92, 1.10, 6)))):
        for k, (cx, cz, L, a) in enumerate(items):
            a = math.radians(a); U = V3(-s * math.cos(a), 0, math.sin(a)); W = V3(s * math.sin(a), 0, math.cos(a)) if s > 0 else V3(-math.sin(a), 0, math.cos(a)); U = U if s > 0 else V3(math.cos(a), 0, math.sin(a))
            if U.cross(W).y * s < 0: W = -W
            face(p, W_, ('#d9a86c', '#c08d58', '#e4bd84')[k % 3], (cx, y, cz), U, W, L, .20, .042, ch=.014, wear=.6, dirt=.2, vary=.15)
            p.nails([V3(cx, y, cz) + U * e * (L / 2 - .07) + W * f + V3(0, s * .046, 0) for e in (1, -1) for f in (.045, -.05)], r=.016, normal=(0, s, 0), mat=W_, color='#4b5058')
    # two pennants, flat against the ice, each with a snowball on it
    for cx in (-2.35, 2.25):
        y0 = F1 - .012; n = 6; w, h, zt = .66, .74, 1.56; V, Fc = [], []
        for j in range(n + 1):
            v = j / n
            for i in range(n + 1):
                u = i / n - .5; V.append((cx + u * w * (1 - v) + .012 * math.sin(v * 5 + cx), y0 - .014 - .010 * math.sin(u * 9 + v * 3), zt - v * h - .03 * (1 - (2 * u) ** 2) * (1 - v)))
        Fc = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(n) for i in range(n)]
        t = [np.ones(3) * (.55 if j == 0 or i in (0, n) else 1) for j in range(n + 1) for i in range(n + 1)]
        split(p, V, Fc, 'team_cloth', WHITE, [(V[i][0], V[i][2]) for f in Fc for i in f], t, smooth=80, wear=0, dirt=0, vary=0, ao=.5)
        flat(p, disc(.105, 12), (cx, y0 - .022, zt - .24), X, Z, 'srfw_snow', SNOW_TOP, out=.008, wear=0, dirt=0, vary=0, ao=0); flat(p, [(-.05, .05), (-.075, 0), (-.045, -.055), (.02, -.075), (-.01, -.04), (-.04, 0)][::1], (cx, y0 - .022, zt - .24), X, Z, 'srfw_snow', '#a9c8ec', out=.011, wear=0, dirt=0, vary=0, ao=0)
        p.tube([(cx - .40, y0 - .012, zt + .012), (cx, y0 - .016, zt), (cx + .40, y0 - .012, zt + .01)], .018, W_, '#c08d58', seg=6, dirt=0, wear=.2)
        p.nails([(cx + s * .36, y0 - .03, zt + .012) for s in (1, -1)], r=.028, mat=W_, color='#59616a')
    # snow: thick loaf on top, dusting on the ledge, drift at the foot
    p.snow_cap(up, depth=.195, overhang=.30, bridge=1.0, tris=1150)
    p.snow_cap(low, under=up, depth=.05, overhang=.35, bridge=1.2, bank=.9, tris=620)
    p.bend(p.snow, lambda v: V3(max(-3.41, min(3.41, v.x)), max(-.47, min(.47, v.y)), min(v.z, 1.905 + .15 * (v.z - 1.905)) if v.z > 1.905 else v.z))
    p.snow_drift(low, height=.17, reach=.34, tris=620)
    # ammunition, sorted by whoever had nothing better to do
    def ball(x, z=0, dy=0.0):
        q = r.uniform(.060, .070); p.blob(q, 'srfw_snow', SNOW_TOP, at=(x, -.362 + dy, .715 + z + .032), sub=2, amp=.05, wear=0, dirt=0, vary=0, ao=.8, smooth=180)
    for x0, n, st in ((-1.75, 5, 3), (.55, 7, 1), (2.75, 4, 4)):
        for lv in range(st):
            for i in range(n - lv):
                ball(x0 + (i + lv * .5) * .131, lv * .112, r.uniform(-.006, .006))
    for x in (-3.0, 1.62, -.95):
        ball(x)
    p.finish()


# ================================================================ low pressure ridge
def plate(p, L, D, t, at, tilt, yaw=0.0, frost=.5):
    """A thick sheet of lake ice lying on its lower end at `at`, climbing towards +X at `tilt` degrees: white weathered faces, glassy broken rim."""
    r = p.rnd; j = lambda a: r.uniform(-a, a)
    out = [(0, -D / 2), (L * .33, -D * (.52 + j(.03))), (L * .7, -D * (.49 + j(.04))), (L * (.95 + j(.04)), -D * (.40 + j(.06))), (L * (1.0 + j(.02)), D * (.02 + j(.12))), (L * (.93 + j(.05)), D * (.42 + j(.05))), (L * .62, D * (.51 + j(.03))), (L * .3, D * (.49 + j(.03))), (0, D / 2)]
    n = len(out); cx, cy = L / 2, 0; V, C = [], []; rim, mid, deep, white = lin('#f4feff'), lin('#8fe0ea'), lin('#25a0bd'), lin('#d3eaf5')
    for q, z, c, jj in ((.0, t / 2, white * .96, 0), (.80, t / 2 + .004, white, .01), (.975, t / 2 - .012, rim, .004), (1.0, t * .30, mid, .012), (.985, 0, deep, .02), (1.0, -t * .30, mid * .9 + deep * .1, .012), (.97, -t / 2, rim * .9, .004), (.0, -t / 2, deep, 0)):
        for x, y in out:
            V.append((cx + (x - cx) * max(q, .001) + j(jj), cy + (y - cy) * max(q, .001) + j(jj), z)); C.append(c * (1 + .10 * nz((x * 3, y * 3, z * 9), 1.5, p.seed + at[0])))
    F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(1, 6) for i in range(n)]
    V += [(cx, cy, t / 2), (cx, cy, -t / 2)]; C += [white, deep]
    F += [(n + i, n + (i + 1) % n, 8 * n) for i in range(n)] + [(6 * n + (i + 1) % n, 6 * n + i, 8 * n + 1) for i in range(n)]
    ob = p.mesh(V, F, 'srfw_ice', WHITE, tint=np.clip(C, 0, 1), smooth=32, wear=0, dirt=0, vary=.08, ao=.7)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(ob.data); bm.free()
    return p.place(ob, at, (0, -tilt, yaw))


def bi_ridge_low():
    p = Prop('bi_ridge_low', kind='prop', seed=43); r = p.rnd; S = []
    # two sheets met head on: on our side they climb to the right, on theirs to the left
    for s in (-1, 1):
        for i, (x0, L, *a) in enumerate(((-1.60, 1.22, 58, .30, 8), (-1.28, 1.95, 32, .17, -9), (-.62, 1.32, 54, .25, 6), (.10, 1.78, 36, .30, -5), (.62, 1.10, 72, .16, 14)) if s < 0 else ((-1.62, 1.75, 38, .28, 6), (-.72, 1.15, 66, .18, -12), (-.52, 1.90, 33, .24, 7), (.42, 1.26, 57, .30, -8))):
            q = plate(p, L, .50 + r.uniform(-.06, .06), a[1], (x0, 0, .02), a[0], a[2])
            p.place(q, (0, 0, 0), (r.uniform(-9, 9), 0, 180 if s > 0 else 0)); p.bend(q, lambda v, s=s: v + V3(0, s * .235, 0)); S.append(q)
    for s in (-1, 1):       # finished ends: a stub on edge
        S.append(slab(p, .66, 1.14, .24, (s * 1.45, s * .14, -.08), (0, 0, s * 90 + r.uniform(-8, 8)), shape='plate', frost=.5)); S.append(slab(p, .62, 1.06, .22, (s * 1.30, -s * .22, -.06), (s * 3, 4 * s, 0 if s > 0 else 180), shape='plate', frost=.4))
    def fit(v):
        z = v.z; return V3(max(-1.59, min(1.59, v.x)), max(-.50, min(.50, v.y)), max(-.08, z if z < 1.0 else 1.0 + (z - 1.0) * .28))
    p.bend(S, fit)
    fill = p.snow_lumps([(-1.15, 0, .30, .50, .33, .66), (-.45, 0, .30, .55, .33, .70), (.35, 0, .30, .55, .33, .70), (1.10, 0, .30, .50, .33, .66), (0, 0, 0, 1.5, .44, .30), (-.95, -.36, -.03, .45, .16, .36), (.55, -.38, -.03, .5, .14, .30), (.95, .36, -.03, .45, .16, .36), (-.5, .38, -.03, .5, .14, .30)], blend=.16, rough=.025, tris=560)
    for i in range(12):
        s = -1 if i % 2 else 1; q = r.uniform(.10, .21); chunk(p, (q * 1.4, q, q * .8), (r.uniform(-1.45, 1.45), s * r.uniform(.40, .45), q * .4 + .02), (r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 90)), color=mix(ICE_MID, ICE_RIM, r.random() * .7))
    p.snow_cap(S, depth=.11, overhang=.35, angle=50, bank=.9, bridge=2.2, smooth=1.6, tris=760)
    p.bend(p.snow, lambda v: V3(max(-1.61, min(1.61, v.x)), max(-.56, min(.56, v.y)), v.z if v.z < 1.02 else 1.02 + (v.z - 1.02) * .55))
    p.finish()


# ================================================================ the cheat's goal
def bi_goal():
    p = Prop('bi_goal', kind='prop', seed=53); r = p.rnd; HX, YF, YB, H = .885, -.43, .43, 1.09
    # the snow, one face at a time, bulging out between the pipes
    def pt(side, u, v):
        u, v = min(1, max(0, u)), min(1, max(0, v))
        # u, v in 0..1 -> point on the packed snow and its outward direction
        b = .055 * (max(0, math.sin(math.pi * u) * math.sin(math.pi * min(1, v + .12)))) ** .6
        if side == 'front': x, y, z, N = -HX + 2 * HX * u, YF + .035, v * H, V3(0, -1, 0); b *= .55
        elif side == 'back': x, y, z, N = HX - 2 * HX * u, YB - .01, v * H, V3(0, 1, 0)
        elif side == 'right': x, y, z, N = HX - .005, YF + (YB - YF) * u, v * H, V3(1, 0, 0)
        elif side == 'left': x, y, z, N = -HX + .005, YB - (YB - YF) * u, v * H, V3(-1, 0, 0)
        else: x, y, z, N = -HX + 2 * HX * u, YF + (YB - YF) * v, H - .01, V3(0, 0, 1); b = .03 * math.sin(math.pi * u) * math.sin(math.pi * v)
        q = V3(x, y, z); return q + N * (b + .012 * nz(q, 3.2, 4) * min(1, 6 * min(u, 1 - u, 1.02 - v))), N
    for side, nu, nv in (('front', 10, 7), ('back', 8, 5), ('right', 4, 5), ('left', 4, 5), ('top', 8, 3)):
        V = [pt(side, i / nu, j / nv)[0] for j in range(nv + 1) for i in range(nu + 1)]; F = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        p.mesh(V, F, 'srfw_snow', '#eef4fd', smooth=80, wear=0, dirt=0, vary=0, ao=.8)
    # net: knotted diamonds, pulled tight over it, with a few strings gone
    V, F = [], []
    def string(side, a, b, w=.0085, n=3):
        k0 = len(V); q = [pt(side, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]; d = (q[-1][0] - q[0][0]).normalized()
        for o, N in q:
            c = N.cross(d).normalized() * w; V.extend([o - c + N * .001, o + N * .014, o + c + N * .001])
        for i in range(n):
            for e in (0, 1):
                f = (k0 + i * 3 + e, k0 + i * 3 + 3 + e, k0 + i * 3 + 4 + e, k0 + i * 3 + 1 + e); F.append(f if (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]).dot(q[i][1]) > 0 else f[::-1])
    for side, W in (('back', 2 * HX), ('right', YB - YF), ('left', YB - YF), ('top', 2 * HX)):
        hh = H if side != 'top' else YB - YF; st = .235
        for sg in (1, -1):
            c = -hh + st / 2
            while c < W:
                x0, x1 = max(c, 0), min(c + hh, W); y0, y1 = x0 - c, x1 - c
                if x1 - x0 > .06 and r.random() > .06:
                    cut = r.uniform(.5, .85) if r.random() < .10 else 1; x1 = x0 + (x1 - x0) * cut; y1 = y0 + (y1 - y0) * cut
                    f = (lambda x: x / W) if sg > 0 else (lambda x: 1 - x / W); string(side, (f(x0), y0 / hh), (f(x1), y1 / hh), n=2)
                c += st
    p.mesh(V, F, 'srf_paint', '#f2dfb2', uv=[(0, 0), (.1, 0), (.1, .02), (0, .02)] * len(F), smooth=80, wear=0, dirt=0, vary=0, ao=.4)
    for k in range(5):      # frayed ends hanging off the bar
        x = r.uniform(-.7, .7); p.tube([(x, YF - .01, H - .02), (x + .02, YF - .035, H - .08), (x + r.uniform(-.03, .03), YF - .03, H - .17 - .06 * (k % 2))], [.007, .006, .002], 'srf_paint', '#f2dfb2', seg=3, caps=False, dirt=0, wear=0)
    # pipes: red gone pink at the edges, steel where every puck since 1974 has hit
    RED, ST = '#ff4a38', lin('#aab6bd')
    chip = lambda q, n, c: ST * (c.max() / 1.0) if nz(q, 7, 3) + .45 * nz(q, 19, 8) > .46 else c * (1 + .25 * nz(q, 2.5, 5))
    P = []
    for s in (1, -1):
        P.append(p.tube([(s * .90, YF, -.02)] + [(s * .90, YF, z) for z in (.2, .4, .6, .8, 1.0)] + [(s * .885, YF, 1.075), (s * .84, YF, H + .015)], .040, 'srf_paint', RED, seg=8, dirt=0, wear=0, smooth=70))
        P.append(p.tube([(s * .90, YF, .035), (s * .915, 0, .035), (s * .90, YB, .035)], .028, 'srf_paint', RED, seg=6, dirt=0, wear=0, smooth=70))
        P.append(p.tube([(s * .885, YF, H - .02), (s * .90, 0, H - .005), (s * .885, YB, H - .02), (s * .895, YB + .01, .55), (s * .885, YB, .03)], .028, 'srf_paint', RED, seg=6, dirt=0, wear=0, smooth=70))
    P.append(p.tube([(x, YF, H + .015 - .012 * math.sin(3 * x + 1)) for x in np.linspace(-.85, .85, 9)], .040, 'srf_paint', RED, seg=8, dirt=0, wear=0, smooth=70))
    P.append(p.tube([(x, YB, H - .02) for x in np.linspace(-.885, .885, 5)], .028, 'srf_paint', RED, seg=6, dirt=0, wear=0, smooth=70)); P.append(p.tube([(-.9, YB, .035), (.9, YB, .035)], .028, 'srf_paint', RED, seg=6, dirt=0, wear=0))
    p.paint(P, fn=chip)
    # the snow has been told it is the goalie: puck eyes, broken stick for a mouth
    BL = '#3a424c'
    for x, z, a, t in ((-.27, .74, 74, 10), (.24, .79, 82, -14)):
        o = pt('front', (x + HX) / (2 * HX), z / H)[0]
        p.cyl(.098, .062, 'srf_paint', BL, at=o + V3(0, -.012, 0), rot=(a + 12, 0, t), seg=14, bevel=.012, dirt=0, wear=.9)
        p.lathe([(.100, -.012), (.150, .0), (.128, .020), (.100, .012)], 'srfw_snow', SNOW_TOP, at=o + V3(0, -.004, 0), rot=(90, 0, 0), seg=10, wobble=.12, wear=0, dirt=0, vary=0, smooth=80)
        flat(p, disc(.026, 6), o + V3(.03, -.052, .03), X, Z, 'srf_paint', '#eaf4ff', wear=0, dirt=0, ao=0)
    yb = pt('front', .5, .35)[0].y
    p.tube([(-.42, yb - .030, .47), (-.1, yb - .036, .385), (.17, yb - .032, .36)], [.024, .024, .023], 'srf_paint', '#eec283', seg=4, dirt=0, wear=0, smooth=30)
    p.tube([(.15, yb - .032, .361), (.33, yb - .040, .345), (.40, yb - .035, .365)], [.027, .027, .025], 'srf_paint', BL, seg=4, dirt=0, wear=.3, smooth=30)
    p.mesh([(.37, yb - .055, .33), (.40, yb - .058, .40), (.64, yb - .070, .535), (.68, yb - .072, .47), (.37, yb - .015, .33), (.40, yb - .015, .40), (.64, yb - .03, .535), (.68, yb - .03, .47)], [(0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'srf_paint', '#eec283', dirt=0, wear=.3)
    for i in range(3):      # splinters at the break
        p.tube([(-.41, yb - .03, .467 + .008 * i), (-.47 - .02 * i, yb - .03 - .012 * i, .485 + .022 * (i - .6))], [.012, .001], 'srf_paint', '#ffe2b0', seg=3, caps=False, dirt=0, wear=0)
    # mitten on the crossbar, thumb up
    K = 'srf_knit'; mx, mz = .52, H + .01
    m = p.blob(.088, K, '#ffc23a', at=(mx, YF - .055, mz - .055), rot=(8, 0, 6), scale=(.95, .48, 1.35), sub=2, amp=.04, dirt=0, wear=0, vary=0); p.blob(.036, K, '#ffc23a', at=(mx - .085, YF - .055, mz - .035), rot=(0, 38, 0), scale=(.9, .8, 1.7), sub=1, amp=0, dirt=0, wear=0, vary=0)
    c = p.lathe([(.058, 0), (.064, .02), (.064, .055), (.050, .065), (.0005, .05)], K, '#3f86d8', at=(mx + .01, YF - .035, mz + .045), rot=(-26, 0, 6), seg=9, dirt=0, wear=0, smooth=60)
    # snow
    p.snow_cap(P + [o for o in p.parts if o['mat'] == 'srfw_snow'][:5], under=[m, c], depth=.062, overhang=.25, bridge=1.0, zmin=1.0, patchy=.12, tris=380)
    p.bend(p.snow, lambda v: V3(v.x, v.y, min(v.z, 1.205)))
    p.snow_lumps([(-.55, -.42, -.02, .42, .13, .12), (.45, -.42, -.02, .5, .12, .09), (-.4, .44, -.02, .5, .13, .14), (.5, .44, -.02, .45, .12, .10), (.90, .05, -.02, .11, .4, .12), (-.90, .1, -.02, .11, .4, .10)], blend=.08, rough=.015, tris=200)
    p.finish()


# ================================================================ Frost's sledge
def bi_sledge_fish():
    p = Prop('bi_sledge_fish', kind='prop', seed=61); r = p.rnd; load = []; BL, WT, BR = '#4f9df2', '#fbf4e6', '#ffc451'
    ASH = '#e6b878'
    for y in (-.38, .38):       # steamed ash, curled at the nose (-X), brass shoe
        p.tube([(1.14, y, .10), (1.05, y, .055), (.3, y, .05), (-.72, y, .05), (-.98, y, .11), (-1.12, y, .25), (-1.13, y, .40), (-1.04, y, .48), (-.96, y, .44)], [.035, .042, .042, .042, .04, .037, .034, .030, .026], 'srf_wood', ASH, seg=6, wear=.2, dirt=.2)
        for x in (-.75, .0, .78):
            p.box((.07, .07, .20), 'srf_wood', ASH, at=(x, y, .16), bevel=0, dirt=.2)
    p.tube([(-1.03, -.40, .47), (-1.03, .40, .47)], .022, 'srf_wood', ASH, seg=6, dirt=0)
    for i in range(3):
        load.append(p.box((2.02, .29, .045), 'srf_wood', ('#e6b878', '#dcab6a', '#ecc488')[i], at=(.10, -.30 + i * .30, .285), bevel=.010, wear=.4, dirt=.1))
    # crates: two storeys, three wide
    def crate(cx, z0, h, w=.655, d=.86, lid=False, icon=True):
        p.box((w - .06, d - .06, h - .05), 'srf_paint', '#2d5f9c', at=(cx, 0, z0 + h / 2 - .02), bevel=0, dirt=0, wear=0)
        for N, U, half, wd in ((V3(0, -1, 0), X, d / 2, w), (V3(0, 1, 0), -X, d / 2, w), (X, V3(0, 1, 0), w / 2, d), (-X, V3(0, -1, 0), w / 2, d)):
            if abs(N.x) and not ((cx > .7 and N.x > 0) or (cx < -.4 and N.x < 0)):
                continue
            for k in range(2):
                q = V3(cx, 0, z0 + h * (.27 + .47 * k)) + N * (half - .03); a, b = U * (wd / 2 - .01), Z * h * .20; e = N * .022
                p.mesh([q - a - b + e, q + a - b + e, q + a + b + e, q - a + b + e, q - a - b, q + a - b, q - a + b, q + a + b], [(0, 1, 2, 3), (4, 5, 1, 0), (3, 2, 7, 6)], 'srf_paint', BL if k else '#458fe2', uv=[(0, 0), (wd, 0), (wd, .1), (0, .1)] + [(0, 0), (wd, 0), (wd, .02), (0, .02)] * 2, smooth=20, wear=0, dirt=0, vary=.06)
            for s in (1, -1):
                face(p, 'srf_paint', '#6fb4ff', V3(cx, 0, z0 + h / 2) + N * (half - .012) + U * s * (wd / 2 - .045), Z, -U, h - .02, .07, .020, ch=.008, wear=.5, dirt=0)
            if icon:
                fish(p, 'srf_paint', WT, V3(cx, 0, z0 + h * .5) + N * (half - .006), U, Z, .30, out=.003, tall=.85, ao=.5)
    XS = (-.565, .10, .765)
    for x in XS:
        crate(x, .31, .295)
    for i, x in enumerate(XS):
        crate(x, .612, .265, icon=i != 1)
    # tails, by species and height. He has a chart.
    def tail(x, y, z, s, c, a):
        sh = [(-.030, 0), (.030, 0), (.024, .050), (.074, .150), (.0, .118), (-.074, .150), (-.024, .050)]; ca, sa = math.cos(a), math.sin(a); V, F = [], []
        for sg in (-1, 1):
            b = len(V); V += [V3(x + u * s * ca, y + u * s * sa + sg * .002, z + w * s) for u, w in sh] + [V3(x - sg * -.0, y + sg * .020 * s, z + .07 * s)]
            for i in range(7):
                f = (b + i, b + (i + 1) % 7, b + 7); F.append(f if sg < 0 else f[::-1])
        k = np.array([.8, .8, .9, 1.5, 1.0, 1.5, .9, 1.2])
        cc = lin(c); p.mesh(V, F, 'srf_paint', WHITE, tint=[np.clip(cc * q, 0, 1) for q in k] * 2, uv=[(V[i].x - x, V[i].z - z) for f in F for i in f], smooth=180, wear=0, dirt=0, vary=.04, ao=0)
    beds = []
    for x in (XS[0], XS[2]):
        beds.append(p.box((.58, .78, .06), 'srfw_snow', '#e6f1fc', at=(x, 0, .865), bevel=.02, wonky=.008, wear=0, dirt=0, vary=0))
    for j in range(3):
        for i in range(4):
            tail(XS[0] - .205 + i * .137, -.27 + j * .27, .872 + .0 * j, (.88, .95, 1.03, 1.10)[i], ('#ffd2b0', '#ffe2cc')[j % 2], r.uniform(-.06, .06))
        for i in range(5):
            tail(XS[2] - .215 + i * .107, -.27 + j * .27, .872, .72 + .04 * i, ('#c4fff0', '#dcfff6')[j % 2], r.uniform(-.06, .06))
    # closed crate in the middle: lid, folded blanket, brass dial scale on its back
    lid = [p.box((.66, .275, .03), 'srf_paint', ('#6fb4ff', BL, '#6fb4ff')[i], at=(XS[1], -.29 + i * .29, .888), bevel=.008, dirt=0) for i in range(3)]; load += lid
    for k, (c, w) in enumerate((('#e8483c', .40), ('#f0574a', .385), ('#e8483c', .39))):       # wool, three folds
        o = p.box((.52, w, .040), 'srf_knit', c, at=(XS[1] - .01, -.205, .924 + k * .036), rot=(0, 0, (-1, .6, 0)[k]), bevel=.017, segs=1, wonky=.004, dirt=0, wear=0, vary=.03)
        
        for s in (1, -1):
            for t, wd in ((.165, .055),):
                q = V3(XS[1] - .01 + s * t, -.205, .924 + k * .036)
                if k == 2: face(p, 'srf_knit', '#fff0d8', q + Z * .0225, V3(0, 1, 0), -X, w - .03, wd, .003, ch=.002, wear=0, dirt=0)
                for e in ((1, -1) if wd > .05 else ()): flat(p, [(-wd / 2, -.012), (wd / 2, -.012), (wd / 2, .012), (-wd / 2, .012)], q + V3(0, e * w / 2, 0), X * -e, Z, 'srf_knit', '#fff0d8', out=.002, wear=0, dirt=0)
    sx, sy, sz = XS[1] + .02, .215, .915
    p.lathe([(.150, -.012), (.158, .010), (.146, .040), (.128, .042), (.0005, .036)], 'srf_paint', BR, at=(sx, sy, sz), seg=12, dirt=0, wear=0, smooth=40); flat(p, disc(.124, 12), (sx, sy, sz + .040), X, V3(0, 1, 0), 'srf_paint', WT, wear=0, dirt=0, ao=0)
    flat(p, [(-.010, -.03), (.010, -.03), (.002, .105), (-.002, .105)], (sx, sy, sz + .045), V3(.5, .86, 0), V3(-.86, .5, 0), 'srf_paint', '#e8483c', wear=0, dirt=0, ao=0)
    for i in range(6):
        a = 2 * math.pi * i / 6; flat(p, [(-.006, .090), (.006, .090), (.006, .114), (-.006, .114)], (sx, sy, sz + .043), V3(math.cos(a), math.sin(a), 0), V3(-math.sin(a), math.cos(a), 0), 'srf_paint', '#2a3440', wear=0, dirt=0, ao=0)
    p.tube([(sx + .155, sy, sz + .01), (sx + .215, sy + .01, sz + .012), (sx + .255, sy - .02, sz + .012), (sx + .245, sy - .065, sz + .012), (sx + .205, sy - .06, sz + .012)], [.014, .012, .012, .012, .006], 'srf_paint', BR, seg=5, dirt=0, wear=0)
    # lashings: evenly spaced, of course
    for x in (-.895, -.232, .432, 1.095):
        x = max(-.86, min(1.06, x)); p.tube([(x, -.45, .27), (x, -.458, .60), (x, -.445, .885), (x, -.40, .905), (x, .40, .905), (x, .445, .885), (x, .458, .60), (x, .45, .27)], .015, 'srf_paint', '#ffe0a0', seg=4, caps=False, dirt=0, wear=0)
    for s in (1, -1):
        p.blob(.034, 'srf_paint', '#ffe0a0', at=(-.232, s * .462, .60), scale=(1, .7, 1), sub=1, amp=0, dirt=0, wear=0); p.blob(.034, 'srf_paint', '#ffe0a0', at=(.432, s * .462, .60), scale=(1, .7, 1), sub=1, amp=0, dirt=0, wear=0)
    p.snow_lumps([(-.72, 0, .06, .50, .46, .24), (-.2, 0, .06, .55, .46, .24), (.35, 0, .06, .55, .46, .24), (.85, 0, .06, .38, .46, .24), (-.95, 0, 0, .24, .42, .2), (-.5, -.37, .04, .7, .15, .21), (.6, -.37, .04, .6, .15, .22), (-.4, .37, .04, .7, .15, .22), (.65, .37, .04, .55, .15, .21)], blend=.10, rough=.016, tris=190)
    p.bend(p.snow, lambda v: V3(max(-1.2, min(1.2, v.x)), max(-.52, min(.52, v.y)), v.z))
    p.finish()


# ================================================================ fire barrel
def bi_barrel_fire():
    p = Prop('bi_barrel_fire', kind='repeat', seed=73); r = p.rnd; G = 'glow_ff7a1f'; n = 18; R = .285
    zs = [(.0, 1.0), (.03, 1.03), (.27, 1.0), (.305, 1.055), (.34, 1.0), (.57, 1.0), (.605, 1.055), (.64, 1.0), (.862, 1.0), (.882, 1.05), (.90, 1.03)]
    dents = [(-1.2, .46, .045, .16), (2.0, .16, .05, .15), (.5, .74, .014, .14)]
    def shell(t, z, k):
        d = 0
        for a, h, dp, w in dents:
            u = math.atan2(math.sin(t - a), math.cos(t - a)) * R; d += dp * math.exp(-(u * u + (z - h) ** 2) / (w * w))
        q = R * k - d; return V3(q * math.cos(t), q * math.sin(t), z)
    V, uv = [], []; steel, rust, blue, straw = lin('#c4d0d4'), lin('#e8763c'), lin('#7f9cf0'), lin('#ffc070')
    V = [shell(2 * math.pi * i / n, z, k) for z, k in zs for i in range(n)]
    def col(q):
        q = Vector(q); a = nz(q, 4.5, 2) + .5 * nz(q, 11, 6); c = steel + (rust - steel) * float(sm(-.05, .22, a + .4 * (.40 - q.z)))
        h = q.z + .05 * nz(q, 6, 9); c = c + (straw * .9 - c) * float(sm(.52, .62, h)) * .8; c = c + (blue - c) * float(sm(.62, .72, h)) * .85; return c + (lin('#7a5a66') - c) * float(sm(.78, .87, h)) * .7
    F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(zs) - 1) for i in range(n)]
    p.mesh(V, F, 'srf_paint', WHITE, tint=[col(v) for v in V], uv=[(2 * math.pi * R * ((i % n) + (1 if j in (1, 2) and i % n == 0 else 0) * n) / n, V[i].z) for f in F for j, i in enumerate(f)], smooth=50, wear=0, dirt=.3, vary=0)
    # inside: lit from below
    V, C = [], []
    for q, z, c in ((R * 1.03, .90, .02), (R * .95, .895, .05), (R * .93, .83, .22), (R * .92, .76, .55)):
        V += [V3(q * math.cos(2 * math.pi * i / n), q * math.sin(2 * math.pi * i / n), z) for i in range(n)]; C += [np.array([1, .8, .6]) * c] * n
    p.mesh(V, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)], G, WHITE, tint=C)
    # coals: a lumpy bed, bright in the cracks
    V, C = [V3(0, 0, .80)], [np.ones(3) * .5]
    for k, q in enumerate((.09, .18, .275)):
        for i in range(n):
            t = 2 * math.pi * (i + .5 * (k % 2)) / n; h = nz((q * math.cos(t) * 9, q * math.sin(t) * 9, 0), 1, 5); V.append(V3(q * math.cos(t), q * math.sin(t), .785 + .03 * h)); C.append(np.array([1, .85, .6]) * float(np.clip(.55 - 1.0 * h, .05, 1)))
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + k * n + i, 1 + (k + 1) * n + i, 1 + (k + 1) * n + (i + 1) % n, 1 + k * n + (i + 1) % n) for k in range(2) for i in range(n)]
    p.mesh(V, F, G, WHITE, tint=C)
    for i in range(9):
        t = i * 2.4; q = .05 + .19 * (i / 9) ** .6; p.box((.07, .06, .05), 'srf_paint', '#3d3432', at=(q * math.cos(t), q * math.sin(t), .808), rot=(r.uniform(-20, 20), r.uniform(-20, 20), r.uniform(0, 90)), bevel=0, wonky=.010, wear=0, dirt=0, ao=0)
    # logs: charred, ends still burning
    for (x0, y0), (x1, y1, z1), q in (((.10, .12), (-.15, -.16, 1.02), .050), ((-.14, .10), (.17, -.05, 1.045), .044), ((.0, -.16), (.05, .20, .99), .047)):
        a, b = V3(x0, y0, .76), V3(x1, y1, z1); o = p.tube([a, a.lerp(b, .55), b], [q, q * 1.04, q * .92], 'srf_paint', WHITE, seg=7, caps=False, wear=0, dirt=0, vary=0, ao=.5, smooth=30)
        p.paint(o, fn=lambda v, nn, c, a=a, b=b: c * (lin('#3a2c28') + (lin('#a8683a') - lin('#3a2c28')) * float(sm(.85, 1.0, (Vector(v) - a).length / (b - a).length + .10 * nz(v, 14, 3)))))
        d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); p.mesh([b + d * .004] + [b + (u * math.cos(2 * math.pi * i / 7) + w * math.sin(2 * math.pi * i / 7)) * q * .92 for i in range(7)], [(0, 1 + i, 1 + (i + 1) % 7) for i in range(7)], G, WHITE, tint=[np.array([1, .8, .55]) * .75] + [np.array([1, .7, .5]) * .10] * 7)
    # air holes, punched with something unsuitable
    for z, m, off in ((.45, 7, .2), (.16, 7, .65)):
        for i in range(m):
            t = 2 * math.pi * i / m + off + r.uniform(-.06, .06); o = shell(t, z, 1.0); e = .004; N = V3(math.cos(t), math.sin(t), 0); U = V3(-math.sin(t), math.cos(t), 0); s = r.uniform(.026, .034)
            sh = disc(s, 6, r.random(), r.uniform(.8, 1.15)); flat(p, [(a * 1.55, b * 1.55) for a, b in sh], o + N * e, U, Z, 'srf_paint', '#2a2020', out=.0, wear=0, dirt=0, ao=0, vary=0)
            V = [o + N * (e + .004)] + [o + N * (e + .004) + U * a + Z * b for a, b in sh]; p.mesh(V, [(0, 1 + k, 1 + (k + 1) % 6) for k in range(6)], G, WHITE, tint=[np.array([1, .95, .8])] + [np.array([1, .75, .6]) * .5] * 6)
    # melted ring, refrozen, with the glow lying on it
    m = 20; V, C = [], []
    for q, z, c in ((.25, .012, '#c8693a'), (.34, .014, '#7d6a68'), (.42, .016, '#4f8ea2'), (.475, .012, '#bfe6ee'), (.51, -.02, '#e6f4fa')):
        for i in range(m):
            t = 2 * math.pi * i / m; e = 1 + (.10 * nz((math.cos(t) * 1.6, math.sin(t) * 1.6, 0), 1.3, 7) if q > .4 else 0); V.append((q * e * math.cos(t), q * e * math.sin(t), z)); C.append(lin(c))
    p.mesh(V, [(k * m + i, (k + 1) * m + i, (k + 1) * m + (i + 1) % m, k * m + (i + 1) % m) for k in range(4) for i in range(m)], 'srfw_ice', WHITE, tint=C, smooth=70, wear=0, dirt=0, vary=0, ao=.4)
    p.finish()


# ================================================================ tip-up
def bi_tipup():
    p = Prop('bi_tipup', kind='repeat', seed=79)
    # slats arch a little, so the trampled snow does not swallow them
    for a, L, c in ((28, .50, '#e8b878'), (-28, .50, '#d89f5e')):
        o = p.box((L, .036, .016), 'srf_wood', c, at=(0, 0, .072), bevel=0, dirt=0, wear=0); p.place(o, (0, 0, 0 if a > 0 else .016), (0, 0, a * .42))
    p.box((.05, .05, .11), 'srf_wood', '#c98d4e', at=(0, 0, .055), bevel=0, dirt=0)
    p.cyl(.044, .038, 'srf_paint', '#f2ead8', at=(-.10, 0, .115), rot=(90, 0, 0), seg=8, bevel=0, dirt=0, wear=0); p.cyl(.018, .046, 'srf_paint', '#e8483c', at=(-.10, 0, .115), rot=(90, 0, 0), seg=6, bevel=0, dirt=0, wear=0)
    p.tube([(-.03, 0, .09), (-.012, 0, .28), (-.002, 0, .45), (.0, 0, .60)], [.007, .006, .005, .004], 'srf_paint', '#dfe8ee', seg=3, dirt=0, wear=0)
    # cloth by day, and it seems by night too: a low glow keeps the orange readable at 25 m
    n = 5; V, C = [], []
    for i in range(n + 1):
        t = i / n; w = .038 * math.sin(t * 6.6) * (.25 + t); dz = -.02 * t + .012 * math.sin(t * 5); h = .105 * (1 - t) + .003
        V += [V3(.002 + .285 * t, w, .485 + dz - h), V3(.002 + .285 * t, w * 1.05, .485 + dz + h)]; k = .27 + .13 * math.cos(t * 6.6); C += [np.ones(3) * k * .8, np.ones(3) * k * 1.1]
    F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]
    p.mesh(V + V, F + [tuple(q + len(V) for q in f[::-1]) for f in F], 'glow_ff5a14', WHITE, tint=C + [c * .85 for c in C])
    p.finish()


# ================================================================ what is left of the hockey game
def bi_rink_litter():
    p = Prop('bi_rink_litter', kind='repeat', seed=89); r = p.rnd; WD, BK = '#f0c98c', '#39424d'
    def stick(at, rz, L, cut=False, color=WD, lean=0.0, flip=1, z=.022):
        k0 = len(p.parts)
        s = p.box((L, .034, .026), 'srf_paint', color, at=(L / 2, 0, 0), bevel=.006, wear=.5, dirt=0)
        for q in ((.10, .20), (.36, .03), (.43, .03)):          # grip tape
            if not cut: p.box((q[1], .040, .032), 'srf_paint', '#f8f4ea', at=(L - q[0], 0, 0), bevel=0, dirt=0, wear=0)
        if cut != 'top':
            ca, sa = math.cos(math.radians(128 * flip)), math.sin(math.radians(128 * flip)); tn = lambda x, y, z_: V3(x * ca - y * flip * sa, x * sa + y * flip * ca, z_)
            sh = [(-.02, -.030), (.10, -.036), (.24, -.030), (.285, .012), (.275, .044), (.20, .050), (.05, .040), (-.03, .024)]; m = len(sh)
            V = [tn(x, y, zz) for zz in (-.013, .013) for x, y in sh]
            outward(p.mesh(V, [tuple(range(m)), tuple(range(m, 2 * m))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], 'srf_paint', color, smooth=25, dirt=0, wear=0), tn(.13, .005, 0))
            sh = [(.09, -.041), (.20, -.038), (.20, .056), (.09, .050)]; V = [tn(x, y, zz) for zz in (-.016, .016) for x, y in sh]
            outward(p.mesh(V, [(0, 1, 2, 3), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], 'srf_paint', BK, smooth=25, dirt=0, wear=0), tn(.145, .005, 0))
        if cut:
            e = 0 if cut == 'top' else L
            for i in range(4):
                d = -1 if cut == 'top' else 1; p.tube([(e - d * .01, -.012 + .008 * i, .004 * (i % 2)), (e + d * (.05 + .035 * (i % 3)), -.016 + .011 * i, .006 * (i % 2))], [.009, .001], 'srf_paint', '#fff0cc', seg=3, caps=False, dirt=0, wear=0)
        for o in p.parts[k0:]:
            p.place(o, (0, 0, 0), (0, lean, 0)); p.place(o, (*at, z), (0, 0, rz))
    stick((-.52, -.36), 24, 1.30, z=.020)
    stick((.44, -.40), 127, .62, cut='low', color='#ff8f6a', z=.052, lean=2.0, flip=-1)
    stick((-.08, .28), 141, .55, cut='top', color='#ff8f6a', z=.022)
    p.cyl(.062, .036, 'srf_paint', BK, at=(.64, -.12, .020), seg=12, bevel=.006, dirt=0, wear=.8)
    # glove: palm down, dropped in anger
    GL, k0 = '#4f9df2', len(p.parts)
    p.blob(.085, 'srf_paint', GL, at=(0, 0, .045), scale=(1.05, 1.0, .52), sub=1, amp=.03, dirt=0, wear=0, smooth=70); p.box((.12, .15, .066), 'srf_paint', '#f8f4ea', at=(-.12, 0, .038), bevel=.018, dirt=0, wear=0)
    for i in range(4):
        p.tube([(.05, -.055 + i * .037, .05), (.11, -.062 + i * .042, .052), (.155 - .012 * abs(i - 1.5), -.066 + i * .045, .030)], [.022, .022, .015], 'srf_paint', (GL, '#3a83d8')[i % 2], seg=5, dirt=0, wear=0, smooth=70)
    p.tube([(-.02, .06, .04), (.03, .115, .04), (.075, .125, .028)], [.024, .023, .014], 'srf_paint', '#3a83d8', seg=5, dirt=0, wear=0, smooth=70)
    for o in p.parts[k0:]:
        p.place(o, (.56, .33, 0), (0, 0, 205))
    # hat, sat on by at least one skater
    K = 'srf_knit'; k0 = len(p.parts); V, C = [], []; n = 12      # lying on its side, pressed flat
    for x, w, h, c in ((-.150, .128, .078, 0), (-.145, .140, .092, 0), (-.085, .140, .094, 0), (-.080, .126, .080, 0), (-.0795, .126, .080, 1), (-.035, .124, .080, 1), (-.0345, .124, .080, 2), (.005, .112, .076, 2), (.0055, .112, .076, 1), (.045, .090, .068, 1), (.0455, .090, .068, 2), (.085, .045, .048, 2), (.095, .012, .030, 2)):
        for i in range(n):
            t = 2 * math.pi * i / n; V.append((x + .010 * math.sin(3 * t + 1), w * math.cos(t), h / 2 + h / 2 * math.sin(t) * (1 - .12 * math.cos(2 * t)))); C.append(lin(('#ffd35a', '#fff2d8', '#ff5a48')[c]))
    m = len(V) // n; F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(m - 1) for i in range(n)] + [tuple(range(n)), tuple((m - 1) * n + i for i in range(n))[::-1]]
    outward(split(p, V, F, K, WHITE, [(V[i][0], V[i][1] + V[i][2]) for f in F for i in f], C, smooth=50, wear=0, dirt=0, vary=0, ao=.6), (-.03, 0, .04))
    p.blob(.042, K, '#fff2d8', at=(.135, .015, .040), sub=1, amp=.16, dirt=0, wear=0, vary=0)
    for o in p.parts[k0:]:
        p.place(o, (-.62, .22, 0), (0, 0, 40))
    # skate cuts: long pale arcs with tapering ends
    V, F, C = [], [], []
    for cx, cy, R, a0, a1 in ((-.2, -1.35, 1.32, 1.12, 2.02), (-.15, -1.28, 1.32, 1.02, 1.80), (1.5, .5, 1.35, 2.75, 3.62), (.1, 1.9, 1.95, 4.45, 5.05), (-1.4, .3, 1.15, -.55, .42), (.2, .05, .42, .3, 2.3), (.24, .02, .46, .5, 2.0)):
        n = 8; b = len(V)
        for i in range(n + 1):
            t = i / n; a = a0 + (a1 - a0) * t; w = .0095 * math.sin(math.pi * min(1, max(0, t))) ** .6 + .0008
            for s in (-1, 1):
                x, y = cx + (R + s * w) * math.cos(a), cy + (R + s * w) * math.sin(a); V.append((max(-.9, min(.9, x)), max(-.6, min(.6, y)), .006)); C.append(np.ones(3) * (.75 + .25 * math.sin(math.pi * t)))
        F += [(b + 2 * i, b + 2 * i + 1, b + 2 * i + 3, b + 2 * i + 2) for i in range(n)]
    o = p.mesh(V, F, 'srfw_snow', '#f2f9ff', tint=C, wear=0, dirt=0, vary=0, ao=0)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces:
        f.normal_update()
        if f.normal.z < 0: f.normal_flip()
    bm.to_mesh(o.data); bm.free()
    p.finish()


# ================================================================ boathouse, 35 m away and further
def bi_boathouse():
    p = Prop('bi_boathouse', kind='hero', seed=97); r = p.rnd; W, G = 'srf_wood', 'glow_ffa94d'
    XC, HW, Y0, Y1, E, RZ = -.95, 2.85, 1.3, 6.9, 2.75, 5.0; PL = ['#f08060', '#d86c50', '#ff9a74', '#c8604a', '#e8906c']; DK = '#5a2c22'
    dx0, dx1, dh = XC - 1.75, XC + 1.45, 2.35         # the boat door
    top = lambda x: RZ - abs(x - XC) * (RZ - E) / HW
    # carcass with a hole in the front
    q = [(XC - HW, Y1, 0), (XC + HW, Y1, 0), (XC + HW, Y1, E), (XC, Y1, RZ), (XC - HW, Y1, E), (XC - HW, Y0, 0), (XC + HW, Y0, 0), (XC + HW, Y0, E), (XC, Y0, RZ), (XC - HW, Y0, E)]
    p.mesh(q, [(4, 3, 2, 1, 0), (1, 2, 7, 6), (5, 9, 4, 0)], W, DK, dirt=0, wear=0)
    p.mesh([(XC - HW, Y0, 0), (dx0, Y0, 0), (dx0, Y0, dh), (dx1, Y0, dh), (dx1, Y0, 0), (XC + HW, Y0, 0), (XC + HW, Y0, E), (XC, Y0, RZ), (XC - HW, Y0, E)], [(0, 1, 2, 8), (2, 3, 7, 8), (3, 4, 5, 6), (3, 6, 7)], W, DK, dirt=0, wear=0)
    for i in range(12):
        x = XC - HW + (i + .5) * 2 * HW / 12; z1 = min(top(x - .2), top(x + .2)) + .10; face(p, W, r.choice(PL), (x, Y1, z1 / 2), Z, X, z1, 2 * HW / 12 - .035, .05, ch=.02, wear=.5, dirt=.6, vary=.2)
    # inside: warm walls, brightest around a lamp that hangs out of sight
    lamp = V3(XC - .6, 3.2, 1.9); gl = lambda v: np.array([1, .86, .62]) * float(np.clip(.95 / (1 + ((Vector(v) - lamp).length / 1.3) ** 2.2), .03, 1))
    def lit(a, b, c, d, n=5, k=1.0):
        a, b, c, d = map(Vector, (a, b, c, d)); V = [a.lerp(b, i / n).lerp(d.lerp(c, i / n), j / n) for j in range(n + 1) for i in range(n + 1)]
        p.mesh(V, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], G, WHITE, tint=[gl(v) * k * (.75 + .25 * (round(v.x * 3) % 2)) for v in V])
    yb = 4.4; lit((dx0, yb, 0), (dx1, yb, 0), (dx1, yb, dh), (dx0, yb, dh)); lit((dx0, Y0, 0), (dx0, yb, 0), (dx0, yb, dh), (dx0, Y0, dh), 4, .8); lit((dx1, yb, 0), (dx1, Y0, 0), (dx1, Y0, dh), (dx1, yb, dh), 4, .8); lit((dx0, Y0, .02), (dx1, Y0, .02), (dx1, yb, .02), (dx0, yb, .02), 4, .5); lit((dx0, yb, dh), (dx1, yb, dh), (dx1, Y0, dh), (dx0, Y0, dh), 3, .5)
    # shapes against the light: a canoe on ropes, oars, barrel, shelf
    p.tube([(dx0 + .15, 3.4, 1.95), (dx0 + .6, 3.4, 1.72), (dx0 + 1.5, 3.4, 1.66), (dx0 + 2.4, 3.4, 1.72), (dx0 + 2.85, 3.4, 1.95)], [.03, .20, .27, .20, .03], W, '#6a3a24', seg=7, dirt=0, wear=0); [p.tube([(dx0 + x, 3.4, 1.6), (dx0 + x, 3.4, dh)], .02, W, '#3a2418', seg=3, caps=False, dirt=0, wear=0) for x in (.8, 2.2)]
    p.cyl(.30, .8, W, '#6a4028', at=(dx0 + .5, 3.6, .4), seg=9, dirt=0); p.box((.9, .5, .75), W, '#6a4028', at=(dx1 - .7, 3.9, .37), bevel=0, dirt=0); p.tube([(dx1 - 1.5, 4.0, 0), (dx1 - 1.3, 4.3, 1.5)], .04, W, '#6a4028', seg=4, dirt=0, wear=0)
    # plank skins
    x = XC - HW
    while x < XC + HW - .1:
        w = min(r.uniform(.34, .48), XC + HW - x); c = x + w / 2; z1 = min(top(x), top(x + w)) + .10; lo = dh + .06 if dx0 - .1 < c < dx1 + .1 else r.uniform(0, .08)
        face(p, W, r.choice(PL), (c, Y0, (z1 + lo) / 2), Z, -X, z1 - lo, w - .035, .05 + r.uniform(-.015, .02), ch=.02, wear=.5, dirt=.6, vary=.2); x += w
    for s in (1, -1):
        y = Y0
        while y < Y1 - .1:
            w = min(r.uniform(.44, .62), Y1 - y); lo = r.uniform(0, .1); face(p, W, r.choice(PL), (XC + s * HW, y + w / 2, (E + lo) / 2), Z, V3(0, -s, 0), E - lo, w - .035, .05 + r.uniform(-.015, .02), ch=.02, wear=.5, dirt=.6, vary=.2); y += w
        face(p, W, '#e8d6b4', (XC + s * (HW - .02), Y0 - .05, E / 2), Z, -X, E, .20, .05, wear=.4, dirt=.4)
    for s in (1, -1):
        face(p, W, '#e8d6b4', ((dx0 if s < 0 else dx1) + s * .08, Y0 - .04, dh / 2), Z, -X, dh, .18, .07, wear=.4, dirt=.4)
    face(p, W, '#e8d6b4', ((dx0 + dx1) / 2, Y0 - .04, dh + .09), X, Z, dx1 - dx0 + .5, .22, .09, wear=.4, dirt=0)
    # doors: one shut, one hanging off, folded back
    def leaf(M, w):
        k0 = len(p.parts)
        for i in range(4):
            p.box((w / 4 - .025, .06, dh - .12), W, ('#5fb0a0', '#52a092', '#6cc0ae', '#529a8c')[i], at=((i + .5) * w / 4, 0, dh / 2), bevel=0, wear=.5, dirt=.6, vary=.16)
        for z in (.45, dh - .45): p.box((w - .1, .04, .16), W, '#e8d6b4', at=(w / 2, -.05, z), bevel=0, dirt=.3)
        L = math.hypot(w - .3, dh - 1.0); p.box((L, .035, .13), W, '#e8d6b4', at=(w / 2, -.05, dh / 2), rot=(0, -math.degrees(math.atan2(dh - 1.0, w - .3)), 0), bevel=0, dirt=.3)
        for o in p.parts[k0:]: o.data.transform(M)
    leaf(Matrix.Translation((dx1 - 1.32, Y0 - .10, .03)), 1.36)
    leaf(Matrix.Translation((dx0 - .05, Y0 - .10, .06)) @ Matrix.Rotation(math.radians(-118), 4, 'Z') @ Matrix.Rotation(math.radians(3), 4, 'Y'), 1.55)
    # gable: round window, fish sign
    V = [(XC, Y0 - .09, 3.75)] + [(XC + a, Y0 - .09, 3.75 + b) for a, b in disc(.36, 10)]; p.mesh(V, [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)], G, WHITE, tint=[np.ones(3) * .8] + [np.array([1, .85, .6]) * .4] * 10)
    p.tube([(XC + .40 * math.cos(t), Y0 - .10, 3.75 + .40 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 11)], .06, W, '#e8d6b4', seg=4, caps=False, dirt=0, wear=0); face(p, W, '#e8d6b4', (XC, Y0 - .10, 3.75), X, Z, .74, .05, .03, ch=.01, dirt=0); face(p, W, '#e8d6b4', (XC, Y0 - .10, 3.75), Z, -X, .74, .05, .03, ch=.01, dirt=0)
    fish(p, W, '#f4ead0', (XC - .05, Y0 - .09, 2.94), X, Z, 1.25, out=.03, tall=.62, ao=.4)
    for s, y in ((1, 3.2), (-1, 4.4)):
        N = V3(s, 0, 0); O = V3(XC + s * (HW + .07), y, 1.55); U = V3(0, s, 0); k0 = len(p.parts); window(p, O, U, Z, 1.0, .85, '#ffffff', frame='#e8d6b4', fw=.12, t=.06, nu=3, nv=3); glow(p.parts[k0:], G)
    # sagging roof
    R = []; ov = .42; L = math.hypot(HW + ov, (RZ - E) * (HW + ov) / HW); a = math.degrees(math.atan2(RZ - E, HW)); ym, yl = (Y0 + Y1) / 2, Y1 - Y0 + 1.1
    for s in (1, -1):
        o = p.box((L, yl, .12), W, '#6a4030', at=(XC + s * (HW + ov) / 2, ym, RZ + .12 - (HW + ov) / 2 * (RZ - E) / HW), rot=(0, s * a, 0), bevel=0, dirt=0); p.tess(o, 1.4); R.append(o)
    sag = lambda v: v + V3(0, 0, -(.42 * max(0, 1 - ((v.y - ym) / (yl / 2)) ** 2)) * float(np.clip(1.15 - abs(v.x - XC) / (HW + 1.6), 0, 1)))
    p.bend(R, sag)
    for s in (1, -1):       # barge boards
        A, B = V3(XC, Y0 - .56, RZ + .10), V3(XC + s * (HW + ov), Y0 - .56, RZ + .10 - (HW + ov) * (RZ - E) / HW); d = (B - A).normalized(); face(p, W, '#e8d6b4', (A + B) / 2, d * s, d.cross(V3(0, 1, 0)) * (1 if (d * s).cross(d.cross(V3(0, 1, 0))).y < 0 else -1), (B - A).length, .22, .05, wear=.4, dirt=0)
    p.cyl(.17, 1.5, W, '#7d868e', at=(XC + 1.35, 5.2, 4.6), seg=8, dirt=0); pc = p.cyl(.27, .18, W, '#7d868e', r2=.05, at=(XC + 1.35, 5.2, 5.4), seg=8, dirt=0)
    # dock
    DX = 1.55; pos = []; dk = []; posts = []
    n = 15
    for i in range(n):
        y = Y0 - .35 - i * .50; dk.append(p.box((1.55 + r.uniform(-.08, .08), .44, .09), W, r.choice(('#b08e6c', '#9a7a5c', '#c4a27e')), at=(DX + r.uniform(-.04, .04), y, .62 + .05 * math.sin(i * .9)), rot=(r.uniform(-3, 3), r.uniform(-2, 2) + 2.5 * math.sin(i * .5), r.uniform(-4, 4)), bevel=0, dirt=0, vary=.2))
    p.drop(dk.pop(9))      # one plank went swimming
    for s in (1, -1):
        p.box((.12, 7.4, .16), W, '#7a5a42', at=(DX + s * .58, Y0 - .35 - 3.5, .50), bevel=0, dirt=0)
        for i in range(5):
            y = Y0 - .5 - i * 1.7; h = 1.0 + r.uniform(0, .45); posts.append(p.tube([(DX + s * .80 + r.uniform(-.1, .1), y + r.uniform(-.08, .08), -.1), (DX + s * .80 + r.uniform(-.12, .12), y + r.uniform(-.1, .1), h)], [.12, .105], W, '#8a6a4e', seg=6, dirt=.2, wear=0))
    ly = Y0 - 7.05       # the lamp at the end
    lp = p.tube([(DX + .55, ly, .5), (DX + .50, ly, 1.8), (DX + .55, ly, 2.75), (DX + .38, ly, 3.0), (DX + .10, ly, 2.92)], [.075, .06, .055, .045, .04], W, '#7a5a42', seg=6, dirt=0, wear=0)
    lamp_bulb(p, (DX + .10, ly, 2.62), .16, '#ffffff'); glow(p.parts[-1], G); lc = p.cyl(.24, .16, W, '#5a666e', r2=.05, at=(DX + .10, ly, 2.84), seg=8, dirt=0); p.cyl(.13, .05, W, '#5a666e', at=(DX + .10, ly, 2.42), seg=8, bevel=0, dirt=0)
    # rowing boat, frozen in at an angle. The crew has not noticed.
    M = Matrix.Translation((-2.15, -2.6, .12)) @ Matrix.Rotation(math.radians(28), 4, 'Z') @ Matrix.Rotation(math.radians(11), 4, 'X') @ Matrix.Rotation(math.radians(-7), 4, 'Y')
    st = ((-1.75, .06, .82, .25), (-1.35, .46, .68, .0), (-.6, .72, .58, -.12), (.3, .74, .56, -.12), (1.1, .62, .60, -.05), (1.6, .48, .66, .05)); m = 7; V, C = [], []
    for x, w, t, b in st:
        for k in range(m):
            a = math.pi * k / (m - 1); V.append(V3(x, -w * math.cos(a), t - (t - b) * math.sin(a) ** .7)); C.append(lin('#f4ead0') if k in (0, m - 1) else lin('#4f9df2') if k in (1, m - 2) else lin('#f4ead0') * .8)
    F = [(i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k) for i in range(len(st) - 1) for k in range(m - 1)]; F.append(tuple((len(st) - 1) * m + k for k in range(m)))
    hull = p.mesh(V, F, W, WHITE, tint=C, uv=[(V[i].x, V[i].y + V[i].z) for f in F for i in f], smooth=40, dirt=0, wear=0); outward(hull, (0, 0, .75)); hull.data.transform(M)
    for s in (1, -1):
        g = p.tube([(x, s * w, t) for x, w, t, b in st], .045, W, '#c46a3a', seg=5, dirt=0, wear=0); g.data.transform(M)
    at = lambda *v: tuple(M @ Vector(v))
    p.tube([at(-.1, .3, 1.05), at(.05, 1.0, .85), at(.35, 2.1, .30)], [.03, .035, .035], W, '#e8b878', seg=5, dirt=0, wear=0); o = p.box((.10, .62, .20), W, '#e8b878', at=(.42, 2.32, .20), rot=(-28, 0, -14), bevel=0, dirt=0); o.data.transform(M)
    p.tube([at(.15, -.25, 1.15), at(-.15, -.6, 1.05), at(-.35, -.95, .95)], .025, W, '#5a3a28', seg=4, dirt=0, wear=0)
    p.snow_lumps([(*at(-.5, 0, .45), .95, .60, .26), (*at(.8, 0, .45), .85, .56, .26), (*at(-1.2, 0, .5), .45, .36, .22)], blend=.18, rough=.03, tris=220)
    p.snow_lumps([(*at(.25, 0, .85), .44, .44, .42), (*at(.2, 0, 1.42), .31, .31, .30)], blend=.05, rough=.015, floor=.3, tris=190)
    h = Vector(at(.2, 0, 1.42)); fr = (h - Vector(at(1.2, 0, 1.42))); fr = V3(.25, -1, 0).normalized(); sd = V3(fr.y, -fr.x, 0) * -1
    p.nails([h + fr * .30 + sd * s * .10 + Z * .07 for s in (1, -1)], r=.045, normal=fr, mat=W, color='#20242a'); p.tube([h + fr * .28, h + fr * .62 - Z * .03], [.055, .005], W, '#ff8a35', seg=5, dirt=0, wear=0)
    hat = [p.cyl(.36, .05, W, '#3f4a5a', at=h + Z * .26, seg=9, bevel=0, dirt=0), p.cyl(.24, .26, W, '#3f4a5a', at=h + Z * .40, seg=9, bevel=0, dirt=0)]
    # broken ice round the boat
    for i in range(9):
        t = i * .7; c = V3(-2.15, -2.6, 0) + Matrix.Rotation(math.radians(28), 3, 'Z') @ V3(2.0 * math.cos(t), 1.05 * math.sin(t), .10); chunk(p, (r.uniform(.4, .7), r.uniform(.3, .5), .16), c, (r.uniform(-22, 22), r.uniform(-22, 22), r.uniform(0, 90)))
    # icicles: big ones, off both eaves and the door head
    ez = E - ov * (RZ - E) / HW; tips = []
    for s in (1, -1):
        for i in range(17):
            y = Y0 - .5 + i * (yl - .1) / 17; v = sag(V3(XC + s * (HW + ov - .03), y, ez + .06)); tips.append((v, .045, r.uniform(.18, .62)))
    tips += [((dx0 + i * .4 + r.uniform(0, .15), Y0 - .12, dh + .0), .035, r.uniform(.12, .38)) for i in range(8)]
    points(p, tips, 'srfw_ice', '#d8f0fa')
    # snow
    p.snow_cap(R, depth=.42, overhang=.40, angle=66, bank=0, tris=560); p.snow_cap(pc, depth=.12, overhang=.3, angle=70, tris=50); p.snow_cap(hat, depth=.06, overhang=.2, tris=60)
    p.snow_cap(dk + posts, under=[lc, lp] + R, depth=.13, overhang=.35, bridge=1.0, tris=460); p.snow_cap(lc, depth=.08, overhang=.3, angle=70, tris=40)
    p.snow_drift([o for o in p.parts[:2]], height=.55, reach=1.0, tris=170)
    p.bend(p.snow[-1], lambda v: V3(v.x, v.y, v.z - .42 * float(sm(dx0 - .1, dx0 + .5, v.x) * sm(dx1 + .1, dx1 - .5, v.x)) * (v.y < Y0 + 3)))      # they still open the door
    p.finish(budget=5000)
