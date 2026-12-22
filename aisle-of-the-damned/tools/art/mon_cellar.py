"""The packs of the Root Cellar (docs/DUNGEONS-2.md): hollow tater, spud brute, sproutling guard, brine slime.

The vegetables nobody ate. Three are built with the kit of monlib_b (sculpted skins, legs that keep their feet); the
slime needs see-through skin and is built with monlib_a. Hard parts come from Sculta (tools/art/sculta/cellar/).
Besides the five shared clips each has 'cast' (js/monanim.js plays it while the fighter is casting).
"""
import math, os, random
import monlib_a as A_
from monlib_b import *
from monlib import _rotm

CELLAR = os.path.join(monlib.HERE, 'sculta', 'cellar')
_GLB = {}


def part(m, name, M, bone, cols, mats, thr=40, only=None, wear=None):
    """Put a Sculta model (tools/art/sculta/cellar/<name>.glb) on a bone. cols / mats: {part name prefix: value}; a colour
    may be fn(point in the model's own space) -> colour. Returns the pieces."""
    if name not in _GLB:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(CELLAR, name + '.glb')); bpy.context.view_layer.update(); got = []
        for ob in sorted((o for o in bpy.data.objects if o not in before and o.type == 'MESH'), key=lambda o: o.name):
            bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=rad(1.0), verts=bm.verts, edges=bm.edges); bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
            bm.verts.index_update(); got.append((ob.name, [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])); bm.free()
        for o in [o for o in bpy.data.objects if o not in before]:
            bpy.data.objects.remove(o)
        _GLB[name] = got
    out = []
    for nm, vs, fs in _GLB[name]:
        key = next((k for k in sorted(cols, key=len, reverse=True) if nm.startswith(k)), None)
        if key is None or (only and not nm.startswith(only)):
            continue
        bm = bmesh.new(); bv = [bm.verts.new(v) for v in vs]
        for f in fs:
            bm.faces.new([bv[i] for i in f])
        c = cols[key]; pc = m._add(bm, c(vs[0]) if callable(c) else c, bone, mats.get(key, mats['']), None, thr, M)
        if callable(c):
            pc['vc'] = [c(v) for v in vs]
        out.append(pc)
    return out


def at(o, z, y):
    """Matrix that stands a model at o with its own +Z along z and +Y near y."""
    return Matrix.Translation(V(o)) @ frame_zy(z, y).to_4x4()


def cyc(t, a, b_, c, d):
    """0 before a, 1 from b to c, 0 after d."""
    return seg(t, a, b_) * (1 - seg(t, c, d))


def rope_belt(m, c, rx, ry, r, col, bone, n=20, wob=0.0, seed=1, mat='srfw_canvas'):
    """A rope round a waist. (m.belt feels its way in from outside and would go round the arms as well.)"""
    c = V(c); rnd = random.Random(seed); k0 = rnd.random() * 6
    for lane, (dz, dr) in enumerate(((0.5, 0.0), (-0.5, 0.004))):
        pts = [c + V((math.cos(a) * (rx + dr), math.sin(a) * (ry + dr), dz * r * 1.7 + wob * math.sin(a * 2 + k0 + lane))) for a in (math.tau * i / n for i in range(n + 1))]
        m.tube(pts, r, col if lane else dark(col, 0.78), bone, fuse=None, mat=mat, n=5, sub=1)


# ------------------------------------------------------------------ mon_hollow_tater
# Whatever ate the inside left the eyes. A potato husk, scooped out from the top like a baked one, grey within, and the
# eyes have all moved into the hollow to look at you together. It keeps a tally on its own skin.

@model('mon_hollow_tater', tris=8800, size=1.35)
def mon_hollow_tater(m):
    b(m)
    SK = 'srfw_hide'; SP = 'srfw_skin'
    PEEL = C('#a8703a'); PEELL = C('#d6a05c'); PEELD = C('#5e3a22'); GREY = C('#85809a'); GREYD = C('#3a3450'); RIM = C('#d9d2c6'); WHT = C('#e6e2cc'); GRN = C('#b9c68a'); VIO = C('#b0489e'); EYE = C('#7fe6ff'); INK = C('#0e0c14')
    m.dirt = (C('#4a3322'), 0.22, 0.5); m.alias = {'srfw_bone': SP, 'srfw_leaf': SP}; m.cavity = 0.42
    c = V((0, 0.03, 0.84)); ax = V((0, -0.66, 0.75)).normalized(); X = V((1, 0, 0)); U = V((0, ax.z, -ax.y))          # U: the high side of the rim
    PR = [(-0.44, 0.12), (-0.41, 0.24), (-0.3, 0.355), (-0.12, 0.425), (0.06, 0.435), (0.2, 0.405), (0.3, 0.37)]            # outer radius by height along the axis
    Rad = lambda h: next((r0 + (r1 - r0) * (h - h0) / (h1 - h0) for (h0, r0), (h1, r1) in zip(PR, PR[1:]) if h <= h1), PR[-1][1])
    on = lambda h, phi, d=0.0: c + ax * h + (X * math.cos(rad(phi)) + U * math.sin(rad(phi))) * (Rad(h) + d)
    m.bone('body', (0, 0.06, 0.6)); m.bone('eyes', c - ax * 0.12, 'body')
    for k in 'ABC':
        m.bone('eye' + k, c, 'eyes')
    stumps(m, (0.17, 0.08, 0.5), (0.36, -0.06, 0.4), (0.33, 0.03, 0.07), 0.13, 0.08)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.38, 0.02, 0.82), 'body'); m.bone('fore' + nm, (sx * 0.68, 0.0, 0.66), 'arm' + nm); m.bone('hand' + nm, (sx * 0.72, -0.36, 0.74), 'fore' + nm)
        for i in range(4):
            m.bone('f%d%s' % (i, nm), (sx * (0.72 + (i - 1.5) * 0.045), -0.42, 0.76 + (0.03 if i in (1, 2) else 0)), 'hand' + nm)
    # ---- the husk: one turned shell, outside and in, then lumps
    g = m.group('husk', voxel=0.0165, tris=3300, smooth=2, cavity=0.45)
    m.lathe([(0, -0.46)] + [(r, h) for h, r in PR] + [(0.33, 0.315), (0.305, 0.28), (0.325, 0.18), (0.335, 0.04), (0.3, -0.1), (0.2, -0.19), (0, -0.21)], PEEL, 'body', base=c, axis=ax, n=30, fuse=g, mat=SK, thr=180)
    m.ell((0.03, 0.12, 0.52), (0.3, 0.27, 0.17), PEEL, 'body', fuse=g, mat=SK, sub=3); m.ell((-0.24, 0.24, 0.92), (0.17, 0.17, 0.2), PEEL, 'body', fuse=g, mat=SK, sub=3); m.ell((0.3, 0.12, 0.66), (0.14, 0.16, 0.16), PEEL, 'body', fuse=g, mat=SK, sub=3)
    aN, xN, uN, cN = (np.array(tuple(q)) for q in (ax, X, U, c))

    def cyl_(P_):
        q = P_ - cN; h = q @ aN; x = q @ xN; u = q @ uN; return h, np.hypot(x, u), np.arctan2(u, x)
    def rim(P_, N_):                                   # the edge is torn: teeth of peel, deep bites, higher at the back
        h, r, a = cyl_(P_); k = sstep(h, 0.12, 0.3)
        w = 0.075 * np.abs(((a * 11 / math.tau + 0.35 * np.sin(a * 3)) % 1.0) * 2 - 1) + 0.05 * np.sin(a * 2 + 0.6) + 0.03 * np.sin(a * 5 + 2)
        return np.outer(k * w, aN)
    m.sculpt(g, rim)
    m.sculpt(g, s_lumps(4.2, 0.03, seed=4)); m.sculpt(g, s_ridge(9, 0.006, seed=3))
    def inside(P_):
        h, r, a = cyl_(P_); ro = np.interp(h, [q[0] for q in PR], [q[1] for q in PR]) - 0.045
        return np.where(h > -0.235, sstep(ro - r, -0.012, 0.012), 0.0), h, a
    tally = [([on(-0.1 + 0.02 * (i % 2), 306 + i * 8.5), on(0.12 - 0.015 * (i % 3), 304 + i * 8.5)]) for i in range(4)] + [[on(-0.08, 299), on(0.1, 339)]] + [[on(-0.08 + 0.01 * i, 214 + i * 8.5), on(0.1, 212 + i * 8.5)] for i in range(3)]
    for q in tally:
        m.sculpt(g, s_groove(q, 0.013, 0.022))
    dimples = [on(0.02, 160), on(-0.2, 20), on(0.05, 62), on(-0.05, 118), on(-0.3, 250), on(0.14, 5)]
    for d in dimples:
        m.sculpt(g, s_bulge(d, 0.05, -0.028))

    def paint(P_, C_):
        k, h, a = inside(P_)
        n = fbm(P_, 7, 3, 5)[:, None]; C_ = C_ * (1 + 0.28 * n); C_ = C_ + (np.array(PEELL) - C_) * (np.clip(vnoise(P_ * (1, 1, 1.0), 13, 9), 0, 1) * 0.5)[:, None]
        for q in tally:
            a_, b2 = (np.array(tuple(z)) for z in q); ab = b2 - a_; tt = np.clip(((P_ - a_) @ ab) / (ab @ ab), 0, 1); dd = np.linalg.norm(P_ - a_ - np.outer(tt, ab), axis=1)
            C_ = C_ + (np.array(PEELD) * 0.55 - C_) * np.exp(-(dd / 0.013) ** 2)[:, None]
        for z in dimples:
            dd = np.linalg.norm(P_ - np.array(tuple(z)), axis=1); C_ = C_ + (np.array(PEELD) - C_) * (0.8 * np.exp(-(dd / 0.04) ** 2))[:, None]
        inn = np.array(GREYD) + (np.array(GREY) - np.array(GREYD)) * sstep(h, -0.15, 0.24)[:, None]; inn = inn * (1 + 0.3 * n)
        inn = inn + (np.array(RIM) - inn) * (sstep(h, 0.2, 0.3))[:, None]
        return C_ + (inn - C_) * k[:, None]
    m.pattern(g, paint)
    # ---- sprouts: arms, legs, stalks. Pale things that grew in the dark, violet at the tips
    s = m.group('sprout', voxel=0.0125, tris=2500, smooth=2, cavity=0.3)

    def grow(p0, L, c0=GRN, c1=WHT, c2=VIO):          # colour by distance from the husk
        p0 = V(p0); return lambda v, col: mix(c0, c1, min(1, (v - p0).length / L * 2)) if (v - p0).length < L * 0.6 else mix(c1, c2, min(1, ((v - p0).length / L - 0.6) / 0.4) ** 1.4)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        q = lambda x, y, z: V((sx * x, y, z))
        with m.paintfn(grow(q(0.36, 0.02, 0.82), 0.98)):
            m.tube([q(0.33, 0.05, 0.84), q(0.42, 0.02, 0.82), q(0.57, 0.02, 0.77), q(0.68, 0.0, 0.66), q(0.735, -0.16, 0.65), q(0.72, -0.33, 0.73), q(0.72, -0.39, 0.755)], [0.075, 0.058, 0.046, 0.053, 0.04, 0.036, 0.05], WHT, fuse=s, mat=SP, n=8, bones=['body', 'arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm, 'hand' + nm, 'hand' + nm])
            m.ell(q(0.72, -0.385, 0.755), (0.062, 0.05, 0.05), WHT, 'hand' + nm, fuse=s, mat=SP)
            for i in range(4):
                x0 = 0.72 + (i - 1.5) * 0.045; x1 = 0.72 + (i - 1.5) * 0.085; L = (0.19, 0.24, 0.23, 0.17)[i]
                m.tube([q(x0, -0.39, 0.765), q(x0 + (x1 - x0) * 0.7, -0.43, 0.775 + L * 0.42), q(x1, -0.40, 0.76 + L), q(x1 + (i - 1.5) * 0.012, -0.44, 0.765 + L * 1.25)], [0.027, 0.023, 0.018, 0.009], WHT, 'f%d%s' % (i, nm), fuse=s, mat=SP, n=6, sub=1)
            m.tube([q(0.68, -0.37, 0.745), q(0.62, -0.43, 0.76), q(0.585, -0.45, 0.82)], [0.027, 0.02, 0.01], WHT, 'hand' + nm, fuse=s, mat=SP, n=6, sub=1)
        with m.paintfn(grow(q(0.17, 0.08, 0.5), 0.78)):
            m.tube([q(0.13, 0.09, 0.56), q(0.2, 0.06, 0.5), q(0.36, -0.06, 0.4), q(0.37, -0.03, 0.24), q(0.33, 0.03, 0.08)], [0.085, 0.066, 0.057, 0.043, 0.047], WHT, fuse=s, mat=SP, n=8, bones=['body', 'leg' + nm, 'shin' + nm, 'shin' + nm, 'foot' + nm])
            for x, y in ((-0.1, -0.15), (0.03, -0.2), (0.14, -0.1), (0.03, 0.14)):
                m.tube([q(0.33, 0.03, 0.07), q(0.33 + x * 0.6, 0.03 + y * 0.6, 0.05), q(0.33 + x * 1.1, 0.03 + y * 1.1, 0.014)], [0.043, 0.027, 0.011], WHT, 'foot' + nm, fuse=s, mat=SP, n=6, sub=1)
        for (p, d, bn) in ((q(0.57, 0.02, 0.77), (sx * 0.3, 0.4, 1), 'arm' + nm), (q(0.73, -0.14, 0.66), (sx * 1, 0.1, -0.3), 'fore' + nm), (q(0.36, -0.06, 0.4), (sx * 0.4, -1, 0.5), 'shin' + nm)):       # buds on the joints
            m.cone(p, V(p) + V(d).normalized() * 0.1, 0.03, 0.003, VIO, bn, n=5, mat=SP)
    # ---- the eyes, all of them. (x, up, height, radius, group); the big two are the ones doing the counting
    E = [(-0.13, -0.05, 0.2, 0.088, 'A'), (0.115, 0.0, 0.25, 0.105, 'B'), (-0.01, 0.17, 0.2, 0.062, 'C'), (-0.2, 0.13, 0.11, 0.054, 'B'), (0.225, 0.15, 0.13, 0.05, 'A'), (0.0, -0.17, 0.15, 0.056, 'C'), (-0.235, -0.09, 0.08, 0.044, 'C'), (0.215, -0.14, 0.12, 0.052, 'C'), (0.09, 0.245, 0.09, 0.04, 'B'), (-0.1, 0.25, 0.06, 0.036, 'A')]

    def look(p, r, d, bn, pup=0.44, lid=None, drop=0.3, tilt=0):
        d = V(d).normalized(); eyeball(m, p, r, d, bn, glow=EYE, lid=lid, lid_drop=drop, lid_ang=tilt, lidmat=SK)
        m.lathe([(r * pup, 0), (r * pup * 0.75, r * 0.13), (0, r * 0.17)], INK, bn, base=V(p) + d * r * 0.93, axis=d, n=8, mat=SP, thr=180)
    for i, (x, u, h, r, k) in enumerate(E):
        p = c + X * x + U * u + ax * h; d = V((-x * 0.55, -1, 0.42 + 0.1 * (i % 3)))
        look(p, r, d, 'eye' + k, 0.5 if i < 2 else 0.42, GREY if i in (0, 1, 5) else None, 0.42 if i == 0 else 0.26, -12 if i == 0 else 10)
        with m.paintfn(lambda v, col: mix(GREYD, WHT, max(0, min(1, ((v - c).dot(ax) + 0.2) / 0.4)))):
            m.tube([c + X * x * 0.45 + U * u * 0.45 - ax * 0.24, c + X * x * 0.8 + U * u * 0.7 + ax * (h * 0.4 - 0.1), p - V(d).normalized() * r * 0.7], [0.034, 0.024, 0.026 + r * 0.12], WHT, 'eyes', fuse=s, mat=SP, n=6, sub=2)
    # three that climbed out on stalks
    for k, (p0, p1, p2, p3, r, d) in enumerate(((on(0.26, 128, -0.03), (-0.34, 0.2, 1.36), (-0.4, 0.13, 1.52), (-0.39, 0.02, 1.62), 0.075, (-0.1, -1, 0.1)), (on(0.27, 78, -0.03), (0.12, 0.36, 1.45), (0.15, 0.36, 1.66), (0.12, 0.27, 1.79), 0.062, (0.1, -1, 0.0)), (on(0.24, 28, -0.03), (0.46, 0.12, 1.22), (0.55, 0.06, 1.32), (0.6, -0.04, 1.36), 0.056, (0.35, -1, 0.15)))):
        nm = 'st%d' % k; m.bone(nm, p0, 'body'); m.bone(nm + 'b', p2, nm); m.bone('se%d' % k, V(p3) + V(d) * r * 0.5, nm + 'b')
        with m.paintfn(grow(p0, 0.62, WHT, WHT, mix(WHT, VIO, 0.55))):
            m.tube([V(p0) - ax * 0.08, p0, p1, p2, p3], [0.04, 0.034, 0.026, 0.024, 0.032], WHT, fuse=s, mat=SP, n=7, bones=['body', nm, nm, nm + 'b', nm + 'b'])
        look(V(p3) + V(d) * r * 0.5, r, d, 'se%d' % k, 0.46, WHT, 0.3, 14 - 14 * k)
        for a in (-1, 1):
            m.cone(V(p3) + V((a * 0.02, 0.02, 0.0)), V(p3) + V((a * 0.1, 0.07, 0.04)), 0.02, 0.002, VIO, nm + 'b', n=4, mat=SP)
    for z, d in zip(dimples[:5], ((-1, 0.4, 0.3), (1, 0, -0.1), (0.4, 1, 0.5), (-0.3, 1, 0.4), (-0.5, -0.6, -0.5))):          # and three behind, and some that only sprouted
        if z is dimples[2] or z is dimples[0] or z is dimples[3]:
            look(z - V(d).normalized() * 0.012, 0.042, d, 'body', 0.45)
        for j in range(3):
            dd = (V(d).normalized() + V((math.cos(j * 2.1), math.sin(j * 2.1), 0.5)) * 0.6).normalized(); m.cone(z, z + dd * 0.085, 0.018, 0.002, VIO if j else GRN, 'body', n=4, mat=SP)
    # ---- mouth: small, pursed, mid-sum. Two teeth to hold the pencil
    mp = on(-0.03, 270)
    m.sculpt(g, s_bulge(mp, (0.1, 0.08, 0.055), -0.06)); m.paint(mp, (0.095, 0.1, 0.055), C('#1c1020'), 1.0, 0.7, group=g)
    m.sculpt(g, s_groove([mp + V((-0.1, 0.02, 0.03)), mp + V((-0.13, 0.04, 0.0)), mp + V((-0.1, 0.03, -0.035))], 0.016, -0.014)); m.sculpt(g, s_groove([mp + V((0.1, 0.02, 0.03)), mp + V((0.13, 0.04, 0.0)), mp + V((0.1, 0.03, -0.035))], 0.016, -0.014))
    for x in (-0.026, 0.024):
        m.bx(mp + V((x, 0.0, 0.03)), (0.046, 0.034, 0.06), TOOTH, 'body', rot=(18, x * 200, 0), mat='srfw_bone', bevel=0.01, taper=(1.2, 1))
    # ---- curls of peel hanging off the rim
    for i, (phi, L, w) in enumerate(((203, 0.3, 0.052), (345, 0.36, 0.06), (100, 0.24, 0.05))):
        nm = 'peel%d' % i; o = on(0.27, phi, 0.0); d = (X * math.cos(rad(phi)) + U * math.sin(rad(phi))); sd = d.cross(ax).normalized(); m.bone(nm, o, 'body')
        def fn(u, v, o=o, d=d, sd=sd, L=L, w=w):
            a = v * 4.4; rr = 0.075 * (1 - 0.45 * v); p = o + d * (0.02 + rr * math.sin(a) + 0.05 * v) - V((0, 0, 1)) * (L * v) + ax * 0.03 * (1 - v) + V((0, 0, 1)) * rr * (1 - math.cos(a)) * 0.5
            return p + sd * (u - 0.5) * 2 * w * (1 - 0.55 * v) + sd * 0.05 * math.sin(v * 5)
        m.sheet(fn, 2, 8, 0.014, PEEL, nm, mat=SK, vc=lambda u, v: mix(PEEL, PEELD, 0.5 * v), back=2.0 if i != 1 else 1.8, thr=180)

    # ---------------------------------------------------------------- motion
    HANG = {'armL': R(18, 14, 0), 'armR': R(10, -10, 0), 'foreL': R(16, 0, 0)}
    curl = lambda n_, k: {'f%d%s' % (i, n_): R(-105 * k[i], 0, 0) for i in range(4)}
    sway = lambda t, k=1.0, bk=0.0: {**{'st%d' % i: R(bk * 0.5 + 6 * k * sn(t, i * 0.31), 6 * k * sn(t, i * 0.37 + 0.2), 0) for i in range(3)}, **{'st%db' % i: R(bk + 9 * k * sn(t, i * 0.31 - 0.18), 9 * k * sn(t, i * 0.37), 0) for i in range(3)}, **{'peel%d' % i: R(7 * k * sn(t * 2, i * 0.3), 5 * k * sn(t, i * 0.4), 0) for i in range(3)}}
    STP = lambda t, ks: sum((v1 - v0) * seg(t, a, a + 0.035) for (a, v1), v0 in zip(ks, [0] + [k[1] for k in ks]))
    blink = lambda t, *q: {'eye' + k: P(s=(1, 1, 1 - 0.92 * bump(t, a, a + 0.02, a + 0.05))) for k, a in zip('ABC', q)}

    def idle(t):              # one, two, three, four, and you
        up = cyc(t, 0.05, 0.16, 0.84, 0.95); n_ = [seg(t, 0.2 + 0.14 * i, 0.235 + 0.14 * i) * (1 - seg(t, 0.86, 0.92)) for i in range(4)]
        yaw = STP(t, [(0.2, -16), (0.34, -5), (0.48, 7), (0.62, 17), (0.78, 0)]); nod = sum(bump(t, 0.2 + 0.14 * i, 0.235 + 0.14 * i, 0.3 + 0.14 * i) for i in range(4))
        p = {'body': T(0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2), 2 * nod, 2.5 * sn(t), yaw * 0.25), 'eyes': T(0, 0, 0.012 * sn(t * 2), 5 * nod - 2, 0, yaw), 'armL': R(20 + 4 * sn(t * 2), 16, 0), 'foreL': R(20, 0, 4 * sn(t)), 'handL': R(30, 0, 0),
             'armR': R(-6 + 14 * (1 - up), -8 - 4 * (1 - up), 0), 'foreR': R(-22 * up + 14 * (1 - up), 0, 0), 'handR': R(18 - 10 * up - 7 * nod, 0, 10 * up)}
        return legs(m, merge(p, sway(t), curl('R', [1 - x if up > 0.01 else 1 - x for x in n_]), curl('L', [0.45, 0.5, 0.55, 0.5]), blink(t, 0.7, 0.72, 0.1), {'se%d' % i: P(s=(1, 1, 1 - 0.9 * bump(t, (0.3, 0.52, 0.12)[i], (0.32, 0.54, 0.14)[i], (0.36, 0.58, 0.18)[i]))) for i in range(3)}))
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.52, step=0.62, lift=0.15, stance=0.5, bob=0.05, crouch=0.04, sway=0.045, lean=13, roll=8, yaw=13, arm=30, fore=22, bend=20, heel=12, toe=24, narrow=0.06, extra=lambda t: merge(sway(t * 1, 1.6, 9), {'eyes': R(-9, 0, 9 * math.cos(math.tau * t)), 'armL': R(-18, 10, 0), 'armR': R(-18, -10, 0)}, curl('L', [0.3] * 4), curl('R', [0.3] * 4)))
    WIND = {'body': T(0, 0.1, 0.03, -22, 0, 0), 'eyes': T(0, 0, -0.03, -10), 'armL': R(-95, -26, 0), 'armR': R(-105, 26, 0), 'foreL': R(-35, 0, 0), 'foreR': R(-35, 0, 0), 'handL': R(-30), 'handR': R(-30), **sway(0, 0, 16)}
    HIT = {'body': T(0, -0.22, -0.09, 32, 0, 0), 'eyes': T(0, -0.05, 0.05, -16), 'armL': R(-6, 14, 0), 'armR': R(-6, -14, 0), 'foreL': R(18, 0, 0), 'foreR': R(18, 0, 0), 'handL': R(50), 'handR': R(50), '@L': T(0, -0.14, 0), '@R': T(0, 0.08, 0, 20), **sway(0, 0, -34)}
    m.clip('attack', 0.6, lambda t: legs(m, merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.45, HIT, 'I'), (0.6, {**HIT, **sway(0, 0, 14)}, 'o'), (1, {})]), curl('L', [0.35] * 4), curl('R', [0.35] * 4))), False)
    FL = {'body': T(0, 0.12, -0.05, -20, -10, 12), 'eyes': T(0, 0.0, -0.09, -14), 'armL': R(-40, -34, 0), 'armR': R(-50, 34, 0), 'foreL': R(-40), 'foreR': R(-40), **sway(0, 0, -30), **{'eye' + k: P(s=(1, 1, 0.12)) for k in 'ABC'}}
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, FL, 'o'), (0.6, {**sway(0, 0, 14)}), (1, {})])), False)

    def cast(t):              # the count: both hands point, the whole hollow leans out, every eye swells in turn
        p = {'body': T(0, -0.06, 0.02 + 0.015 * sn(t * 4), 12, 0, 3 * sn(t * 2)), 'eyes': T(0, -0.05, 0.1 + 0.02 * sn(t * 2), 6, 0, 7 * sn(t)), 'armL': R(-24, 4, 6), 'armR': R(-24 + 5 * sn(t * 4), -4, -6), 'foreL': R(-14), 'foreR': R(-14), 'handL': R(62 + 8 * sn(t * 4)), 'handR': R(62 - 8 * sn(t * 4))}
        for i, k in enumerate('ABC'):
            q = max(0, sn(t * 2, -i / 3)); p['eye' + k] = P(s=1 + 0.13 * q)
        return legs(m, merge(p, sway(t * 2, 1.3, 22), curl('L', [0.9, 0.0, 0.9, 0.95]), curl('R', [0.9, 0.0, 0.9, 0.95])))
    m.clip('cast', 1.2, cast, True)
    LY = {'body': T(0.05, 0.12, -0.17, -38, 62, 20), 'armL': R(30, 40, 0), 'armR': R(-10, 24, 0), 'foreL': R(20, 20, 0), 'foreR': R(-20, 0, 0), 'legL': R(-30, 0, 0), 'legR': R(20, 20, 0), 'shinL': R(30, 0, 0), 'shinR': R(-20, 0, 0), 'st0': R(20, -30, 0), 'st1': R(-24, 26, 0), 'st2': R(10, 30, 0), 'st0b': R(30, -40, 0), 'st1b': R(-40, 30, 0), 'st2b': R(20, 50, 0), 'eyes': T(0, 0, -0.1)}

    def death(t):             # falls on its side like something dropped, and the lights go out one by one
        p = seq(t, [(0, {}), (0.12, {'body': T(0, 0.02, 0.05, -14, -6, 0), 'armL': R(-80, -40, 0), 'armR': R(-80, 40, 0)}, 'o'), (0.42, LY, 'I'), (0.52, {**LY, 'body': T(0.09, 0.12, -0.14, -38, 48, 20)}, 'o'), (0.64, LY, 'I'), (1, LY)])
        for i, k in enumerate('BCA'):
            q = seg(t, 0.56 + 0.14 * i, 0.62 + 0.14 * i); p['eye' + k] = P(s=(1, 1, 1 - 0.97 * q)); q = seg(t, 0.6 + 0.13 * i, 0.66 + 0.13 * i); p['se%d' % i] = P(s=(1 - 0.35 * q, 1 - 0.35 * q, 1 - 0.8 * q))
        return p
    m.clip('death', 1.3, death, False)


# ------------------------------------------------------------------ mon_spud_brute
# Fifty pounds of potato that was never bagged small. Somebody started to peel it: the strip is still hanging, and so is the
# peeler, in its shoulder. The field it was pulled from is still on its back and comes off in clods.

@model('mon_spud_brute', tris=8950, size=2.3)
def mon_spud_brute(m):
    b(m)
    SK = 'srfw_hide'; BK = 'srfw_bark'
    TAN = C('#a06c38'); TANL = C('#d3a263'); TAND = C('#5a361c'); FLESH = C('#f1dc8e'); SOIL = C('#38241a'); SOILL = C('#6d4a30'); GRS = C('#6fa53c'); LEAF = C('#3f8a3a'); VIO = C('#a94a98'); ROOT = C('#7a4630'); ROOTL = C('#c59a6c'); SACK = C('#cfa869'); INK = C('#7d2a20'); EYE = C('#ffae2a'); GUM = C('#451820'); PRED = C('#d0342a')
    m.dirt = (C('#4a3020'), 0.6, 0.55); m.alias = {'srfw_bone': SK, 'srfw_skin': SK, 'srfw_leaf': SK, 'srfw_moss': BK, 'srfw_cloth': 'srfw_canvas'}; m.cavity = 0.42
    m.bone('body', (0, 0.12, 0.86)); m.bone('chest', (0, 0.1, 1.2), 'body'); m.bone('head', (0, -0.32, 1.58), 'chest'); m.bone('jaw', (0, -0.4, 1.46), 'head')
    stumps(m, (0.3, 0.1, 0.74), (0.37, -0.05, 0.44), (0.38, 0.05, 0.16), 0.24, 0.2)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.74, 0.04, 1.7), 'chest'); m.bone('fore' + nm, (sx * 1.0, 0.0, 1.2), 'arm' + nm); m.bone('hand' + nm, (sx * 1.06, -0.16, 0.78), 'fore' + nm)
    # ---- the tuber: big lumps, then small ones
    g = m.group('tuber', voxel=0.028, tris=4300, smooth=3, cavity=0.45); K = dict(fuse=g, mat=SK, sub=3)
    m.ell((0, 0.13, 0.86), (0.46, 0.4, 0.34), TAN, 'body', **K); m.ell((0.02, -0.02, 1.1), (0.6, 0.52, 0.46), TAN, 'body', **K)
    m.ell((0, 0.16, 1.56), (0.82, 0.56, 0.52), TAN, 'chest', **K); m.ell((-0.3, 0.28, 1.82), (0.42, 0.4, 0.32), TAN, 'chest', **K); m.ell((0.34, 0.2, 1.72), (0.4, 0.4, 0.34), TAN, 'chest', **K)
    m.ell((0, -0.42, 1.68), (0.29, 0.3, 0.27), TAN, 'head', **K); m.cap((-0.17, -0.63, 1.78), (0.17, -0.63, 1.78), 0.095, 0.095, TAN, 'head', fuse=g, mat=SK); m.ell((0, -0.71, 1.66), (0.085, 0.09, 0.075), TAN, 'head', **K)
    m.cap((-0.19, -0.56, 1.42), (0.19, -0.56, 1.42), 0.135, 0.135, TAN, 'jaw', fuse=g, mat=SK); m.ell((0, -0.44, 1.42), (0.28, 0.22, 0.15), TAN, 'jaw', **K)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        k = 1.0 if sx < 0 else 0.93; q = lambda x, y, z: V((sx * x, y, z))
        m.ell(q(0.8, 0.06, 1.68), (0.33 * k, 0.33, 0.32), TAN, 'arm' + nm, **K); m.ell(q(0.93, 0.03, 1.38), (0.22, 0.225, 0.28), TAN, 'arm' + nm, rot=(0, sx * -18, 0), **K)
        m.ell(q(1.03, -0.06, 1.02), (0.265 * k, 0.28 * k, 0.34), TAN, 'fore' + nm, rot=(-14, 0, 0), **K); m.ell(q(1.06, -0.2, 0.7), (0.2, 0.2, 0.19), TAN, 'hand' + nm, **K)
        for i in range(3):                                           # knuckles like new potatoes
            z = 0.79 - i * 0.115; m.ell(q(1.02, -0.4, z), (0.085, 0.075, 0.07), TAN, 'hand' + nm, **K); m.ell(q(0.92, -0.37, z - 0.01), (0.075, 0.075, 0.062), TAN, 'hand' + nm, **K); m.ell(q(1.13, -0.32, z), (0.085, 0.095, 0.07), TAN, 'hand' + nm, **K)
        m.ell(q(0.88, -0.25, 0.84), (0.085, 0.14, 0.08), TAN, 'hand' + nm, **K)
        m.ell(q(0.32, 0.08, 0.64), (0.25, 0.26, 0.27), TAN, 'leg' + nm, **K); m.ell(q(0.38, 0.0, 0.34), (0.2, 0.2, 0.23), TAN, 'shin' + nm, **K); m.ell(q(0.39, -0.05, 0.13), (0.23, 0.28, 0.13), TAN, 'foot' + nm, **K)
        for x in (-0.13, 0.01, 0.15):
            m.ell(q(0.39 + x, -0.3 + abs(x) * 0.35, 0.085), (0.085, 0.1, 0.08), TAN, 'foot' + nm, **K)
    m.sculpt(g, s_lumps(1.7, 0.05, seed=12)); m.sculpt(g, s_lumps(4.0, 0.02, seed=3)); m.sculpt(g, s_ridge(5, 0.01, seed=9))
    for sx in (1, -1):                                               # between the fingers
        for z in (0.735, 0.62):
            a = [(sx * 0.86, -0.38, z - 0.01), (sx * 0.95, -0.47, z), (sx * 1.06, -0.48, z), (sx * 1.17, -0.42, z)]; m.sculpt(g, s_groove(a, 0.026, 0.04)); m.paint((sx * 1.02, -0.46, z), (0.2, 0.09, 0.016), TAND, 0.85, 0.5, group=g)
    pits = [((0.42, -0.42, 1.3), 1), ((-0.52, -0.3, 1.42), 1), ((0.86, -0.22, 1.72), 1), ((-0.98, -0.2, 1.62), 0), ((0.3, 0.62, 1.4), 1), ((-0.2, 0.62, 1.1), 0), ((1.2, -0.2, 1.1), 1), ((-1.22, 0.0, 1.05), 1), ((0.5, -0.15, 0.62), 0), ((-0.55, 0.1, 0.6), 1), ((-0.12, -0.5, 1.02), 0)]
    for p, _ in pits:
        m.sculpt(g, s_bulge(p, 0.085, -0.045)); m.sculpt(g, s_groove([V(p) + V((-0.09, 0, 0.06)), V(p) + V((0, 0, 0.085)), V(p) + V((0.09, 0, 0.06))], 0.028, -0.022)); m.paint(p, 0.1, TAND, 0.85, 0.3, group=g)
    # the peeled place: a clean pale path round the belly and up over the left shoulder
    PATH = [(-0.42, -0.42, 1.08), (-0.15, -0.54, 1.03), (0.15, -0.55, 1.06), (0.4, -0.46, 1.2), (0.56, -0.36, 1.45), (0.74, -0.25, 1.72), (0.82, -0.05, 1.96), (0.76, 0.2, 2.0)]
    pth = [np.array(p) for p in _resample([V(p) for p in PATH], 0.06)]

    def dpath(P_):
        return np.min(np.stack([np.linalg.norm((P_ - p) * (1, 0.75, 1), axis=1) for p in pth]), 0)
    m.sculpt(g, lambda P_, N_: -0.03 * (1 - sstep(dpath(P_) - 0.05 * sstep(P_[:, 2], 1.2, 1.6), 0.125, 0.165)))

    def paint(P_, C_):
        n = fbm(P_, 3.4, 3, 5)[:, None]; C_ = C_ * (1 + 0.3 * n); C_ = C_ + (np.array(TANL) - C_) * (np.clip(vnoise(P_, 8, 9) + 0.1, 0, 1) * 0.45)[:, None]; C_ = C_ + (np.array(TAND) - C_) * (0.7 * sstep(vnoise(P_, 19, 21), 0.42, 0.62) + 0.45 * sstep(-vnoise(P_, 2.6, 31), 0.1, 0.6))[:, None]
        hi = sstep(P_[:, 2], 1.72, 2.05) * sstep(P_[:, 1], -0.25, 0.1); C_ = C_ + (np.array(SOILL) - C_) * (0.8 * hi)[:, None]
        k = 1 - sstep(dpath(P_) - 0.05 * sstep(P_[:, 2], 1.2, 1.6) + 0.012 * vnoise(P_, 14, 2), 0.12, 0.14); fl = np.array(FLESH) * (1 + 0.1 * vnoise(P_ * (1, 1, 4), 9, 6))[:, None]
        return C_ + (fl - C_) * k[:, None]
    m.pattern(g, paint)
    m.sculpt(g, s_groove([(-0.25, -0.63, 1.555), (-0.1, -0.7, 1.54), (0.1, -0.7, 1.54), (0.25, -0.63, 1.555)], 0.045, 0.06)); m.paint((0, -0.62, 1.55), (0.28, 0.16, 0.045), GUM, 1.0, 0.7, group=g)
    m.sculpt(g, s_groove([(-0.05, -0.72, 1.86), (-0.02, -0.72, 1.76)], 0.02, 0.028)); m.sculpt(g, s_groove([(0.05, -0.72, 1.86), (0.02, -0.72, 1.76)], 0.02, 0.028))
    # ---- face: small eyes, a brow you could stand on, four teeth that never met
    for sx in (1, -1):
        eyeball(m, (sx * 0.125, -0.665, 1.695), 0.062, (sx * 0.15, -1, 0.12), 'head', glow=EYE, lid=TAND, lid_ang=sx * 22, lid_drop=0.4, lidmat=SK, bag=0.18); rivet(m, (sx * 0.12, -0.725, 1.7), (sx * 0.1, -1, 0.1), 0.02, BLACK, 'head', mat=SK, k=6)
    for x, h, w in ((-0.2, 0.15, 0.075), (-0.085, 0.085, 0.07), (0.08, 0.1, 0.075), (0.2, 0.17, 0.08)):
        m.bx((x, -0.675 + abs(x) * 0.25, 1.5 + h / 2), (w, 0.055, h), TOOTH, 'jaw', rot=(6, x * 40, x * 60), mat='srfw_bone', bevel=0.018, taper=(0.62, 0.7))
    # ---- sprouts in the pits
    rnd = random.Random(8)
    for p, on_ in pits:
        if on_:
            def spr(q, n, r0=rnd.random()):
                for j in range(3):
                    a = j * 2.1 + r0 * 6; t_ = n.orthogonal().normalized(); d = (n + (t_ * math.cos(a) + n.cross(t_) * math.sin(a)) * 0.55).normalized(); L = 0.12 + 0.07 * ((j * 7 + int(r0 * 9)) % 3) / 2
                    m.tube([q - n * 0.01, q + d * L * 0.6, q + d * L + V((0, 0, 0.03))], [0.024, 0.019, 0.004], mix(FLESH, VIO, 0.35 + 0.3 * (j % 2)), 'root', fuse=None, mat=SK, n=5, sub=1)
            m.stud(g, p, V(p) - V((0, 0.05, 1.25 if p[2] > 0.8 else 0.6)), spr)
    # ---- the strip of peel, still attached, and the peeler
    m.bone('strip', (-0.36, -0.52, 1.14), 'body'); m.bone('strip2', (-0.42, -0.6, 0.88), 'strip')
    def strip(u, v):
        a = v * 7.0; rr = 0.1 * (1 - 0.25 * v); o = V((-0.36, -0.4, 1.1)) + V((-0.12 * v, -0.17 * min(1, v * 3), -0.62 * v))
        return o + V((-math.sin(a) * rr * 0.7, -rr * (1 - math.cos(a)) * 0.8, 0)) + V((0.25, 0.1, 1)).normalized() * ((u - 0.5) * 0.19 * (1 - 0.3 * v))
    m.sheet(strip, 2, 14, 0.02, TAN, 'strip', mat=SK, vc=lambda u, v: mix(TAN, TAND, 0.35 * v), back=1.7, thr=180, wfn=lambda u, v: {'strip': 1 - ease(v * 1.6 - 0.3), 'strip2': ease(v * 1.6 - 0.3)})
    F = Fr((0.62, 0.1, 2.06), (24, 28, 20))
    m.bone('peeler', F.o, 'chest')
    m.lathe([(0, 0.1), (0.04, 0.11), (0.05, 0.2), (0.042, 0.3), (0.056, 0.42), (0.04, 0.5), (0, 0.51)], PRED, 'peeler', base=F.o, axis=F.d(0, 0, 1), n=9, mat='gloss', thr=60)
    m.tube([F.p(0, 0, 0.13), F.p(-0.07, 0, 0.06), F.p(-0.075, 0, -0.1), F.p(0.0, 0, -0.14), F.p(0.075, 0, -0.1), F.p(0.07, 0, 0.06), F.p(0, 0, 0.13)], 0.016, C('#aeb6bf'), 'peeler', fuse=None, mat='gloss', n=5, sub=2)
    # ---- the field on its back: turned soil, stones, a potato plant that thinks nothing has happened
    s = m.group('soil', voxel=0.032, tris=900, smooth=1, cavity=0.6); KS = dict(fuse=s, mat=BK, sub=2)
    for x, y, z, r in ((-0.36, 0.3, 2.05, 0.3), (0.02, 0.34, 2.02, 0.3), (0.3, 0.36, 1.94, 0.24), (-0.64, 0.22, 1.96, 0.22), (-0.1, 0.56, 1.8, 0.24), (-0.42, 0.55, 1.78, 0.22), (0.24, 0.6, 1.66, 0.18), (-0.88, 0.12, 1.96, 0.13), (-0.2, 0.1, 2.12, 0.18)):
        m.ell((x, y, z), (r, r * 0.95, r * 0.62), SOIL, 'chest', **KS)
    m.sculpt(s, s_ridge(6, 0.035, seed=4)); m.sculpt(s, s_lumps(9, 0.03, seed=6))
    m.pattern(s, lambda P_, C_: C_ + (np.array(SOILL) - C_) * np.clip(vnoise(P_, 9, 4) + 0.15, 0, 1)[:, None])
    for x, y, z, r in ((-0.5, 0.05, 2.12, 0.06), (0.2, 0.18, 2.13, 0.05), (-0.05, 0.62, 1.98, 0.065), (-0.7, 0.35, 2.08, 0.045)):
        m.ell((x, y, z), (r, r * 1.1, r * 0.75), C('#a39a90'), 'chest', fuse=None, mat=SK, sub=1)
    m.ell((-0.12, 0.05, 2.2), (0.085, 0.075, 0.07), TANL, 'chest', fuse=None, mat=SK, sub=2); m.ell((0.34, 0.5, 1.98), (0.09, 0.08, 0.075), TAN, 'chest', fuse=None, mat=SK, sub=2)      # its young
    PB = V((-0.36, 0.3, 2.2)); m.bone('sod', PB, 'chest'); m.bone('sod2', PB + V((0, 0, 0.26)), 'sod')
    for i, (a, el, L, w) in enumerate(((-95, 48, 0.5, 0.13), (-30, 40, 0.48, 0.125), (35, 52, 0.52, 0.13), (100, 44, 0.48, 0.12), (165, 38, 0.5, 0.13), (225, 46, 0.46, 0.12), (10, 80, 0.5, 0.12))):
        d = V((math.cos(rad(a)) * math.cos(rad(el)), math.sin(rad(a)) * math.cos(rad(el)), math.sin(rad(el)))); sd = V((-math.sin(rad(a)), math.cos(rad(a)), 0)); leaf3(m, PB - V((0, 0, 0.05)), d, sd, L, w, mix(LEAF, GRS, 0.25 * (i % 4)) if i != 4 else C('#b3a23c'), ['sod', 'sod2'], curl=0.55, wave=0.022, seed=i + 3, rib=C('#c7dc88'), stalk=0.25, nu=4, nv=5)
    for (x, y, z) in ((-0.42, 0.18, 2.68), (-0.24, 0.32, 2.72)):
        m.tube([PB, PB.lerp(V((x, y, z)), 0.6), (x, y, z)], [0.014, 0.012, 0.008], GRS, 'sod2', fuse=None, mat=SK, n=4, sub=1)
        for j in range(5):
            a = j * math.tau / 5; q = V((x, y, z)); m.shardlike = None
            m.fin([q, q + V((math.cos(a - 0.45) * 0.055, math.sin(a - 0.45) * 0.055, 0.02)), q + V((math.cos(a) * 0.085, math.sin(a) * 0.085, 0.015)), q + V((math.cos(a + 0.45) * 0.055, math.sin(a + 0.45) * 0.055, 0.02))], 0.012, C('#f0e6f4'), 'sod2', mat=SK)
        rivet(m, V((x, y, z + 0.01)), (0, 0, 1), 0.028, C('#ffcf3a'), 'sod2', mat=SK, k=5)
    # grass on the edge of the turf and roots hanging out from under it
    m.scatter(s, 46, 0.2, 0.024, lambda p, n: V((p.x * 0.3, -0.4, 1.4)), region=lambda p, n: 1.0 if n.z > 0.45 else 0.0, lift=0.75, bend=0.35, col=GRS, tip=1.5, root=0.4, seed=4, spacing=0.09, mat=SK)
    for (x, y, z) in ((-0.62, 0.02, 1.98), (0.3, 0.12, 1.98), (-0.4, -0.02, 2.06), (0.02, 0.06, 2.06), (-0.9, 0.2, 1.88), (0.36, 0.62, 1.62), (-0.35, 0.74, 1.66)):
        o = V((x, y, z)); d = V((x * 0.35, (y - 0.25) * 1.2, 0)); m.tube([o, o + d * 0.35 + V((0, 0, -0.07)), o + d * 0.45 + V((0.03, 0, -0.24))], [0.02, 0.014, 0.004], ROOTL, 'chest', fuse=None, mat=SK, n=4, sub=1)
    # ---- a sack for modesty: burlap, rope, half a stencil
    m.bone('sackF', (0, -0.36, 0.92), 'body'); m.bone('sackB', (0, 0.48, 0.92), 'body')
    rope_belt(m, (0.01, 0.05, 0.95), 0.585, 0.53, 0.036, C('#9a7440'), 'body', wob=0.012)
    for bn, a0, a1, L, sd in (('sackF', -142, -38, 0.46, 2), ('sackB', 40, 140, 0.42, 5)):
        skirt(m, (0, 0.1, 0.94), (0.53, 0.5), (0.56, 0.56), L, SACK, bn, n=12, rows=3, k=6, amp=0.03, rag=0.32, a0=a0, a1=a1, mat='srfw_canvas', th=0.022, seed=sd, tip=dark(SACK, 0.55),
              vc=(lambda u, v: INK if (0.3 < v < 0.7 and 0.2 < u < 0.8 and int(u * 12) % 2 == 0) else mix(SACK, dark(SACK, 0.55), v * v)) if bn == 'sackF' else None)
    # ---- the club: a mandrake of a root, pulled up with its ground
    H = V((-1.06, -0.25, 0.72)); cd = V((-0.1, -0.72, 0.62)).normalized(); m.bone('club', H, 'handR'); q = lambda t_, x=0.0, z=0.0: H + cd * t_ + V((1, 0, 0)) * x + V((0, 0.62, 0.72)) * z
    r_ = m.group('club', voxel=0.026, tris=1150, smooth=1, cavity=0.5); KC = dict(fuse=r_, mat=BK)
    m.tube([q(-0.38), q(-0.15, 0.015), q(0.15, -0.02), q(0.45, 0.02, 0.02), q(0.75, 0.0, 0.0), q(1.0, 0.0, 0.02), q(1.16)], [0.075, 0.07, 0.08, 0.12, 0.2, 0.24, 0.12], ROOT, 'club', n=10, **KC)
    for t_, x, z, r in ((0.8, 0.2, 0.05, 0.16), (1.0, -0.2, 0.08, 0.17), (1.08, 0.14, -0.14, 0.16), (0.72, -0.12, -0.16, 0.14), (1.02, 0.03, 0.22, 0.17)):
        m.ell(q(t_, x, z), r, ROOT, 'club', sub=2, **KC)
    for t_, x, z, L in ((1.12, 0.1, 0.1, 0.3), (1.1, -0.16, 0.05, 0.3), (0.98, 0.3, 0.05, 0.24), (0.9, -0.3, 0.1, 0.24), (1.0, 0.1, 0.32, 0.22), (0.7, 0.2, -0.05, 0.2), (1.12, 0.0, -0.18, 0.28), (0.6, -0.12, 0.1, 0.18)):
        o = q(t_ - 0.06, x * 0.5, z * 0.5); e = V((x, 0, 0)) + V((0, 0.62, 0.72)) * z + cd * (t_ - 0.8); e.normalize(); m.tube([o, o + e * (0.12 + L * 0.45), o + e * (0.1 + L * 0.8) + V((0.03, 0, -0.03)), o + e * (0.1 + L) + V((0.05, 0, -0.1))], [0.055, 0.038, 0.02, 0.006], ROOTL, 'club', n=6, sub=1, fuse=None, mat=BK)
    m.sculpt(r_, s_bark(0.022, across=8, along=2, axis=cd, seed=4)); m.pattern(r_, lambda P_, C_: C_ + (np.array(ROOTL) - C_) * (0.55 * np.clip(vnoise(P_, 6, 7), 0, 1))[:, None])
    for t_, x, z, r in ((0.88, 0.05, 0.22, 0.12), (1.12, -0.08, 0.1, 0.1)):
        m.ell(q(t_, x, z), (r, r, r * 0.8), SOIL, 'club', fuse=None, mat=BK, sub=2)
    # ---- clods: they let go, drop, burst and are back before you look
    AN = [(-0.74, -0.06, 1.92, 0.085), (0.2, 0.02, 2.02, 0.07), (-0.25, 0.76, 1.75, 0.09), (-1.0, 0.3, 1.8, 0.07), (0.45, 0.66, 1.75, 0.075)]
    for i, (x, y, z, r) in enumerate(AN):
        m.bone('clod%d' % i, (x, y, z), 'root'); rr = random.Random(i)
        pc = m.ell((x, y, z), (r, r * 0.9, r * 0.8), SOIL if i % 2 else SOILL, 'clod%d' % i, fuse=None, mat=BK, sub=1); pc['v'] = [V((x, y, z)) + (v - V((x, y, z))) * rr.uniform(0.75, 1.25) for v in pc['v']]

    def clods(t, k=1.0, off=0.0):
        p = {}
        for i, (x, y, z, r) in enumerate(AN):
            u = (t + i / len(AN) + off) % 1.0; f = max(0.0, min(1.0, (u - 0.25) / 0.3)); s_ = seg(u, 0.03, 0.2) * (1 - seg(u, 0.56, 0.68)); fl = 0.35 * seg(u, 0.55, 0.66)
            p['clod%d' % i] = P((x * 0.14 * f, (0.12 if y > 0.2 else -0.16) * f, -(z - r * 0.8) * f * f), (200 * f, 90 * f, 0), (max(0.01, s_ * (1 + fl)),) * 2 + (max(0.01, s_ * (1 - fl)),))
        return p
    GONE = {'clod%d' % i: P(s=0.01) for i in range(len(AN))}

    def spill(t, t0, r0=0.7):          # all of them at once, thrown outward
        p = {}
        for i, (x, y, z, r) in enumerate(AN):
            f = max(0.0, min(1.0, (t - t0 - 0.02 * i) / 0.42)); a = i * 2.4 + 0.5
            p['clod%d' % i] = P((math.cos(a) * r0 * f, math.sin(a) * r0 * f, 0.5 * math.sin(math.pi * min(1, f * 1.2)) * (1 - f) - (z - r * 0.8) * f * f), (300 * f, 140 * f, 0), 0.01 if f <= 0 else 1.25)
        return p

    # ---------------------------------------------------------------- motion
    HOLD = {'armR': R(-8, -4, 0), 'foreR': R(-14, 0, 0), 'armL': R(4, 6, 0)}

    def idle(t):
        a = sn(t); d = sn(t, -0.12)
        return legs(m, merge(HOLD, {'body': T(0.03 * sn(t), 0, -0.03 + 0.015 * sn(t * 2), 1.5, 1.6 * a, 0), 'chest': P((0, 0, 0), (2.4 * sn(t * 2, -0.05), -1.6 * a, 2.5 * a), (1 + 0.012 * sn(t * 2), 1 + 0.02 * sn(t * 2), 1)), 'head': R(-3 * sn(t * 2, -0.15) + 2, 0, 9 * sn(t, 0.2)), 'jaw': R(3 + 3 * sn(t * 2, -0.2) + 12 * bump(t, 0.6, 0.68, 0.8), 0, 4 * bump(t, 0.6, 0.7, 0.8)),
                             'armL': R(3 * d, 0, 0), 'armR': R(3 * sn(t * 2, -0.1), 0, 0), 'foreL': R(-5 + 4 * d, 0, 0), 'club': R(3 * sn(t * 2, -0.2), 2 * a, 0), 'sod': R(5 * sn(t * 2, -0.2), 4 * a, 0), 'sod2': R(7 * sn(t * 2, -0.35), 6 * d, 0), 'strip': R(3 * a, 3 * d, 0), 'strip2': R(6 * d, 8 * a, 0), 'peeler': R(2 * sn(t * 2, -0.2), 0, 0), 'sackF': R(2 * a, 0, 0)}, clods(t)))
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.92, step=0.95, lift=0.16, stance=0.58, bob=0.05, crouch=0.07, sway=0.09, lean=9, roll=7, yaw=9, arm=24, fore=10, bend=10, heel=12, toe=26, narrow=0.05, armk=(1.1, 0.45),
         extra=lambda t: merge(HOLD, {'jaw': R(8 + 5 * sn(t * 2), 0, 0), 'head': R(-2, 0, 0), 'club': R(-6 * sn(t * 2, -0.1), 6 * sn(t), 0), 'sod': R(-8 + 9 * sn(t * 2, -0.2), 8 * sn(t, -0.1), 0), 'sod2': R(-12 + 12 * sn(t * 2, -0.35), 10 * sn(t, -0.2), 0), 'strip': R(8 * sn(t * 2), 9 * sn(t, -0.1), 0), 'strip2': R(12 * sn(t * 2, -0.2), 16 * sn(t, -0.25), 0), 'peeler': R(5 * sn(t * 2, -0.2), 0, 0), 'sackF': R(-14 - 10 * abs(sn(t)), 0, 5 * sn(t)), 'sackB': R(8 + 8 * abs(sn(t)), 0, 5 * sn(t))}, clods(t)))
    WIND = {'body': T(-0.04, 0.12, -0.02, -10, 4, -8), 'chest': R(-14, 6, -22), 'head': R(6, 0, 20), 'jaw': R(20, 0, 0), 'armR': R(-150, 16, 0), 'foreR': R(-40, 0, 0), 'handR': R(-10), 'club': R(-20), 'armL': R(-40, -16, 0), 'foreL': R(-40, 0, 0), 'sod': R(10), 'sod2': R(14), 'strip2': R(20), '@L': T(0, -0.1, 0.0)}
    SLAM = {'body': T(0.03, -0.3, -0.17, 22, 0, 10), 'chest': R(22, -4, 16), 'head': R(-28, 0, -12), 'jaw': R(-6, 0, 0), 'armR': R(-26, 6, 8), 'foreR': R(-6, 0, 0), 'handR': R(10), 'club': R(22), 'armL': R(34, -14, 0), 'foreL': R(-20, 0, 0), 'sod': R(-20), 'sod2': R(-34), 'strip': R(-24), 'strip2': R(-30), 'peeler': R(-12), 'sackF': R(-20), '@L': T(0, -0.26, 0), '@R': T(0, 0.12, 0, 22)}
    m.clip('attack', 0.72, lambda t: legs(m, merge(seq(t, [(0, HOLD), (0.36, WIND, 'o'), (0.52, SLAM, 'I'), (0.68, {**SLAM, 'body': T(0.03, -0.3, -0.13, 19, 0, 10), 'sod': R(16), 'sod2': R(24)}, 'o'), (1, HOLD)]), spill(t, 0.5) if 0.5 < t < 0.97 else GONE)), False)
    m.clip('hit', 0.38, lambda t: legs(m, merge(seq(t, [(0, HOLD), (0.24, {'body': T(0, 0.1, -0.03, -8, -4, 8), 'chest': R(-10, -6, 10), 'head': R(-14, 10, 14), 'jaw': R(22), 'armL': R(-30, -14, 0), 'armR': R(-24, 10, 0), 'foreL': R(-24), 'foreR': R(-20), 'sod': R(-20), 'sod2': R(-30), 'strip2': R(-30), 'peeler': R(-14)}, 'o'), (0.6, {**HOLD, 'sod': R(12), 'sod2': R(16)}), (1, HOLD)]), spill(t, 0.05, 0.5) if t < 0.9 else GONE)), False)
    m.clip('cast', 1.3, lambda t: legs(m, merge({'body': T(0, 0.02, -0.05, -6, 0, 3 * sn(t)), 'chest': R(-12 + 3 * sn(t * 4), 0, 4 * sn(t)), 'head': R(-14 + 3 * sn(t * 4), 5 * sn(t * 2), 0), 'jaw': R(30 + 5 * sn(t * 4), 0, 0), 'armL': R(-30, -34, 0), 'foreL': R(-60 + 5 * sn(t * 2), 0, 0), 'armR': R(-34, 34, 0), 'foreR': R(-50 + 5 * sn(t * 2), 0, 0), 'sod': R(9 * sn(t * 4)), 'sod2': R(12 * sn(t * 4, -0.2)), 'strip2': R(12 * sn(t * 2))}, clods(t))), True)
    KN = {'body': T(0, -0.12, -0.36, 14, 0, 0), 'chest': R(12), 'head': R(16, 0, 10), 'jaw': R(16), 'armL': R(-14, -8, 0), 'armR': R(-10, 10, 0), 'foreL': R(-20), 'foreR': R(-10), '@L': T(0.04, 0.12, 0), '@R': T(-0.04, 0.2, 0, 24)}
    LY = {'body': T(0, -0.55, -0.42, 78, 0, 6), 'chest': R(6, 0, -4), 'head': R(-22, 16, 20), 'jaw': R(14), 'armL': R(-98, -34, 0), 'armR': R(-110, 30, 0), 'foreL': R(-24, 0, 20), 'foreR': R(-10), 'handR': R(-14), 'club': R(24), 'legL': R(12, -8, 0), 'legR': R(6, 8, 0), 'shinL': R(10), 'shinR': R(16), 'sod': R(-20, 14, 0), 'sod2': R(-34, 20, 0), 'strip': R(-60), 'sackF': R(-6), 'peeler': R(-8)}

    def death(t):              # knees, a think about it, then its face. The field slides off over its head
        p = seq(t, [(0, HOLD), (0.1, {**HOLD, 'body': T(0, 0.05, 0.0, -8), 'head': R(-16), 'jaw': R(24)}, 'o'), (0.34, KN, 'I'), (0.44, {**KN, 'head': R(6, 0, -8)}), (0.66, LY, 'I'), (0.74, {**LY, 'body': T(0, -0.55, -0.37, 75, 0, 6)}, 'o'), (0.82, LY, 'I'), (1, {**LY, 'sod': R(-30, 24, 0), 'sod2': R(-60, 30, 0)}, 'o')])
        return merge(legs(m, p) if t < 0.44 else p if t > 0.66 else (lambda a, b_, k: {n: [x + (y - x) * k for x, y in zip(a.get(n, _ID), b_.get(n, _ID))] for n in set(a) | set(b_)})(legs(m, p), {k: v for k, v in p.items() if k[0] != '@'}, seg(t, 0.44, 0.66)), spill(t, 0.6, 0.95) if t > 0.6 else GONE)
    m.clip('death', 1.5, death, False)


# ------------------------------------------------------------------ mon_sproutling_guard
# A turnip who took an oath. Leaf plume, a visor cut from a tin, a slice of radish for a shield with one bite out of it (it has
# never said whose), and a carrot, couched.

@model('mon_sproutling_guard', tris=8900, size=1.8)
def mon_sproutling_guard(m):
    b(m)
    SK = 'srfw_skin'; LF = 'srfw_leaf'; TIN = 'srfw_iron'
    PUR = C('#8e2f86'); PURL = C('#c95fb4'); CRM = C('#f0e4c4'); CRMD = C('#c9b184'); LEAF = C('#3f9438'); LEAFL = C('#8cc64a'); LEAFD = C('#24632f'); RIB = C('#d6e8a2'); STEELC = C('#a9b2ae'); RED = C('#d0214a'); FLE = C('#fbf1ee'); RAY = C('#e2607f'); CAR = C('#f0761a'); CARL = C('#ffa03c'); CARD = C('#a8450e'); TW = C('#b98f50'); GLOW = C('#c8ff4a')
    m.dirt = (C('#5a4028'), 0.35, 0.55); m.alias = {'srfw_bone': SK, 'srfw_canvas': SK}; m.wear = 1.35
    m.bone('body', (0, 0.02, 0.56)); m.bone('chest', (0, 0.02, 0.76), 'body'); m.bone('head', (0, 0.0, 1.13), 'chest')
    stumps(m, (0.15, 0.03, 0.5), (0.2, -0.05, 0.3), (0.2, 0.03, 0.1), 0.15, 0.1)
    SH = (0.35, 0.02, 0.98)
    m.bone('armL', SH, 'chest'); m.bone('foreL', (0.5, -0.06, 0.76), 'armL'); m.bone('shield', (0.42, -0.36, 0.78), 'foreL')
    m.bone('armR', (-SH[0], SH[1], SH[2]), 'chest'); m.bone('foreR', (-0.52, 0.04, 0.75), 'armR'); m.bone('handR', (-0.56, -0.2, 0.72), 'foreR'); m.bone('lance', (-0.57, -0.23, 0.72), 'handR')
    # ---- body: a turnip, purple on top, waisted like a breastplate; the tap root is its tail
    g = m.group('root', voxel=0.0165, tris=2700, smooth=3, cavity=0.4); K = dict(fuse=g, mat=SK)
    m.lathe([(0, 0.4), (0.12, 0.42), (0.23, 0.5), (0.285, 0.6), (0.3, 0.7), (0.34, 0.82), (0.35, 0.93), (0.29, 1.04), (0.17, 1.1), (0.1, 1.14), (0, 1.15)], CRM, 'chest', n=26, thr=180, **K)
    m.tube([(0, 0.1, 0.52), (0.0, 0.22, 0.4), (0.02, 0.33, 0.27), (-0.02, 0.45, 0.2), (0.02, 0.55, 0.24)], [0.13, 0.08, 0.045, 0.024, 0.008], CRM, 'body', n=8, **K)
    m.lathe([(0, 1.06), (0.14, 1.08), (0.235, 1.17), (0.265, 1.29), (0.235, 1.42), (0.15, 1.5), (0.06, 1.53), (0, 1.54)], PUR, 'head', n=24, thr=180, **K)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.tube([(sx * 0.15, 0.03, 0.54), (sx * 0.19, -0.03, 0.31), (sx * 0.2, 0.02, 0.11)], [0.115, 0.082, 0.075], CRM, n=8, bones=['leg' + nm, 'shin' + nm, 'foot' + nm], **K)
        for x, y in ((-0.075, -0.17), (0.02, -0.21), (0.11, -0.14), (0.02, 0.13)):
            m.tube([(sx * 0.2, 0.02, 0.09), (sx * (0.2 + x * 0.6), y * 0.6, 0.06), (sx * (0.2 + x * 1.15), y, 0.02)], [0.065, 0.045, 0.016], CRM, 'foot' + nm, n=6, sub=1, **K)
    m.tube([(0.3, 0.02, 0.99), (0.43, 0.0, 0.88), (0.5, -0.06, 0.76)], [0.1, 0.075, 0.07], CRM, n=8, bones=['chest', 'armL', 'armL'], **K); m.tube([(0.5, -0.06, 0.76), (0.47, -0.2, 0.76), (0.43, -0.3, 0.78)], [0.07, 0.066, 0.075], CRM, 'foreL', n=8, **K)
    m.tube([(-0.3, 0.02, 0.99), (-0.44, 0.05, 0.88), (-0.52, 0.04, 0.75)], [0.1, 0.075, 0.07], CRM, n=8, bones=['chest', 'armR', 'armR'], **K); m.tube([(-0.52, 0.04, 0.75), (-0.55, -0.1, 0.71), (-0.56, -0.18, 0.72)], [0.07, 0.066, 0.06], CRM, 'foreR', n=8, **K)
    LD = V((0.06, -0.72, 0.69)).normalized(); GH = V((-0.57, -0.23, 0.72))
    fist(m, GH, LD, (-0.3, -0.7, -0.5), 0.1, CRM, 'handR', group=g, mat=SK, thumb=-1)

    def paint(P_, C_):
        z = P_[:, 2]; r = np.hypot(P_[:, 0], P_[:, 1]); trunk = (r < 0.37) & (z > 0.4)
        k = np.where(trunk & (z < 1.09), sstep(z + 0.04 * np.sin(np.arctan2(P_[:, 1], P_[:, 0]) * 5) + 0.05 * vnoise(P_, 6, 3), 0.8, 0.97), 0); C_ = C_ + (np.array(PUR) - C_) * k[:, None]
        hd = (z > 1.09) & (r < 0.3); k = np.where(hd, 1 - sstep(z + 0.04 * vnoise(P_, 7, 5), 1.13, 1.24), 0); C_ = C_ + (np.array(CRM) - C_) * k[:, None]
        k = np.clip(vnoise(P_ * (1, 1, 2.2), 6, 12), 0, 1) * 0.4 * np.where(C_[:, 1] < 0.12, 1, 0); C_ = C_ + (np.array(PURL) - C_) * k[:, None]
        return C_
    m.pattern(g, paint)
    m.sculpt(g, s_wrinkle((0, 0, 0.45), (0, 0, 1), 0.05, 0.01, 0.2, seed=8)); m.sculpt(g, s_ridge(7, 0.006, seed=5)); m.sculpt(g, s_lumps(3, 0.014)); m.sculpt(g, s_wrinkle((0, 0, 1.5), (0, 0, 1), 0.04, 0.009, 0.16, seed=2))
    # ---- helm: the dark behind the slit, two lights in it, the tin over it
    m.bone('eyes', (0, -0.2, 1.337), 'head')
    m.ell((0, -0.075, 1.32), (0.215, 0.19, 0.12), C('#120c16'), 'head', fuse=None, mat=SK, sub=2)
    for sx in (1, -1):
        m.lathe([(0, -0.02), (0.047, -0.012), (0.05, 0.0), (0.03, 0.02), (0, 0.026)], GLOW, 'eyes', base=(sx * 0.098, -0.252, 1.337), axis=(sx * 0.25, -1, 0.05), n=8, mat='glow', thr=180, scale=(1.25, 0.72, 1))
    M = Matrix.Translation((0, -0.005, 1.29)) @ Matrix.Rotation(rad(6), 4, 'X')
    m.bone('visor', (0, -0.02, 1.31), 'head')
    part(m, 'sprout_helm', M, 'visor', {'visor': lambda v: mix(STEELC, C('#e8ece0'), 0.55) if abs(abs(v.z) - 0.15) < 0.02 else mix(STEELC, C('#6f6a5c'), 0.35 * (0.5 - v.z)), 'nose': C('#c99a3e'), 'hinge': C('#c99a3e')}, {'': TIN}, thr=35)
    for z in (0.112, 0.092):          # the ribs of the can
        pts = [M @ V((0.292 * math.sin(rad(a)), -0.292 * math.cos(rad(a)), z)) for a in range(-72, 73, 18)]; m.tube(pts, 0.009, C('#dfe5da'), 'visor', fuse=None, mat=TIN, n=4, sub=1)
    # ---- the plume: leaves front to back like a crest, tied where they leave the crown
    TP = V((0, 0.02, 1.5)); m.bone('crest', TP, 'head'); m.bone('crest2', TP + V((0, 0.08, 0.26)), 'crest'); m.bone('crest3', TP + V((0, 0.3, 0.42)), 'crest2')
    m.torus(TP + V((0, 0, 0.05)), 0.075, 0.024, TW, 'crest', mat='srfw_canvas', n=10, m=5); m.torus(TP + V((0, 0, 0.09)), 0.07, 0.02, dark(TW, 0.8), 'crest', rot=(6, 0, 0), mat='srfw_canvas', n=10, m=5)
    for i, (y, el, L, w, bn, cc) in enumerate(((-0.05, 112, 0.36, 0.1, ('crest', 'crest'), LEAFL), (-0.03, 92, 0.5, 0.125, ('crest', 'crest2'), LEAF), (0.0, 74, 0.64, 0.14, ('crest', 'crest2'), mix(LEAF, LEAFL, 0.5)), (0.03, 55, 0.74, 0.15, ('crest2', 'crest3'), LEAF), (0.05, 36, 0.74, 0.14, ('crest2', 'crest3'), LEAFD), (0.06, 16, 0.6, 0.12, ('crest', 'crest3'), LEAF))):
        leaf3(m, TP + V((0, y, 0.05)), (0, math.cos(rad(el)), math.sin(rad(el))), (1, 0, 0), L, w, cc, list(bn), curl=0.55, wave=0.02, seed=i + 2, rib=RIB, stalk=0.16, notch=0.16, nu=4, nv=7, fold=0.5)
    # ---- armour out of the salad drawer: cabbage pauldrons, a gorget, leaf tassets
    def cup(o, d, side, L, w, cc, bone, puff=0.35, seed=0):
        o, d, side = V(o), V(d).normalized(), V(side).normalized(); n = side.cross(d).normalized(); n = n if n.z > -0.2 else -n
        def fn(u, v):
            x = (u - 0.5) * 2; ww = w * (0.55 + 0.45 * math.sin(math.pi * min(1, v * 0.8 + 0.2))) * (1 - 0.35 * v ** 4); fr = 0.02 * math.sin(x * 9 + seed + v * 3) * v
            return o + d * (L * v * (1 - 0.12 * x * x)) + side * (x * ww) + n * (puff * L * math.sin(v * 2.4) * (1 - 0.55 * x * x) + fr) - V((0, 0, 1)) * (0.05 * x * x)
        def vc(u, v):
            x = abs(u - 0.5) * 2; q = mix(dark(cc, 0.6), light(cc, 0.1), v); return RIB if x < 0.13 else (mix(q, RIB, 0.55) if v > 0.9 else dark(q, 0.82) if int(v * 8 + x * 3) % 2 else q)
        m.sheet(fn, 6, 4, 0.022, cc, bone, mat=LF, vc=vc, back=0.6, thr=180)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('pad' + nm, (sx * 0.27, 0.02, 1.07), 'arm' + nm)
        cup((sx * 0.2, 0.02, 1.06), (sx * 1, 0.0, -0.42), (0, 1, 0), 0.36, 0.2, LEAFD, 'pad' + nm, 0.3, 1); cup((sx * 0.17, 0.0, 1.1), (sx * 1, 0, -0.18), (0, 1, 0), 0.29, 0.165, LEAFL, 'pad' + nm, 0.34, 2)
        rivet(m, (sx * 0.24, -0.01, 1.155), (sx * 0.3, 0, 1), 0.032, C('#c99a3e'), 'pad' + nm, mat=TIN, k=8)
    m.bone('tasF', (0, -0.26, 0.62), 'body'); m.bone('tasB', (0, 0.28, 0.62), 'body')
    for i in range(8):
        a = rad(i * 45 + 22.5); d = V((math.cos(a), math.sin(a), 0)); bn = 'tasF' if math.sin(a) < -0.4 else 'tasB' if math.sin(a) > 0.4 else 'body'
        cup(d * 0.245 + V((0, 0.02, 0.64)), d * 0.5 + V((0, 0, -1)), V((-d.y, d.x, 0)), 0.27, 0.125, LEAF if i % 2 else LEAFD, bn, 0.12, i)
    rope_belt(m, (0, 0.0, 0.655), 0.3, 0.3, 0.024, TW, 'body', n=16)
    m.lathe([(0.075, 0), (0.08, 0.02), (0.055, 0.034), (0, 0.036)], RED, 'body', base=(0, -0.335, 0.645), axis=(0, -1, 0.05), n=12, mat=SK); m.lathe([(0.056, 0.03), (0.056, 0.04), (0, 0.043)], FLE, 'body', base=(0, -0.335, 0.645), axis=(0, -1, 0.05), n=12, mat=SK)         # buckle: another slice
    for z, r, bn in ((0.86, 0.082, None),):
        pass
    for sx, pts, bn in ((1, [(0.505, -0.1, 0.76), (0.47, -0.2, 0.76)], 'foreL'), (-1, [(-0.53, 0.0, 0.735), (-0.55, -0.1, 0.71)], 'foreR')):          # twine wraps
        a, c_ = V(pts[0]), V(pts[1])
        for k in range(3):
            m.torus(a.lerp(c_, k / 2), 0.076, 0.017, TW if k % 2 else dark(TW, 0.75), bn, rot=frame_zy(c_ - a, (0, 0, 1)), mat='srfw_canvas', n=9, m=4)
    # ---- the shield (Sculta): red skin, wet white flesh, rays, a bite
    SN = V((0.3, -1, 0.34)).normalized(); SC = V((0.44, -0.44, 0.8)); MS = at(SC, SN, (0.25, 0.2, 1)) @ Matrix.Scale(1.06, 4)
    def flesh(v):
        r = math.hypot(v.x, v.y); return mix(FLE, RAY, max(0.0, min(1.0, (r - 0.29) / 0.09)) * 0.6) if r > 0.15 else mix(C('#f6d5da'), FLE, r / 0.15)
    part(m, 'radish_shield', MS, 'shield', {'skin': lambda v: mix(dark(RED, 0.6), RED, min(1, max(0, (v.z + 0.12) / 0.12))) if math.hypot(v.x, v.y) > 0.25 else C('#7c1836'), 'flesh': flesh, 'ray': RAY, 'boss': lambda v: mix(RED, FLE, max(0, min(1, (v.z - 0.1) / 0.16)))}, {'': SK}, thr=32)
    for k in range(7):
        a = rad(k * 40 + 95); rivet(m, MS @ V((0.418 * math.cos(a), 0.418 * math.sin(a), 0.054)), SN, 0.024, C('#c99a3e'), 'shield', mat=TIN, k=6)
    for i, (a, L) in enumerate(((-16, 0.2), (0, 0.26), (17, 0.2))):                    # its own little leaves at the top
        d = MS.to_3x3() @ V((math.sin(rad(a)), math.cos(rad(a)), 0)); leaf3(m, MS @ V((0.0, 0.42, 0.0)), d, MS.to_3x3() @ V((1, 0, 0)), L * 1.25, 0.06, LEAFL if i == 1 else LEAF, ['shield'], curl=0.15, seed=i, rib=RIB, stalk=0.3, nu=2, nv=5)
    # ---- the lance: a carrot as long as its bearer, green end behind, gripped by the stalks
    p0 = GH + LD * 0.13; Lc = 1.22; rr = lambda u: 0.128 * (1 - u) ** 0.72 + 0.004
    rnd = random.Random(4); prof = [(0, -0.01), (0.07, -0.015), (0.115, 0.008)]
    for k in range(17):
        u = (k + 0.6) / 17.5; q = rr(u); prof.append((q * (0.93 if k % 3 == 2 else 1.02 + 0.03 * rnd.random()), Lc * u))
    prof.append((0, Lc))
    pc = m.lathe(prof, CAR, 'lance', base=p0, axis=LD, n=11, mat=SK, thr=60)
    def car(v):
        h = (v - p0).dot(LD) / Lc; k = int(h * 17.5 + 0.4); return mix(mix(CARD if k % 3 == 2 else CAR, CARL, 0.45 if k % 3 == 0 else 0.1), C('#6f8a2c'), max(0, 0.6 - h * 14) if h < 0.05 else 0) if h < 0.93 else mix(CAR, CRM, 0.5)
    pc['vc'] = [car(v) for v in pc['v']]
    s1 = LD.orthogonal().normalized(); s2 = LD.cross(s1)
    for k in range(7):                                                  # hair roots
        u = 0.12 + 0.12 * k; a = k * 2.4; d = s1 * math.cos(a) + s2 * math.sin(a); o = p0 + LD * Lc * u + d * rr(u) * 0.9; m.tube([o, o + d * 0.05 + LD * 0.02, o + d * 0.085 + LD * 0.07], [0.011, 0.007, 0.002], CARL, 'lance', fuse=None, mat=SK, n=4, sub=1)
    m.cyl(GH - LD * 0.2, GH + LD * 0.15, 0.042, C('#6f9a3a'), 'lance', n=8, mat=SK)
    for h in (-0.13, 0.115):
        m.torus(GH + LD * h, 0.047, 0.016, TW, 'lance', rot=frame_zy(LD, s1), mat='srfw_canvas', n=9, m=4)
    m.bone('frond', GH - LD * 0.2, 'lance')
    for i in range(6):                                                  # carrot tops trailing off the butt
        a = i * math.tau / 6; d = (-LD * (0.95 if i % 2 else 0.75) + (s1 * math.cos(a) + s2 * math.sin(a)) * 0.5).normalized(); L = 0.36 + 0.07 * (i % 3)
        leaf3(m, GH - LD * 0.17, d, d.cross(V((0.2, 0.3, 1))), L, 0.075, (LEAFL, LEAF, mix(LEAF, LEAFL, 0.4))[i % 3], ['frond'], curl=0.35, wave=0.03, seed=i + 9, rib=RIB, stalk=0.3, notch=0.62, nu=2, nv=9)

    # ---------------------------------------------------------------- motion
    pl = lambda t, k=1.0, bk=0.0, f=2: {'crest': R(bk * 0.4 + 3 * k * sn(t * f), 2 * k * sn(t), 0), 'crest2': R(bk * 0.7 + 5 * k * sn(t * f, -0.12), 4 * k * sn(t, -0.1), 0), 'crest3': R(bk + 8 * k * sn(t * f, -0.24), 5 * k * sn(t, -0.2), 0), 'frond': R(6 * k * sn(t * f, -0.1), 6 * k * sn(t, 0.2), 0), 'padL': R(0, -3 * k * sn(t * 2), 0), 'padR': R(0, 3 * k * sn(t * 2), 0)}

    def idle(t):              # at attention, more or less; thumps the lance once a breath and looks both ways
        th = bump(t, 0.68, 0.74, 0.8); up = bump(t, 0.58, 0.68, 0.74)
        return legs(m, merge({'body': T(0.008 * sn(t), 0, -0.012 + 0.01 * sn(t * 2), 0, 1.2 * sn(t), 0), 'chest': P((0, 0, 0), (1.5 * sn(t * 2), 0, 2 * sn(t)), (1 + 0.012 * sn(t * 2),) * 2 + (1,)), 'head': R(-2 * sn(t * 2, -0.1) + 5 * th, 0, 13 * (cyc(t, 0.08, 0.16, 0.3, 0.38) - cyc(t, 0.4, 0.48, 0.55, 0.64))), 'armL': R(3 * sn(t * 2, -0.1), 0, 0), 'armR': T(0, 0, 0.05 * up - 0.03 * th, -4 * up, 0, 0), 'lance': R(-2 * up + 3 * th, 0, 0), 'visor': R(4 * th, 0, 0), 'eyes': P(s=(1, 1, 1 - 0.92 * bump(t, 0.4, 0.42, 0.46))), 'tasF': R(1.5 * sn(t * 2), 0, 0)}, pl(t, 0.8), {'crest3': R(-16 * th, 0, 0)}))
    m.clip('idle', 2.6, idle, True)
    gait(m, dur=0.56, step=0.66, lift=0.13, stance=0.52, bob=0.035, crouch=0.03, sway=0.03, lean=9, roll=5, yaw=8, arm=8, fore=3, bend=4, heel=14, toe=26, extra=lambda t: merge(pl(t, 1.0, 16, 2), {'armL': R(-10, 0, 6), 'armR': R(-4, 0, 0), 'lance': R(24 + 2 * sn(t * 2), 0, 0), 'visor': R(3 * sn(t * 2), 0, 0), 'tasF': R(-10 - 8 * abs(sn(t)), 0, 0), 'tasB': R(8 + 8 * abs(sn(t)), 0, 0)}))
    WIND = {'body': T(0, 0.14, -0.05, -6, 0, -24), 'chest': R(-4, 0, -24), 'head': R(6, 0, 42), 'armR': T(0, 0.1, 0.0, 30, 10, 0), 'foreR': R(-34, 0, 0), 'handR': R(6), 'lance': R(40, 0, 16), 'armL': R(-24, 0, 24), 'foreL': R(-10), 'crest': R(-6), 'crest2': R(-8), 'crest3': R(-12), 'frond': R(-20), '@L': T(0, -0.06, 0), '@R': T(0, 0.1, 0, 8)}
    HIT = {'body': T(0, -0.36, -0.12, 16, 0, 22), 'chest': R(8, 0, 24), 'head': R(-14, 0, -36), 'armR': T(0, -0.14, 0.02, -34, 6, 0), 'foreR': R(14, 0, 0), 'handR': R(4), 'lance': R(56, 0, -22), 'armL': R(24, -20, -10), 'foreL': R(10), 'crest': R(12), 'crest2': R(16), 'crest3': R(24), 'frond': R(30), 'visor': R(6), 'tasF': R(-22), 'tasB': R(24), '@L': T(0, -0.32, 0), '@R': T(0, 0.14, 0, 30)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.46, HIT, 'I'), (0.62, {**HIT, 'crest': R(-8), 'crest2': R(-10), 'crest3': R(-14)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.1, -0.04, -12, -6, 10), 'chest': R(-6), 'head': R(-14, 8, 10), 'visor': R(-24), 'armL': R(-30, 6, 10), 'armR': R(16, 10, 0), 'lance': R(-10, 10, 0), 'crest': R(12), 'crest2': R(20), 'crest3': R(30), 'tasF': R(-16)}, 'o'), (0.6, {'visor': R(6), 'crest2': R(-10), 'crest3': R(-16)}), (1, {})])), False)
    # cast: the butt goes down, the shield goes up, the leaves stand on end and something answers from under the floor
    m.clip('cast', 1.2, lambda t: legs(m, merge({'body': T(0, 0.02, -0.07 + 0.012 * sn(t * 4), -4, 0, 0), 'chest': R(-6), 'head': R(-10 + 2 * sn(t * 4), 0, 0), 'armL': R(-52 + 3 * sn(t * 2), -20, 0), 'foreL': R(-24), 'armR': R(-26, 16, 0), 'foreR': R(-16), 'lance': R(-34 + 2 * sn(t * 4), 8, 0), '@L': T(0.05, -0.05, 0), '@R': T(-0.05, 0.05, 0), 'visor': R(3 * sn(t * 4)), 'tasF': R(-8 + 4 * sn(t * 4)), 'tasB': R(8 - 4 * sn(t * 4))}, pl(t, 1.4, -10, 4))), True)
    WL = {'eyes': P((0, 0.12, 0), (0, 0, 0), (0.8, 0.5, 0.04)), 'crest': R(-20, 10, 0), 'crest2': R(-30, 20, 0), 'crest3': R(-40, 24, 0)}
    LY = {'body': T(0, 0.36, -0.28, -82, 0, 8), 'chest': R(-4), 'head': R(16, 0, 18), 'visor': R(-46), 'armL': R(8, 10, 0), 'foreL': R(-4), 'armR': R(-30, 34, 0), 'foreR': R(-20), 'lance': R(28, 30, 30), 'legL': R(-16, -10, 0), 'legR': R(-6, 12, 0), 'shinL': R(20), 'frond': R(14)}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.1, {'body': T(0, 0.04, 0.02, -8), 'head': R(-14), 'visor': R(-16), 'armR': R(-20, 10, 0)}, 'o'), (0.42, {**LY, 'legL': R(-40, -8, 0), 'legR': R(-36, 8, 0)}, 'I'), (0.52, {**LY, 'body': T(0, 0.36, -0.22, -76, 0, 8), 'visor': R(-66), 'crest3': R(20)}, 'o'), (0.62, LY, 'I'), (0.92, {**LY, **WL}, 'o'), (1, {**LY, **WL})]), False)


# ------------------------------------------------------------------ mon_brine_slime
# Best before the war. The jar cracked, the brine stayed, and it wears the glass the way a snail wears a shell. Its eyes are
# two pearl onions, its fists are gherkins, and the lid still pops.

HOLE = [(-0.05, 0.02), (0.09, 0.055), (0.14, 0.015), (0.2, 0.1), (0.275, 0.12), (0.24, 0.21), (0.30, 0.3), (0.215, 0.34), (0.2, 0.45), (0.1, 0.41), (0.045, 0.52), (-0.035, 0.42), (-0.13, 0.475), (-0.165, 0.36), (-0.285, 0.36), (-0.24, 0.25), (-0.29, 0.16), (-0.19, 0.13), (-0.15, 0.04)]
_md0 = A_._matdef


def _md(m, mat, col):
    """The brine glows and the glass is clean; both keep monlib_a's names for see-through skins."""
    d = _md0(m, mat, col)
    if m.name == 'mon_brine_slime' and mat == 'jelly':
        d['name'] = 'aotd_brine'; d['emissiveFactor'] = [0.22, 0.36, 0.03]; d['pbrMetallicRoughness']['roughnessFactor'] = 0.12
    if m.name == 'mon_brine_slime' and mat == 'film':
        d['name'] = 'aotd_jar'; d['pbrMetallicRoughness']['roughnessFactor'] = 0.06; d['doubleSided'] = False
    return d


A_._matdef = _md


@A_.beast('mon_brine_slime', tris=8900, size=1.1)
def mon_brine_slime(m):
    BR = C('#9cc41a'); BRL = C('#d2ec4a'); BRD = C('#55780f'); GL = C('#8fdcd2'); GLE = C('#e2fff4'); PK = C('#4c7a1c'); PKL = C('#8fb53a'); PKD = C('#29480f'); ON = C('#f4eede'); LIDC = C('#d8a83e'); RUSTC = C('#8a4420'); PAP = C('#efe2bd'); INKR = C('#b3261e'); MOUTH = C('#3a3008'); DILL = C('#3f7d2a'); CORE = C('#d6ff2e')
    snap, bump_ = A_.snap, bump
    m.bone('body', (0, 0, 0.0)); m.bone('jar', (0, 0.14, 0.05), 'body'); m.bone('lid', (0, 0.42, 0.88), 'jar'); m.bone('face', (0, -0.2, 0.3), 'body'); m.bone('jaw', (0, -0.42, 0.27), 'face'); m.bone('lids', (0, -0.4, 0.5), 'face')
    F = Fr((0, 0.12, 0.05), (-15, 5, 0)); FM = Matrix.Translation(F.o) @ F.R.to_4x4()
    m.bones['lid'] = (F.p(0, 0.27, 0.79), 'jar')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.3, -0.24, 0.3), 'face'); m.bone('fore' + nm, (sx * 0.52, -0.36, 0.34), 'arm' + nm); m.bone('fist' + nm, (sx * 0.62, -0.48, 0.42), 'fore' + nm)
    # ---- the brine: what is left in the jar, the bulge that came out of the hole, and the foot it goes about on
    m.voxels = {'j': 0.021}; m.wsmooth = 9; m.noise = 0.05; m.ao = 0.2; m.fuse_tris = {'j': 2500}
    J = dict(mat='jelly', fuse='j')
    m.lathe([(0, 0.04), (0.3, 0.045), (0.325, 0.09), (0.325, 0.5), (0.3, 0.585), (0.0, 0.6)], BR, 'jar', base=F.o, axis=F.d(0, 0, 1), n=20, thr=180, **J)
    m.ell((0, -0.22, 0.33), (0.3, 0.27, 0.27), BR, 'face', sub=3, **J); m.ell((0, -0.32, 0.45), (0.22, 0.17, 0.17), BR, 'face', sub=3, **J)
    m.ell((0, -0.08, 0.055), (0.56, 0.54, 0.085), BR, 'body', sub=3, **J)
    rnd = random.Random(3)
    for k in range(12):
        a = math.tau * k / 12 + 0.25 * rnd.random(); r = 0.5 + 0.09 * rnd.random(); s = 0.08 + 0.06 * rnd.random(); m.ell((math.cos(a) * r, -0.08 + math.sin(a) * r * 0.95, s * 0.42), (s * 1.3, s * 1.2, s * 0.55), BR, 'body', **J)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.tube([(sx * 0.2, -0.24, 0.32), (sx * 0.36, -0.28, 0.29), (sx * 0.52, -0.36, 0.33), (sx * 0.6, -0.45, 0.4)], [0.14, 0.105, 0.082, 0.095], BR, bones=['face', 'arm' + nm, 'fore' + nm, 'fist' + nm], n=8, **J)
        m.ell((sx * 0.13, -0.41, 0.53), (0.105, 0.09, 0.095), BR, 'face', **J)
    for (x, y, h, r) in ((0.2, -0.2, 0.79, 0.055), (-0.05, -0.29, 0.77, 0.06), (0.0, -0.33, 0.68, 0.035), (-0.24, -0.14, 0.78, 0.045)):         # it froths out from under the lid
        m.ell(F.p(x, y, h), r, BRL, 'jar', **J)
    m.tones.append(lambda p, n, c: mix(mix(BRD, c, A_.smooth01((p.z + 0.02) / 0.3)), BRL, 0.75 * A_.smooth01((n.z - 0.3) / 0.6) * A_.smooth01((p.z - 0.02) / 0.1)))
    def al(p, n):
        q = F.R.transposed() @ (p - F.o); inj = q.z > 0.12 and math.hypot(q.x, q.y) < 0.345 and p.y > -0.2
        return 0.2 if inj else 0.66 - 0.16 * A_.smooth01((p.z - 0.1) / 0.3) + (0.25 if p.z < 0.06 else 0.0)
    m.alpha = {'j': al}
    m.bone('core', F.p(0, 0.02, 0.2), 'jar'); m.ell(F.p(0, 0.02, 0.2), (0.075, 0.075, 0.085), CORE, 'core', fuse=None, mat='lamp', sub=2)         # the light it keeps inside
    # ---- glass (Sculta), its broken edge, the cracks that run from it
    edge = [V((x, z, 0)) for x, z in HOLE]

    def glass(v):
        return mix(GL, GLE, 0.6) if v.z > 0.7 or v.z < 0.035 else GL
    for pc in part(m, 'pickle_jar', FM, 'jar', {'glass': glass}, {'': 'film'}, thr=30):
        inv = FM.inverted(); pc['va'] = []
        for v in pc['v']:
            q = inv @ v; pc['va'].append(0.66 if q.z > 0.7 else 0.55 if q.z < 0.04 else 0.36 + 0.16 * A_.smooth01((q.z - 0.5) / 0.15)); pc['tint'] = 0.0
    Rj = lambda z: 0.36 if 0.03 < z < 0.52 else 0.33 + z if z <= 0.03 else 0.36 - (z - 0.52) * 0.32
    onj = lambda x, z, d=0.0: F.p(x, -math.sqrt(max(0.0, (Rj(z) + d) ** 2 - x * x)), z)
    n_ = len(HOLE); v, f = [], []
    for x, z in HOLE:
        v += [onj(x, z, 0.004), onj(x, z, -0.026), onj(x * 1.03, z + (z - 0.25) * 0.05, 0.005)]
    for i in range(n_):
        j = (i + 1) % n_; f += [(i * 3, j * 3, j * 3 + 1, i * 3 + 1), (i * 3 + 2, j * 3 + 2, j * 3, i * 3)]
    f += [tuple(reversed(q)) for q in f]
    m.mesh(v, f, GLE, 'jar', 'gloss', 20, tint=0.0)
    for pts in ([(0.045, 0.52), (0.07, 0.57), (0.03, 0.6)], [(0.30, 0.3), (0.335, 0.33), (0.33, 0.4)], [(-0.285, 0.36), (-0.32, 0.42), (-0.29, 0.5), (-0.31, 0.55)], [(0.2, 0.45), (0.24, 0.5), (0.22, 0.56)], [(-0.29, 0.16), (-0.335, 0.13)], [(-0.13, 0.475), (-0.16, 0.54), (-0.12, 0.59)]):
        w_ = 0.009; v, f = [], []
        for i, (x, z) in enumerate(pts):
            k = w_ * (1 - i / len(pts)); v += [onj(x - k, z - k * 0.4, 0.004), onj(x + k, z + k * 0.4, 0.004)]
        for i in range(len(pts) - 1):
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        m.mesh(v, f + [tuple(reversed(q)) for q in f], GLE, 'jar', 'gloss', 180, tint=0.0)
    ring = lambda a, z, d=0.004: F.p(math.cos(rad(a)) * (Rj(z) + d), math.sin(rad(a)) * (Rj(z) + d), z)
    for a, da, z0, z1 in ((-150, 7, 0.16, 0.5), (-162, 3, 0.22, 0.46), (-28, 4, 0.36, 0.5), (100, 5, 0.12, 0.48)):           # window light on the shoulder: this is what says glass
        N = 6; v, f = [], []
        for i in range(N + 1):
            z = z0 + (z1 - z0) * i / N; k = da * math.sin(math.pi * (0.12 + 0.76 * i / N)); v += [ring(a - k, z), ring(a + k, z)]
        for i in range(N):
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        m.mesh(v, f, (0.95, 1.0, 0.97), 'jar', 'film', 180, va=[0.8] * len(v), fix=False, tint=0.0)
    # ---- the label, half off: a gherkin in a red band
    N, M_ = 9, 6; v, vc, f = [], [], []
    for j in range(M_ + 1):
        for i in range(N + 1):
            a = -34 + 96 * i / N; z = 0.12 + 0.3 * j / M_; cr = A_.smooth01((i / N + j / M_ - 1.45) / 0.55); v.append(ring(a, z, 0.006 + 0.09 * cr) - F.d(0, 0, 1) * 0.1 * cr); u, w = i / N, j / M_
            vc.append(INKR if j in (0, M_) else mix(PAP, C('#a88a52'), 0.5 * cr + 0.25 * rnd.random()))
    for j in range(M_):
        for i in range(N):
            f.append((j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i))
    m.mesh(v + v, f + [tuple(len(v) + i for i in reversed(q)) for q in f], vc + [dark(c, 0.7) for c in vc], 'jar', 'wax', 180, tint=0.0)
    def spot(a0, z0, ra, rz, col, d, n=12, tilt=0.0):
        v = [ring(a0, z0, d)] + [ring(a0 + ra * math.cos(math.tau * k / n), z0 + rz * math.sin(math.tau * k / n) + tilt * math.cos(math.tau * k / n), d) for k in range(n)]; m.mesh(v, [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)], col, 'jar', 'wax', 180, tint=0.0)
    spot(6, 0.27, 24, 0.052, PK, 0.013, tilt=0.03); spot(-3, 0.277, 12, 0.014, PKL, 0.017, 8, 0.015)
    # ---- the lid (Sculta), popped at the front
    part(m, 'jar_lid', FM @ Matrix.Translation((0, 0.27, 0.8)) @ Matrix.Rotation(rad(-17), 4, 'X') @ Matrix.Translation((0, -0.27, 0)), 'lid',
         {'lid': lambda p: mix(LIDC, RUSTC, max(0.0, min(1.0, 0.75 * noise.noise(p * 9) + 0.1 + (0.5 if p.z < 0.01 else 0)))), 'button': C('#b3261e'), 'k': dark(LIDC, 0.72)}, {'': 'brass', 'button': 'gloss'}, thr=35)
    # ---- pickles: four whole ones in the jar, one on the end of each arm
    def pickle(c, d, L, r, bone, seed, bend=0.12, lite=0.0, n=9):
        c, d = V(c), V(d).normalized(); s_ = d.orthogonal().normalized(); rn = random.Random(seed); ph = rn.random() * 6
        pts = [c + d * (L * (u - 0.5)) + s_ * (bend * L * (1 - (2 * u - 1) ** 2)) for u in (0, 0.12, 0.35, 0.65, 0.88, 1)]
        pc = m.ctube(pts, [r * 0.42, r * 0.86, r, r * 0.97, r * 0.8, r * 0.36], [mix(PKD, PK, 0.4), PK, light(PK, lite), PK, mix(PK, PKL, 0.6), PKL], bone, n=n, sub=2, mat='wax', twist=0.12, tint=0.0)
        ctr = lambda v: min(pts, key=lambda p: (v - p).length)
        for i, v in enumerate(pc['v']):
            w = noise.noise(v * 26 + V((ph, 0, 0))); o = v - ctr(v); e = o - d * o.dot(d)
            if e.length > 1e-4:
                pc['v'][i] = v + e.normalized() * r * 0.16 * w
            pc['vc'][i] = mix(pc['vc'][i], PKL if w > 0 else PKD, min(0.65, abs(w) * 1.5))
        for k in range(7):                                   # warts
            u = 0.15 + 0.7 * rn.random(); a = rn.random() * math.tau; e = s_ * math.cos(a) + d.cross(s_) * math.sin(a); p = c + d * (L * (u - 0.5)) + s_ * (bend * L * (1 - (2 * u - 1) ** 2)) + e * r * 0.95; m.cone(p, p + e * r * 0.3, r * 0.24, r * 0.05, PKL, bone, n=5, mat='wax')
        m.ctube([pts[-1], pts[-1] + d * r * 0.4, pts[-1] + d * r * 0.7 + s_ * r * 0.3], [r * 0.16, r * 0.12, r * 0.12], C('#8a7a3a'), bone, n=5, sub=1, mat='wax')
    PIN = {'pk0': ((0.215, -0.08, 0.33), (0.12, 0.1, 1), 0.4, 0.078), 'pk1': ((-0.215, -0.02, 0.34), (-0.2, -0.05, 1), 0.42, 0.082), 'pk2': ((0.06, 0.2, 0.33), (0.35, 0.05, 1), 0.42, 0.075), 'pk3': ((-0.02, -0.1, 0.5), (1, 0.25, 0.22), 0.36, 0.068)}
    for i, (k, (c, d, L, r)) in enumerate(PIN.items()):
        m.bone(k, F.p(*c), 'jar'); pickle(F.p(*c), F.d(*d), L, r, k, i + 2)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        pickle((sx * 0.63, -0.53, 0.47), (sx * 0.28, -0.42, 0.86), 0.42, 0.098, 'fist' + nm, 9 + sx, bend=0.14 * sx, lite=0.1, n=10)
    # ---- dill, garlic, peppercorns
    m.bone('dill', F.p(-0.18, -0.24, 0.8), 'jar'); o = F.p(-0.16, -0.22, 0.8)
    for k in range(9):
        a = -2.2 + 0.28 * k; e = V((math.cos(a) * 0.7, math.sin(a) * 0.6, 0.25 - 0.12 * (k % 3))); m.shard(o, e, (0, 0, 1), 0.16 + 0.05 * (k % 3), 0.013, 0.007, 'quill', DILL if k % 2 else PKL, 'dill', mat='wax', closed=True, curl=0.7, tint=0.0)
    m.bone('clove', (0.3, 0.1, 0.12), 'body'); m.ell((0.36, -0.32, 0.105), (0.052, 0.06, 0.05), C('#f3e6e4'), 'body', fuse=None, mat='wax', rot=(20, 0, 40), sub=2)
    for (x, y, z, bn) in ((0.2, -0.3, 0.2, 'face'), (-0.16, -0.34, 0.18, 'face'), (-0.4, -0.2, 0.09, 'body'), (0.1, -0.52, 0.08, 'body'), (-0.1, -0.5, 0.07, 'body'), (0.27, -0.12, 0.42, 'jar'), (-0.36, 0.2, 0.08, 'body')):
        m.ball((x, y, z), 0.021, C('#2c2016'), bn, mat='wax', sub=1)
    # ---- bubbles
    for i in range(4):
        q = F.p((0.12, -0.14, 0.02, -0.05)[i], (-0.2, -0.16, -0.22, 0.1)[i], 0.16); m.bone('bub%d' % i, q, 'jar'); m.ball(q, 0.026 + 0.008 * (i % 2), C('#f2ff9a'), 'bub%d' % i, mat='lamp', sub=1)
    # ---- face: pearl onions, and a mouth with the jar's own teeth
    for sx, r in ((1, 0.098), (-1, 0.084)):
        m.orb((sx * 0.13, -0.465, 0.555), r, (sx * 0.22, -1, 0.34), 'face', iris='#8f9a3c', white=ON, pupil=0.66, iris_r=0.62, lid=mix(BR, BRD, 0.55), lid_open=50 if sx > 0 else 30, lid_tilt=10, low=-62, lidbone='lids', n=12, lid_mat='gloss')
        for a in (-0.9, 0.0, 0.9):              # the veins of an onion
            d = V((sx * 0.22, -1, 0.34)).normalized(); s_ = d.cross(V((0, 0, 1))).normalized(); u = s_.cross(d); c = V((sx * 0.13, -0.465, 0.555)); m.ctube([c + (d * math.cos(t) + (s_ * math.sin(a) + u * math.cos(a) * -1) * math.sin(t)) * r * 1.004 for t in (0.75, 1.0, 1.3)], [0.002, 0.004, 0.005], C('#b9c08a'), 'face', n=4, sub=1, mat='gloss', tint=0.0)
    N = 14; v, vc, f = [], [], []

    def lip(a, r, dep):
        x = math.cos(a) * 0.17 * r; z = 0.335 + math.sin(a) * (0.085 if math.sin(a) < 0 else 0.045) * r + 0.8 * x * x
        y = -0.22 - 0.27 * math.sqrt(max(0.0, 1 - (x / 0.3) ** 2 - ((z - 0.33) / 0.27) ** 2)) + dep; return V((x, y - 0.004, z))
    LP = mix(BR, BRD, 0.7)
    for r, dep, c in ((1.25, 0.025, LP), (1.13, -0.02, light(LP, 0.3)), (1.0, -0.012, LP), (0.9, 0.02, MOUTH), (0.0, 0.03, dark(MOUTH, 0.45))):
        for k in range(N):
            v.append(lip(math.tau * k / N, r, dep)); vc.append(c)
    for i in range(4):
        for k in range(N):
            f.append((i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))
    f = [q if (v[q[2]] - v[q[0]]).cross(v[q[3]] - v[q[1]]).y < 0 else tuple(reversed(q)) for q in f]
    m.mesh(v, f, vc, 'jaw', 'gloss', 180, tint=0.0)
    for (a, L, w) in ((205, 0.07, 0.026), (232, 0.05, 0.022), (262, 0.085, 0.028), (292, 0.055, 0.022), (325, 0.075, 0.027), (60, 0.055, 0.022), (118, 0.065, 0.024)):          # shards for teeth
        p = lip(rad(a), 1.0, -0.012); up = 1 if a > 180 else -1; m.shard(p - V((0, 0, up * 0.012)), (0.12 * math.cos(rad(a * 3)), -0.12, up), (0, -1, 0), L, w, 0.012, 'spine', [mix(GL, GLE, 0.3), GLE, (1, 1, 1)], 'jaw', mat='gloss', closed=True, tint=0.0, thr=20)

    # ---------------------------------------------------------------- motion: the brine leads, the jar follows late, the pickles later still
    m.spring('lid', F.p(0, -0.3, 0.86), f=4.5, damp=0.22, limit=26, gain=0.7); m.spring('dill', F.p(-0.2, -0.42, 0.7), f=2.6, damp=0.25, limit=40)

    def drift(t, amt, lag=0.0):
        p = {}
        for i, k in enumerate(PIN):
            p[k] = P((0.012 * amt * sn(t, i * 0.3), 0.012 * amt * sn(t, i * 0.4 + 0.2), 0.022 * amt * sn(t, i * 0.27)), (6 * amt * sn(t, i * 0.31) + lag * (6 + 2 * i), 6 * amt * sn(t, i * 0.2 + 0.4), 14 * amt * sn(t, i * 0.23)))
        return p

    def fizz(t, f_=2):
        p = {}
        for i in range(4):
            u = (t * f_ + i * 0.27) % 1.0; k = math.sin(math.pi * min(1, u * 1.02)) ** 0.5 if u < 0.98 else 0.0; p['bub%d' % i] = P((0.02 * sn(u, i * 0.2), 0, 0.4 * u), (0, 0, 0), max(0.02, k * (0.6 + 0.5 * u)))
        return p
    sq = lambda k: {'body': P(s=(1 + 0.14 * k, 1 + 0.14 * k, 1 - 0.1 * k))}

    def idle(t):
        a = sn(t); bl = bump(t, 0.55, 0.62, 0.72)
        return merge(sq(0.12 * a), {'jar': R(1.5 * sn(t, -0.2), 1.6 * sn(t, 0.1), 0), 'face': P((0, -0.01 * a, 0.012 * sn(t, 0.1)), (3 * sn(t, 0.05), 0, 5 * sn(t, 0.3)), (1 + 0.02 * a, 1, 1 - 0.03 * a)), 'armL': R(5 * sn(t, 0.2), 4 * a, 0), 'armR': R(5 * sn(t, 0.45), 4 * a, 0), 'foreL': R(6 * sn(t, 0.1), 0, 6 * a), 'foreR': R(6 * sn(t, 0.35), 0, 6 * a), 'fistL': R(8 * sn(t), 6 * sn(t, 0.2), 0), 'fistR': R(8 * sn(t, 0.4), 6 * sn(t, 0.6), 0), 'jaw': P((0, 0, 0), (0, 0, 0), (1 + 0.05 * a, 1, 1 + 0.35 * bl)), 'lid': R(-9 * bl)}, drift(t, 1.0), fizz(t), A_.lids(t, 0.12, 0.5, 0.86, deg=62))
    m.clip('idle', 2.4, idle, True)

    def move(t):          # reaches out with both pickles, plants them, and hauls its house after it
        rch = A_.pulse(t, 0.02, 0.3, 0.4, 0.62); hl = bump(t, 0.4, 0.62, 0.95)
        p = merge(sq(-0.4 * hl + 0.35 * rch), {'body': P((0, -0.06 * rch + 0.05 * hl, 0), (0, 0, 0), (1 - 0.05 * rch, 1 + 0.16 * rch, 1)), 'jar': P((0, 0.05 * rch - 0.03 * hl, 0.02 * hl), (-11 * rch + 15 * hl, 4 * sn(t), 0)), 'face': P((0, -0.08 * rch, 0.02 * hl), (9 * rch - 6 * hl, 0, 0)), 'lids': R(14 * hl), 'jaw': P(s=(1, 1, 1 + 0.4 * hl))}, drift(t, 0.5, 1.4 * hl - 1.2 * rch), fizz(t, 1))
        for sx, nm in ((1, 'L'), (-1, 'R')):
            p['arm' + nm] = P((0, -0.05 * rch, 0.05 * bump(t, 0.0, 0.14, 0.3)), (10 * rch - 14 * hl - 20 * bump(t, 0.0, 0.14, 0.3), 0, sx * (-24 * rch + 16 * hl))); p['fore' + nm] = P((0, 0, 0), (22 * rch, 0, sx * -14 * rch), (1 + 0.06 * rch, 1 + 0.25 * rch, 1)); p['fist' + nm] = R(58 * rch - 10 * hl, 0, 0)
        return p
    m.clip('move', 0.84, move, True)

    def attack(t):        # rears the whole jar back, both gherkins up, and brings them down with the lid rattling
        w = A_.pulse(t, 0.0, 0.24, 0.3, 0.42); k = snap(t, 0.32, 0.46) * (1 - seg(t, 0.6, 0.98))
        p = merge(sq(-0.6 * w + 0.8 * k), {'body': P((0, 0.1 * w - 0.26 * k, 0)), 'jar': R(-14 * w + 24 * k), 'face': P((0, -0.06 * k, 0.05 * w - 0.03 * k), (-20 * w + 20 * k, 0, 0)), 'jaw': P((0, 0, 0), (0, 0, 0), (1 + 0.2 * max(w, k), 1, 1 + 1.1 * w + 0.5 * k)), 'lids': R(-12 * w + 24 * k), 'lid': R(-30 * bump(t, 0.36, 0.5, 0.75))}, drift(t, 0, -2.2 * w + 3 * k), fizz(t, 2))
        for sx, nm in ((1, 'L'), (-1, 'R')):
            p['arm' + nm] = R(-74 * w + 14 * k, sx * -24 * w, sx * -22 * k); p['fore' + nm] = P((0, 0, 0), (-44 * w + 16 * k, 0, 0), (1, 1 + 0.2 * k, 1)); p['fist' + nm] = R(-26 * w + 62 * k, 0, 0)
        return p
    m.clip('attack', 0.66, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.25, 0.8)); wob = math.sin(t * 26) * (1 - t) * 0.5
        return merge(sq(0.5 * k + 0.3 * wob), {'jar': P((0, 0.04 * k, 0), (-15 * k + 4 * wob, 7 * k, 8 * k)), 'face': P((0, 0.07 * k, 0), (-14 * k, 0, 8 * k)), 'jaw': P(s=(0.8 + 0.2 * (1 - k), 1, 1 + 1.0 * k)), 'lids': R(64 * k), 'armL': R(-34 * k, -20 * k, 0), 'armR': R(-34 * k, 20 * k, 0), 'lid': R(-22 * k)}, drift(t, 0, -2.5 * k + wob), fizz(t, 1))
    m.clip('hit', 0.38, hit, False)

    def cast(t):          # shaken: everything rises, the lid chatters
        sh = sn(t * 6)
        p = merge(sq(-0.22 + 0.08 * sn(t * 2)), {'jar': R(-5, 2.5 * sh, 0), 'face': P((0, -0.02, 0.03), (-6, 0, 4 * sn(t))), 'jaw': P(s=(0.85, 1, 1.7 + 0.2 * sh)), 'lids': R(-8), 'lid': R(-14 - 9 * abs(sh)), 'armL': R(-52, -22, 6 * sh), 'armR': R(-52, 22, -6 * sh), 'fistL': R(-14 + 6 * sh), 'fistR': R(-14 - 6 * sh)}, drift(t * 2, 1.8), fizz(t, 3))
        return p
    m.clip('cast', 1.2, cast, True)

    def death(t):         # the jar goes over with a clunk, the lid rolls off, the brine lies down flat
        up = bump(t, 0.0, 0.12, 0.26); a = seg(t, 0.16, 0.5) ** 1.6; b2 = bump(t, 0.5, 0.58, 0.7); fl = seg(t, 0.28, 0.72)
        p = {'body': P(s=(1 + 0.3 * fl, 1 + 0.3 * fl, 1)), 'face': P((0, -0.1 * fl, -0.2 * fl), (12 * fl, 0, 0), (1 + 0.45 * fl, 1 + 0.25 * fl, max(0.12, 1 + 0.2 * up - 0.88 * fl))), 'jar': P((0.3 * a / (1 + 0.3 * fl), 0.05 * a, 0.3 * a), (15 * a, 86 * a - 9 * b2, 0), (1 / (1 + 0.3 * fl), 1 / (1 + 0.3 * fl), 1) if a <= 0 else (1, 1, 1)), 'lids': R(-10 * up + 100 * fl), 'jaw': P(s=(1, 1, 1 + 1.2 * up)),
             'armL': R(20 * fl, 14 * fl, 0), 'armR': R(20 * fl, -14 * fl, 0), 'fistL': R(60 * fl), 'fistR': R(56 * fl), 'lid': P((0, -0.1 * fl, 0.34 * seg(t, 0.4, 0.8)), (-60 * seg(t, 0.35, 0.8), 0, 0))}
        p['core'] = P(s=max(0.02, 1 + 0.5 * bump(t, 0.4, 0.55, 0.7) - 0.98 * seg(t, 0.6, 0.95)))
        for i in range(4):
            p['bub%d' % i] = P(s=0.02)
        for i, k in enumerate(PIN):
            p[k] = P((0.0, -0.03 * i * fl, (0.1 if i in (0, 3) else -0.02) * fl), (10 * fl, 0, 30 * fl))
        return p
    m.clip('death', 1.4, death, False)
