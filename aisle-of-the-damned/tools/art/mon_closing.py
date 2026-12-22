"""The packs of the Grand Closing (raid_grand_closing), Vane Consolidated's flagship on its last night (see monsters.py).

  mon_shutter_guard        Closing-Time Guard: a roller shutter that learned to walk, two eyes in the gap at the top
  mon_feral_cart           Feral Cart: a trolley with its basket for jaws, coin-lock chain for a tail
  mon_bargain_fiend        Doorbuster Devotee: queued so long in its pyjamas that its arms grew; carrier bags for wings
  mon_clearance_mannequin  Clearance Mannequin: no face, so somebody stuck a % where it goes. Hits you with its own arm
  mon_shadow_shopper       Shadow Shopper: what is left of a customer when the lights go out, grinning in barcode

All on the second-edition kit (monlib_b.py). Hard parts from tools/art/sculta/closing/*.sculta."""
import math, os, random
import bpy, bmesh
from monlib_b import *
from monlib import HERE
from mathutils import Vector, Matrix, Euler

rad = math.radians
SC_DIR = os.path.join(HERE, 'sculta', 'closing')
SALE = C('#d9201c'); SALED = C('#8e1216'); STICK = C('#ffe14a'); PAPERW = C('#f4efe2')
_PARTS = {}


def sc(m, name, F, bone, cols, mats='srfw_iron', scale=1.0, only=None, worn=0.034):
    """Parts built by Sculta, placed in frame F. bone, cols, mats: one for all, or {part name prefix: value}."""
    if name not in _PARTS:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SC_DIR, name + '.glb')); bpy.context.view_layer.update(); out = []
        new = [o for o in bpy.data.objects if o not in old]
        for ob in sorted((o for o in new if o.type == 'MESH'), key=lambda o: o.name):
            bm = bmesh.new(); bm.from_mesh(ob.data); bm.transform(ob.matrix_world); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_limit(bm, angle_limit=rad(1), verts=bm.verts[:], edges=bm.edges[:]); bm.verts.index_update()
            out.append((ob.name.split('.')[0], [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces])); bm.free()
        for o in new:
            bpy.data.objects.remove(o)
        _PARTS[name] = out
    look = lambda tab, nm: next((tab[k] for k in sorted(tab, key=len, reverse=True) if nm.startswith(k)), tab.get('')) if isinstance(tab, dict) else tab
    s = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    for nm, vs, fs in _PARTS[name]:
        if only and not nm.startswith(only):
            continue
        bm = bmesh.new(); bv = [bm.verts.new(v) for v in vs]
        for f in fs:
            bm.faces.new([bv[i] for i in f])
        fk = []
        for f in bm.faces:
            L = max(e.calc_length() for e in f.edges); fk.append(1.3 if f.calc_area() / max(L, 1e-6) < worn else 1.0)
        pc = m._add(bm, look(cols, nm), look(bone, nm), look(mats, nm), None, 40, Matrix.Translation(F.o) @ (F.R @ Matrix.Diagonal(V(s))).to_4x4())
        pc['fk'] = fk


_ST = {'C': 'tbl', 'L': 'lb', 'O': 'tblr', 'S': 'tmbuw', 'E': 'tmbl', 'D': 'TBlR', 'A': 'tmlr', 'N': 'tlr', 'P': 'tmlU', 'I': 'i', 'T': 'ti', 'U': 'blr', 'X': 'xy', '%': 'yab', '-': 'm', '5': 'tmbuw', '0': 'tblr', '7': 'tr', '9': 'tmbur', 'F': 'tml'}


def words(m, F, s, h, col, bone, mat, w=0.2, gap=0.3):
    """Block letters h high, centred in F, facing its -y: two triangles a stroke."""
    cw = h * 0.62; x0 = -(len(s) * cw + (len(s) - 1) * cw * gap) / 2; t = h * w
    for ch in s:
        X = lambda a: x0 + a; H = h / 2
        R_ = {'t': (0, H - t, cw, H), 'b': (0, -H, cw, -H + t), 'm': (0, -t / 2, cw, t / 2), 'l': (0, -H, t, H), 'r': (cw - t, -H, cw, H), 'u': (0, 0, t, H), 'w': (cw - t, -H, cw, 0), 'U': (cw - t, 0, cw, H),
              'T': (0, H - t, cw * 0.75, H), 'B': (0, -H, cw * 0.75, -H + t), 'R': (cw - t, -H + t * 0.7, cw, H - t * 0.7), 'i': (cw / 2 - t / 2, -H, cw / 2 + t / 2, H), 'a': (0, H - 1.6 * t, 1.4 * t, H), 'b_': (0, 0, 0, 0)}
        for k in _ST.get(ch, ''):
            if k in 'xy' or (ch == '%' and k == 'b'):
                q = [(0, -H), (t, -H), (cw, H), (cw - t, H)] if k == 'y' else [(0, H), (t, H), (cw, -H), (cw - t, -H)] if k == 'x' else [(cw - 1.4 * t, -H), (cw, -H), (cw, -H + 1.6 * t), (cw - 1.4 * t, -H + 1.6 * t)]
            else:
                a, b_, c, d = R_[k]; q = [(a, b_), (c, b_), (c, d), (a, d)]
            quad(m, [F.p(X(x), 0, z) for x, z in q], F.d(0, -1, 0), col, bone, mat)
        x0 += cw * (1 + gap)


def quad(m, pts, d, col, bone, mat):
    pts = [V(p) for p in pts]
    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(V(d)) < 0:
        pts.reverse()
    m.pieces.append(dict(v=pts, f=[list(range(len(pts)))], col=col, bone=bone, mat=mat, fuse=None, thr=30, tint=m.tint, aok=0.4))


def shell(m, fn, nu, nv, out, col, bone, mat='srfw_iron', vc=None, thr=60):
    """One side of a sheet (its back is never seen): fn(u, v) -> point, out the way it faces."""
    bm = bmesh.new(); G = [[bm.verts.new(V(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            q = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]; bm.faces.new(q)
    m.late = getattr(m, 'late', []); pc = m._add_open(bm, col, mat, out, thr); pc['bone'] = bone
    if vc:
        pc['vc'] = [vc(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    return pc


def wire(m, pts, r, col, bone, n=4, mat='srfw_iron'):
    """Welded wire through points: n-sided rods, no caps."""
    pts = [V(p) for p in pts]
    for a, b_ in zip(pts, pts[1:]):
        m.cone(a, b_, r, r, col, bone, n=n, mat=mat, cap=False, thr=130)


def dot(m, p, n, r, col, bone, mat='srfw_paper', k=7, up=(0, 0, 1), th=0.008):
    F = frame_zy(n, up); m.fin([V(p) + F @ V((r * math.cos(math.tau * i / k), r * math.sin(math.tau * i / k), th * 0.5)) for i in range(k)], th, col, bone, mat=mat)


def sale(m, p, n, r, bone, up=(0, 0, 1), k=9, col=SALE, ink=PAPERW, mat='srfw_paper'):
    burst(m, V(p), n, r, col, ink, bone, k=k, th=0.012, up=up, mat=mat)


def bands(m, a, b_, r0, r1, n, cols, bone, k=12, mat='srfw_paint_worn', lip=1.0):
    """A post in hazard bands from a to b."""
    a, b_ = V(a), V(b_)
    for i in range(n):
        q0, q1 = i / n, (i + 1) / n; ra, rb = r0 + (r1 - r0) * q0, r0 + (r1 - r0) * q1; e = 0.008
        m.lathe([(0, 0), (ra - e, 0), (ra, e), (rb, (b_ - a).length / n - e), (rb - e, (b_ - a).length / n), (0, (b_ - a).length / n)], cols[i % len(cols)], bone, base=a.lerp(b_, q0), axis=b_ - a, n=k, mat=mat, thr=40)


# ------------------------------------------------------------------ mon_shutter_guard

@model('mon_shutter_guard', tris=9000, size=2.3)
def mon_shutter_guard(m):
    b(m)
    RED_ = C('#c3282b'); REDD = C('#7d1a22'); STEEL_ = C('#b9c3cf'); STEELD = C('#77818f'); YEL = C('#f7b91c'); BLK = C('#26242c'); NAVY = C('#27335c'); BR = C('#e6ae38'); VOID = C('#100c14')
    m.alias = {'srfw_cloth': 'srfw_leather', 'srfw_paper': 'srfw_paint_worn', 'gloss': 'srfw_leather'}
    m.dirt = (C('#4a4038'), 0.4, 0.4); PW = 'srfw_paint_worn'
    r = skeleton(m, H=2.12, hip=0.36, hunch=3, y0=0.03, sh_w=0.70, sh_drop=-0.13, hip_w=0.2, stance=1.3, knee=0.07, neck=0.05, head_r=0.2, head_fwd=0.0, ua=0.46, fa=0.4, hand=0.14, chest_at=0.08,
                 armR=dict(spread=16, swing=4, elbow=26, twist=8), armL=dict(spread=17, swing=6, elbow=34, twist=14), ankle=0.11, ball=0.16, heel=0.1, turn=12)
    D = Fr((0, 0.05, 1.90))
    m.bone('cap', (0.06, 0.02, 2.04), 'chest'); m.bone('shut', (0, -0.2, 1.1), 'chest'); m.bone('eyes', (0, -0.1, 1.6), 'chest'); m.bone('sign', (0, -0.31, 1.33), 'chest'); m.bone('cam', (-0.42, 0.03, 2.1), 'chest'); m.bone('lock', r.hc[-1], 'foreR')
    # ---- the roller box: his shoulders
    sc(m, 'drum', D, 'chest', {'': RED_, 'cap': YEL, 'hub': STEELD, 'lip': STEEL_}, {'': PW, 'hub': 'srfw_iron', 'lip': 'srfw_iron'})
    for sx in (1, -1):                                                     # chevrons on the end caps
        for i in range(3):
            y = -0.2 + 0.15 * i
            quad(m, [(sx * 0.6262, y + 0.05, 1.74), (sx * 0.6262, y + 0.12, 1.74), (sx * 0.6262, y + 0.24, 1.97), (sx * 0.6262, y + 0.17, 1.97)], (sx, 0, 0), BLK, 'chest', PW)
        for i in range(4):
            x = sx * (0.12 + 0.13 * i); quad(m, [(x, -0.1815, 1.83), (x + sx * 0.02, -0.1815, 1.83), (x + sx * 0.02, -0.1815, 1.94), (x, -0.1815, 1.94)], (0, -1, 0), REDD, 'chest', PW)
    # ---- the cabinet behind the curtain
    m.bx((0, 0.17, 1.21), (0.98, 0.1, 1.0), REDD, 'chest', mat=PW, bevel=0.03); m.bx((0, 0.0, 1.2), (0.84, 0.3, 0.98), VOID, 'chest', mat='srfw_leather', bevel=0.0)
    for i in range(4):
        m.bx((0, 0.235, 0.86 + 0.2 * i), (0.74, 0.03, 0.09), RED_, 'chest', mat=PW, bevel=0.012)
    for sx in (1, -1):
        m.bx((sx * 0.475, 0.0, 1.2), (0.105, 0.46, 1.04), RED_, 'chest', mat=PW, bevel=0.022, seg=3); m.bx((sx * 0.462, -0.245, 1.2), (0.085, 0.05, 1.06), STEELD, 'chest', mat='srfw_iron', bevel=0.014)
        for z in (0.78, 1.06, 1.34, 1.62):
            rivet(m, (sx * 0.53, -0.12, z), (sx, 0, 0), 0.022, STEEL_, 'chest')
    # ---- the eyes in the gap
    for sx in (1, -1):
        c = V((sx * 0.165, -0.165, 1.60))
        m.lathe([(0.12, -0.04), (0.128, 0.01), (0.115, 0.055), (0.08, 0.095), (0.04, 0.115), (0, 0.12)], C('#ff5a2e'), 'eyes', base=c, axis=(0, -1, 0.3), n=14, mat='glow', thr=180)
        m.lathe([(0.05, 0.09), (0.04, 0.122), (0, 0.13)], VOID, 'eyes', base=c + V((-sx * 0.014, 0, 0)), axis=(-sx * 0.1, -1, 0.26), n=8, mat='srfw_leather', thr=180)
        m.lathe([(0, 0.146), (0.08, 0.125), (0.13, 0.07), (0.148, 0.0), (0.14, -0.012), (0, -0.012)], REDD, 'chest', base=c + V((0, 0.0, 0.012)), axis=(-sx * 0.42, 0.42, 1), n=12, mat=PW, thr=50)      # eyelids, permanently unimpressed
    # ---- the curtain
    n = 8; z0, z1 = 0.735, 1.49
    for i in range(n):
        z = z0 + (z1 - z0) * (i + 0.5) / n; h = (z1 - z0) / n
        shell(m, lambda u, v, z=z, i=i: ((u - 0.5) * 0.85, -0.275 + 0.03 * v * (i == n - 1) + 0.12 * (2 * u - 1) ** 2 - 0.03 * math.sin(math.pi * v), z + (v - 0.5) * h * 0.99), 6, 3, (0, -1, 0), STEEL_, 'shut', mat='srfw_iron', thr=50,
                vc=lambda u, v, i=i: tuple(x * (0.62 + 0.52 * v) for x in mix(STEEL_, C('#8d7f74'), 0.35 * (1 - i / n) ** 2)))
    m.bx((0, -0.25, 0.715), (0.86, 0.09, 0.08), YEL, 'shut', mat=PW, bevel=0.02)
    for i in range(5):
        x = -0.36 + 0.17 * i; quad(m, [(x, -0.2965, 0.69), (x + 0.075, -0.2965, 0.69), (x + 0.115, -0.2965, 0.74), (x + 0.04, -0.2965, 0.74)], (0, -1, 0), BLK, 'shut', PW)
    # ---- CLOSED, on two strings
    S_ = Fr((0, -0.335, 1.165), (-4, 5, 0))
    for sx in (1, -1):
        m.cone((sx * 0.03, -0.31, 1.40), S_.p(sx * 0.2, 0, 0.115), 0.007, 0.007, BLK, 'sign', n=4, mat='srfw_leather')
    m.bx(S_.o, (0.56, 0.026, 0.25), RED_, 'sign', rot=S_.r(), mat=PW, bevel=0.012); m.bx(S_.p(0, -0.01), (0.51, 0.02, 0.2), PAPERW, 'sign', rot=S_.r(), mat=PW, bevel=0.006)
    words(m, Fr(S_.p(0, -0.0225, 0), (-4, 5, 0)), 'CLOSED', 0.108, SALED, 'sign', PW, w=0.24)
    # ---- a hat that was issued for a smaller man
    K = Fr((0.03, 0.02, 2.085), (10, 9, -8))
    m.lathe([(0.0, 0.0), (0.152, 0.0), (0.158, 0.05), (0.17, 0.075), (0.225, 0.13), (0.215, 0.158), (0.12, 0.178), (0, 0.182)], NAVY, 'cap', base=K.o, axis=K.d(0, 0, 1), n=16, mat='srfw_leather', thr=45, scale=(1, 1.08, 1))
    m.lathe([(0.153, 0.0), (0.166, 0.004), (0.166, 0.042), (0.153, 0.046)], BR, 'cap', base=K.p(0, 0, 0.012), axis=K.d(0, 0, 1), n=16, mat='srfw_brass', scale=(1, 1.08, 1))
    m.sheet(lambda u, v: K.p((0.15 + 0.045 * v) * math.sin((u - 0.5) * 2.4), -(0.155 + 0.1 * v) * math.cos((u - 0.5) * 2.4), 0.014 - 0.04 * v), 8, 1, 0.018, BLK, 'cap', mat='srfw_leather')
    m.fin([K.p(x, -0.236 + 0.12 * (0.13 - z), z) for x, z in ((0, 0.055), (0.045, 0.075), (0.05, 0.125), (0.022, 0.13), (0, 0.15), (-0.022, 0.13), (-0.05, 0.125), (-0.045, 0.075))], 0.02, BR, 'cap', mat='srfw_brass')
    # ---- beacon, and a camera on a stalk that trusts nobody
    B = V((0.42, 0.05, 2.085))
    m.lathe([(0, 0), (0.095, 0), (0.09, 0.03), (0.07, 0.04), (0, 0.04)], BLK, 'chest', base=B, n=12, mat='srfw_leather'); m.lathe([(0.066, 0.035), (0.07, 0.11), (0.052, 0.155), (0, 0.17)], C('#ffa012'), 'chest', base=B, n=10, mat='glow', thr=180)
    m.lathe([(0.0, 0), (0.05, 0), (0.04, 0.02), (0.018, 0.03), (0.018, 0.17), (0, 0.17)], STEELD, 'chest', base=(-0.42, 0.03, 2.08), n=8, mat='srfw_iron')
    c = Fr((-0.42, 0.02, 2.29), (14, 0, -18)); m.bx(c.o, (0.11, 0.25, 0.1), PAPERW, 'cam', rot=c.r(), mat=PW, bevel=0.018); m.bx(c.p(0, -0.03, 0.062), (0.14, 0.3, 0.018), RED_, 'cam', rot=c.r(), mat=PW, bevel=0.006)
    m.lathe([(0.0, 0), (0.044, 0), (0.05, 0.05), (0.038, 0.05), (0.034, 0.03), (0, 0.03)], BLK, 'cam', base=c.p(0, -0.12, 0), axis=c.d(0, -1, 0), n=10, mat='srfw_leather'); m.lathe([(0.03, 0.025), (0.02, 0.045), (0, 0.05)], C('#ff5a2e'), 'cam', base=c.p(0, -0.12, 0), axis=c.d(0, -1, 0), n=8, mat='glow', thr=180)
    # ---- arms: crash bollards
    for sx in (1, -1):
        nm = r.side(sx); a, e, w, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]
        m.lathe([(0, -0.17), (0.1, -0.15), (0.165, -0.07), (0.18, 0.02), (0.165, 0.09), (0.13, 0.11), (0, 0.11)], RED_, 'arm' + nm, base=a + V((sx * 0.055, 0, 0.0)), axis=d1, n=14, mat=PW, thr=55)
        m.lathe([(0.17, 0), (0.19, 0.004), (0.19, 0.035), (0.17, 0.04)], STEELD, 'arm' + nm, base=a + V((sx * 0.055, 0, 0)) + d1 * 0.06, axis=d1, n=14, mat='srfw_iron')
        a2 = a + V((sx * 0.055, 0, 0)) + d1 * 0.08
        m.lathe([(0.08, 0), (0.072, 0.1), (0.08, (e - a2).length)], STEELD, 'arm' + nm, base=a2, axis=e - a2, n=10, mat='srfw_iron'); m.cone(a2 + V((0, 0.07, 0)), e + V((0, 0.07, 0.02)), 0.026, 0.026, STEEL_, 'arm' + nm, n=6, mat='srfw_iron')
        m.ball(e, 0.105, BLK, 'fore' + nm, mat='srfw_leather', sub=2)
        bands(m, e + d2 * 0.05, w - d2 * 0.02, 0.118, 0.155, 5, (YEL, BLK), 'fore' + nm, k=12)
        m.lathe([(0.0, 0), (0.17, 0), (0.175, 0.02), (0.17, 0.05), (0.13, 0.06), (0, 0.06)], STEEL_, 'fore' + nm, base=w - d2 * 0.03, axis=d2, n=12, mat='srfw_iron')
    fist(m, r.hc[-1] + r.d2[-1] * 0.03, (1, 0.25, 0), r.d2[-1], 0.13, BLK, 'foreR', group='glove', mat='srfw_leather'); fist(m, r.hc[1] + r.d2[1] * 0.03, (1, -0.35, 0), r.d2[1], 0.13, BLK, 'foreL', group='glove', mat='srfw_leather', thumb=-1); m.group('glove', voxel=0.018, tris=620)
    for sx in (1, -1):                                                     # brass knuckles
        for i in range(4):
            F = frame_zy(V((1, 0.25 if sx < 0 else -0.35, 0)), r.d2[sx]); p = r.hc[sx] + r.d2[sx] * (0.03 + 0.125) + V((1, 0.25 if sx < 0 else -0.35, 0)).normalized() * (i - 1.5) * 0.056
            m.bx(p, (0.045, 0.06, 0.035), BR, 'fore' + r.side(sx), rot=frame_zy(r.d2[sx], (0, 1, 0)), mat='srfw_brass', bevel=0.01)
    LK = Fr(r.hc[-1] + r.d2[-1] * 0.06 + V((-0.01, 0, 0.05)), (0, 0, 72)); m.bones['lock'] = (LK.o.copy(), 'foreR')
    sc(m, 'padlock', LK, 'lock', {'': BR, 'band': C('#b87d22'), 'shackle': STEEL_, 'plate': C('#b87d22'), 'hole': VOID}, {'': 'srfw_brass', 'shackle': 'srfw_iron', 'hole': 'srfw_leather'}, scale=1.32)
    # ---- the man underneath, what there is of him
    g = m.group('trousers', voxel=0.02, tris=560); m.ell(r.Pc + V((0, 0, -0.03)), (0.36, 0.2, 0.15), BLK, 'body', fuse=g, mat='srfw_leather')
    for sx in (1, -1):
        nm = r.side(sx); trouser(m, g, r, sx, BLK, rr=(0.165, 0.14, 0.12), end=0.7, wr=0.01); boot(m, r, sx, C('#34323c'), C('#16151a'), L=0.33, W=0.14, shaft=0.16, sr=0.115, toe=1.15)
        d = (r.an[sx] - r.kn[sx]).normalized()
        for i in range(4):
            z = -0.08 + 0.075 * i; m.sheet(lambda u, v, z=z: r.kn[sx] + d * (z + 0.074 * v) + V((0.155 * math.sin((u - 0.5) * 2.4), -0.155 * math.cos((u - 0.5) * 2.4) - 0.015 - 0.012 * math.sin(math.pi * v), 0)), 5, 1, 0.022, STEEL_ if i % 2 else STEELD, 'shin' + nm, mat='srfw_iron', back=0.5)
    m.group('boots', voxel=0.02, tris=460)
    m.torus((0.33, -0.27, 0.70), 0.05, 0.009, BR, 'body', rot=(80, 0, 20), mat='srfw_brass', n=10, m=4)                      # keys to every door but one
    for i, a in enumerate((-24, 0, 22)):
        m.bx(V((0.33, -0.285, 0.655)) + V((math.sin(rad(a)) * 0.07, 0, -math.cos(rad(a)) * 0.06 + 0.02)), (0.026, 0.01, 0.11), BR if i != 1 else STEEL_, 'body', rot=(0, -a, 0), mat='srfw_brass', bevel=0.003)

    shut = lambda k: {'shut': T(0, 0.012 * k, 0.2 * k)}
    def idle(t):
        p = {'body': T(0, 0, -0.006 + 0.008 * sn(t * 2), 0, 0, 0), 'chest': R(0.8 * sn(t * 2, 0.1), 0.8 * sn(t), 0), 'eyes': T(0.045 * (seg(t, 0.1, 0.14) - 2 * seg(t, 0.34, 0.39) + seg(t, 0.62, 0.66)), 0, 0),
             'cam': R(6 * sn(t), 0, 42 * (seg(t, 0.05, 0.3) - 2 * seg(t, 0.4, 0.72) + seg(t, 0.82, 0.97))), 'cap': R(0, 1.5 * sn(t, 0.2), 0), 'sign': R(2.5 * sn(t * 2, 0.2), 3 * sn(t, 0.1), 0),
             'armR': R(2 * sn(t * 2, 0.3), 0, 0), 'armL': R(-2 * sn(t * 2, 0.2), 0, 0), 'lock': R(5 * sn(t * 2, 0.5), 4 * sn(t, 0.3), 0)}
        return legs(m, merge(p, shut(bump(t, 0.44, 0.47, 0.52) + 0.9 * bump(t, 0.53, 0.56, 0.61))))                      # blinks by closing
    m.clip('idle', 3.4, idle, True)
    gait(m, dur=0.86, step=0.72, lift=0.13, stance=0.6, bob=0.04, crouch=0.03, sway=0.05, lean=4, roll=5, yaw=8, arm=20, fore=8, bend=4, head=0, heel=14, toe=26, extra=lambda t: {
        'sign': R(12 * sn(t * 2, 0.2), 9 * sn(t, 0.1), 0), 'lock': R(20 * sn(t, 0.3), 12 * sn(t * 2), 0), 'cap': R(3 * sn(t * 2, 0.1), 4 * sn(t, 0.2), 0), 'cam': R(4 * sn(t * 2), 0, 14 * sn(t)), 'shut': T(0, 0, 0.02 * abs(sn(t, 0.1)))})
    # shutters down, padlock up, and the end of trading
    WIND = {'body': T(0, 0.12, -0.05, -5, 0, -14), 'chest': R(-7, 0, -16), 'armR': R(-150, 8, 0), 'foreR': R(-46, 0, 0), 'lock': R(60, 0, 0), 'armL': R(-30, -8, 0), 'foreL': R(-50, 0, 0), 'sign': R(-24, 0, 0), 'cam': R(-20, 0, 0), 'cap': R(-10, 0, 0), '@L': T(0, -0.12, 0), 'eyes': T(0, 0, 0.012), **shut(-0.25)}
    HIT = {'body': T(0, -0.26, -0.13, 17, 0, 12), 'chest': R(15, 0, 14), 'armR': R(-34, -6, 0), 'foreR': R(12, 0, 0), 'lock': R(-34, 0, 0), 'armL': R(26, -10, 0), 'foreL': R(-30, 0, 0), 'sign': R(36, 0, 0), 'cam': R(24, 0, 0), 'cap': T(0, 0, 0.05, 14, 0, 0), '@L': T(0, -0.34, 0), '@R': T(0, 0.04, 0, 26), **shut(0.3)}
    m.clip('attack', 0.74, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.36, WIND), (0.52, HIT, 'I'), (0.62, {**HIT, 'lock': R(20, 0, 0), 'sign': R(-14, 0, 0), 'cap': T(0, 0, 0, 8, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.4, lambda t: legs(m, seq(t, [(0, {}), (0.12, {'body': T(0, 0.06, -0.03, -5, 0, 5), 'chest': R(-5, 0, 6), 'cam': R(0, 0, 40), 'cap': T(0, 0, 0.05, -10, 12, 0), 'armL': R(-24, -8, 0), 'armR': R(-14, 8, 0), 'sign': R(-30, 0, 0), '@R': T(0, 0.08, 0), **shut(1)}, 'o'), (0.55, {'body': T(0, 0.03, -0.02, -2, 0, 2), 'cam': R(0, 0, -30), 'sign': R(14, 0, 0), **shut(1)}), (1, {})])), False)
    tip = (0, 0.13, 0)
    def dead(t):                                                           # shutter up, nobody home, over he goes like a door
        a = 5 * bump(t, 0.02, 0.1, 0.2); fall = -88 * seg(t, 0.3, 0.6) ** 2.2 + 4 * bump(t, 0.6, 0.67, 0.75)
        k = seg(t, 0.12, 0.22); j = seg(t, 0.3, 0.6)
        p = {'body': pivot(m, (a + fall, 0, 0), tip=tip, to=(0, 0, 0.14 * seg(t, 0.42, 0.6))), 'eyes': P((0, 0.02 * k, 0), (0, 0, 0), max(0.02, 1 - k)), 'shut': T(0, 0, 0.165 * bump(t, 0.02, 0.08, 0.14) + 0.165 * seg(t, 0.62, 0.7) - 0.03 * bump(t, 0.7, 0.75, 0.8)),
             'armL': R(14 * j, -32 * j, 0), 'armR': R(14 * j, 38 * j, 0), 'foreL': R(20 * j, 0, 0), 'foreR': R(20 * j, 0, 0), 'lock': R(50 * j, 0, 0), 'cam': R(50 * seg(t, 0.62, 0.75), 0, 50 * j), 'cap': T(-0.12 * j, 0.0, 0.34 * seg(t, 0.36, 0.72), -50 * j, 0, 30 * j), 'sign': R(-20 * bump(t, 0.3, 0.45, 0.66) - 4 * j, 0, 14 * j)}
        return p
    m.clip('death', 1.25, dead, False)


# ------------------------------------------------------------------ mon_feral_cart

@model('mon_feral_cart', tris=9000, size=1.4)
def mon_feral_cart(m):
    b(m)
    CHR = C('#a9bccb'); CHD = C('#66747f'); RUST = C('#a4562a'); RED_ = C('#d42a22'); TNG = C('#c8304a'); GUL = C('#7a1626'); FANG = C('#f3ead0'); BLK = C('#26242c'); BR = C('#e6ae38')
    m.alias = {'srfw_paper': 'srfw_paint_worn', 'srfw_leather': 'srfw_paint_worn', 'gloss': 'srfw_paint_worn', 'srfw_brass': 'srfw_iron'}; PW = 'srfw_paint_worn'; IR = 'srfw_iron'
    m.dirt = (C('#6b4a30'), 0.45, 0.45); m.aok = 0.8
    m.bone('body', (0, 0.05, 0.62)); H0 = V((0, 0.52, 0.86)); m.bone('lid', H0, 'body')
    yb, yf = 0.56, -0.84
    hw = lambda y: 0.29 + (y - yf) / (yb - yf) * 0.09
    A = Matrix.Rotation(rad(-15), 3, 'X'); U = lambda p: H0 + A @ (V(p) - H0)             # the lid stands open
    lo, sp, up = lambda y: 0.60 - 0.05 * (y - yf) / (yb - yf), lambda y: 0.80, lambda y: 1.08 + 0.07 * (y - yf) / (yb - yf)
    rnd = random.Random(5)
    rc = lambda k=0.3: mix(CHR, RUST, max(0, rnd.uniform(-0.5, 1)) * k * 2)
    # ---- lower jaw: the bottom of the basket
    rail = lambda z, r_, col, f, bone, back=True: wire(m, [f((sx_ * hw(y), y, z(y))) for sx_, y in (((1, yb),) if back else ()) + ((1, yb), (1, yf), (-1, yf), (-1, yb)) + (((1, yb),) if back else ())], r_, col, bone, n=6, mat=IR)
    I_ = lambda p: V(p)
    rail(sp, 0.024, CHR, I_, 'body'); rail(lambda y: (lo(y) + 0.8) / 2, 0.012, CHD, I_, 'body'); rail(lo, 0.018, CHD, I_, 'body')
    ys = [yb + (yf - yb) * i / 11 for i in range(12)]
    for y in ys[1:-1]:
        for sx in (1, -1):
            wire(m, [(sx * hw(y), y, sp(y)), (sx * hw(y), y, lo(y))], 0.012, rc(), 'body', mat=IR)
        wire(m, [(hw(y), y, lo(y)), (-hw(y), y, lo(y))], 0.011, rc(), 'body', n=3, mat=IR)
    for i in range(6):
        x = -0.25 + 0.1 * i; wire(m, [(x, yf, sp(yf)), (x, yf, lo(yf)), (x * 1.2, yb, lo(yb)), (x * 1.2, yb, sp(yb))], 0.012, rc(), 'body', mat=IR)
    # ---- upper jaw: sides, and a grid across the top
    rail(sp, 0.024, CHR, U, 'lid'); rail(lambda y: (up(y) + 0.8) / 2, 0.012, CHD, U, 'lid'); rail(up, 0.022, CHR, U, 'lid')
    for y in ys[1:-1]:
        for sx in (1, -1):
            wire(m, [U((sx * hw(y), y, sp(y))), U((sx * hw(y), y, up(y)))], 0.012, rc(), 'lid', mat=IR)
    for y in ys[1:-1:1]:
        wire(m, [U((hw(y), y, up(y))), U((-hw(y), y, up(y)))], 0.012, rc(), 'lid', mat=IR)
    for i in range(5):
        x = -0.2 + 0.1 * i; wire(m, [U((x, yf, sp(yf))), U((x, yf, up(yf))), U((x * 1.25, yb, up(yb)))], 0.013, rc(), 'lid', mat=IR)
    # ---- teeth: the wires have been sharpened
    def fang(p, d, L, bone, r_=0.028):
        p = V(p); d = V(d).normalized(); m.lathe([(r_ * 1.15, -0.02), (r_, 0.02), (r_ * 0.62, L * 0.55), (0, L)], FANG, bone, base=p, axis=d, n=5, mat='srfw_bone', thr=60)
    for i, (x, Lu, Ll) in enumerate(zip((-0.25, -0.15, -0.05, 0.05, 0.15, 0.25), (0.25, 0.13, 0.17, 0.15, 0.13, 0.24), (0.1, 0.15, 0.09, 0.1, 0.16, 0.09))):
        fang(U((x, yf, 0.79)), A @ V((0, -0.12, -1)), Lu, 'lid', 0.034 if Lu > 0.18 else 0.028); fang((x + 0.045 if x < 0.2 else x, yf, 0.81), (0, -0.2, 1), Ll, 'body')
    for i in range(6):
        y = yf + 0.12 + 0.115 * i; k = 1 - i / 8
        for sx in (1, -1):
            fang(U((sx * hw(y), y, 0.79)), A @ V((sx * 0.1, 0, -1)), (0.12 if i % 2 else 0.085) * k + 0.02, 'lid', 0.024); fang((sx * hw(y), y + 0.055, 0.81), (sx * 0.1, 0, 1), (0.08 if i % 2 else 0.115) * k + 0.02, 'body', 0.024)
    # ---- the gullet, and a tongue as long as a queue
    g = m.group('maw', voxel=0.018, tris=720)
    m.ell((0, 0.26, 0.82), (0.27, 0.24, 0.19), GUL, 'body', fuse=g, mat='srfw_skin'); m.ell((0, 0.0, 0.67), (0.23, 0.42, 0.075), GUL, 'body', fuse=g, mat='srfw_skin')
    m.sculpt(g, s_lumps(9, 0.02)); m.sculpt(g, s_bulge((0, 0.03, 0.88), (0.13, 0.16, 0.1), -0.14))
    m.ball((0, 0.13, 0.86), (0.1, 0.05, 0.08), C('#ff7a1c'), 'body', mat='glow', sub=2)
    tp = [V(p) for p in ((0, 0.05, 0.77), (0, -0.32, 0.80), (0.01, -0.68, 0.875), (0.03, -0.93, 0.83), (0.05, -1.06, 0.66), (0.06, -1.08, 0.49))]
    m.bone('t1', tp[1], 'body'); m.bone('t2', tp[2], 't1'); m.bone('t3', tp[3], 't2'); m.bone('t4', tp[4], 't3')
    m.sheet(lambda u, v: _curve(tp, v) + V(((u - 0.5) * (0.27 - 0.1 * v ** 3) * min(1, (1.04 - v) * 6) ** 0.5, 0, 0)) + _nrm(tp, v) * (0.035 * (1 - (2 * u - 1) ** 2) - 0.045 * math.exp(-((u - 0.5) * 9) ** 2)), 6, 14, 0.045, TNG, None, mat='srfw_skin', thr=180, back=0.6,
            vc=lambda u, v: mix(mix(GUL, TNG, min(1, v * 2.2)), C('#f07a86'), 0.5 * v ** 2 * (1 - abs(2 * u - 1))), wfn=lambda u, v: _tw(('body', 't1', 't2', 't3', 't4'), v * 5 - 0.5))
    sale(m, _curve(tp, 0.80) + V((0.03, -0.03, 0.045)), (0.1, -0.75, 0.6), 0.085, 't3', col=STICK, ink=SALED, mat=PW)
    # ---- coin-lock eyes under a pair of red brows
    for sx in (1, -1):
        c = U((sx * 0.18, yf + 0.13, 1.175)); d = V((sx * 0.14, -1, 0.42)).normalized()
        m.lathe([(0, -0.13), (0.07, -0.12), (0.12, -0.05), (0.128, 0.02), (0.112, 0.03)], CHR, 'lid', base=c, axis=d, n=12, mat=IR, thr=60)
        m.lathe([(0.108, 0.0), (0.1, 0.045), (0.06, 0.085), (0, 0.098)], C('#ffb01e'), 'lid', base=c, axis=d, n=12, mat='glow', thr=180)
        m.bone('pup' + r_side(sx), c, 'lid'); m.lathe([(0.044, 0.07), (0.034, 0.1), (0, 0.108)], C('#0d0a10'), 'pup' + r_side(sx), base=c + V((-sx * 0.018, 0, -0.012)), axis=d + V((-sx * 0.12, 0, -0.06)), n=8, mat=PW, thr=180)
        m.bone('brow' + r_side(sx), c, 'lid'); m.lathe([(0, 0.135), (0.075, 0.115), (0.122, 0.065), (0.138, 0.0), (0.132, -0.012), (0, -0.012)], RED_, 'brow' + r_side(sx), base=c, axis=(-sx * 0.62, 1.15, 1), n=12, mat=PW, thr=50)
    # ---- handlebar, seat, coin box and the chain it broke
    for sx in (1, -1):
        wire(m, [(sx * 0.36, yb, 0.82), (sx * 0.37, yb + 0.05, 1.12), (sx * 0.37, yb + 0.23, 1.27)], 0.022, CHR, 'body', n=6, mat=IR); m.lathe([(0, 0), (0.05, 0.005), (0.056, 0.03), (0.05, 0.07), (0, 0.08)], BLK, 'body', base=(sx * 0.38, yb + 0.23, 1.28), axis=(sx, 0, 0), n=10, mat=PW)
    m.cyl((-0.39, yb + 0.23, 1.28), (0.39, yb + 0.23, 1.28), 0.042, RED_, 'body', n=10, mat=PW); m.cyl((-0.15, yb + 0.23, 1.28), (0.15, yb + 0.23, 1.28), 0.049, PAPERW, 'body', n=10, mat=PW)
    m.bx((0.24, yb + 0.21, 1.2), (0.13, 0.13, 0.13), STICK, 'body', rot=(-14, 0, 4), mat=PW, bevel=0.02); m.bx((0.24, yb + 0.142, 1.21), (0.055, 0.012, 0.012), BLK, 'body', rot=(-14, 0, 4), mat=PW, bevel=0)
    ch = [V((0.24, yb + 0.28, 1.17)), V((0.23, yb + 0.42, 1.06)), V((0.21, yb + 0.58, 0.95)), V((0.2, yb + 0.72, 0.80)), V((0.2, yb + 0.8, 0.62))]
    for i in range(4):
        m.bone('c%d' % (i + 1), ch[i], 'c%d' % i if i else 'body'); chain(m, [ch[i], ch[i + 1]], 0.032, CHD, 'c%d' % (i + 1), mat=IR, w=0.32, step=0.062)
    m.bx(ch[4] + V((0, 0.0, -0.06)), (0.085, 0.03, 0.15), RED_, 'c4', mat=PW, bevel=0.014); m.lathe([(0, 0), (0.026, 0), (0.026, 0.07), (0, 0.07)], BR, 'c4', base=ch[4] + V((0, 0, -0.13)), axis=(0, 0, -1), n=8, mat=IR)
    # ---- a flag so the staff can see it coming. It did not help
    m.bone('flag', (-0.33, yb + 0.02, 1.14), 'body'); m.bone('flag2', (-0.33, yb + 0.02, 1.62), 'flag'); wire(m, [(-0.33, yb + 0.02, 0.8), (-0.33, yb + 0.02, 1.98)], 0.013, CHR, 'flag', n=5, mat=IR); m.ball((-0.33, yb + 0.02, 1.99), 0.03, BR, 'flag', mat=IR, sub=1)
    m.sheet(lambda u, v: (-0.33 + 0.004 * math.sin(u * 5), yb + 0.03 + u * 0.44, 1.95 - (0.06 * u) - 0.27 * v * (1 - 0.55 * u) - 0.1 * u * (1 - v)), 5, 2, 0.012, STICK, 'flag2', mat=PW, back=1.0, vc=lambda u, v: mix(STICK, C('#f08a1a'), 0.5 * u))
    for sd in (1, -1):
        words(m, Fr((-0.33 + sd * 0.014, yb + 0.2, 1.80), (0, 5 * sd, 90 * sd)), 'SALE', 0.1, SALED, 'flag2', PW, w=0.24, gap=0.22)
    # ---- legs: bent tube, a castor for each foot, and one of them is that castor
    for nm, sx, h, k, a in (('FL', 1, (0.25, -0.5, 0.60), (0.34, -0.70, 0.40), (0.33, -0.60, 0.13)), ('FR', -1, (0.25, -0.5, 0.60), (0.34, -0.70, 0.40), (0.33, -0.60, 0.13)),
                            ('BL', 1, (0.31, 0.34, 0.60), (0.42, 0.18, 0.39), (0.40, 0.44, 0.13)), ('BR', -1, (0.31, 0.34, 0.60), (0.42, 0.18, 0.39), (0.40, 0.44, 0.13))):
        q = lambda p: V((sx * p[0], p[1], p[2])); h, k, a = q(h), q(k), q(a)
        m.bone('leg' + nm, h, 'body'); m.bone('shin' + nm, k, 'leg' + nm); m.bone('w' + nm, a, 'shin' + nm)
        top = a + V((0, 0, 0.22))
        m.tube([h + V((0, 0, 0.02)), h.lerp(k, 0.5) + V((sx * 0.03, 0, 0.02)), k], [0.044, 0.05, 0.038], RED_ if 'F' in nm else CHR, 'leg' + nm, fuse=None, mat=IR if 'B' in nm else PW, n=7, sub=2)
        m.ball(k, 0.052, CHD, 'shin' + nm, mat=IR, sub=1); m.tube([k, k.lerp(top, 0.6) + V((0, 0, 0.01)), top], [0.034, 0.032, 0.032], CHR, 'shin' + nm, fuse=None, mat=IR, n=6, sub=2)
        tw = 24 if nm == 'FR' else 0
        sc(m, 'caster', Fr(a, (0, 0, tw)), {'': 'shin' + nm, 'wheel': 'w' + nm, 'hub': 'w' + nm}, {'': CHR, 'wheel': BLK, 'hub': RED_ if nm != 'FR' else STICK}, {'': IR, 'wheel': PW, 'hub': PW})
    wire(m, [(0.25, -0.5, 0.585), (0.31, 0.34, 0.555), (-0.31, 0.34, 0.555), (-0.25, -0.5, 0.585), (0.25, -0.5, 0.585)], 0.026, RED_, 'body', n=6, mat=PW)
    for sx in (1, -1):
        m.bx((sx * 0.30, yf - 0.02, 0.6), (0.09, 0.09, 0.09), RED_, 'body', mat=PW, bevel=0.025)
    # ---- not eaten yet
    m.tube([U((-0.05, 0.30, 1.05)), U((-0.12, 0.42, 1.28)), U((-0.16, 0.48, 1.5))], [0.055, 0.066, 0.045], C('#d9973e'), 'lid', fuse=None, mat='srfw_skin', n=8, sub=2, thr=180)
    for i in range(3):
        p = U((-0.085 - 0.025 * i, 0.32 + 0.035 * i, 1.19 + 0.09 * i)); m.bx(p, (0.075, 0.022, 0.018), C('#f3cf86'), 'lid', rot=(0, 24, 0), mat='srfw_skin', bevel=0.004)
    sale(m, U((0.06, 0.3, 1.165)), A @ V((0.1, 0, 1)), 0.13, 'lid', up=(0, 1, 0), mat=PW); sale(m, U((hw(0.25) + 0.02, 0.22, 0.97)), (1, 0, 0), 0.1, 'lid', mat=PW, col=STICK, ink=SALED); sale(m, (-hw(-0.1) - 0.02, 0.1, 0.7), (-1, 0, 0), 0.09, 'body', mat=PW)

    W = lambda d: {'w' + k: R(d, 0, 0) for k in ('FL', 'FR', 'BL', 'BR')}
    lick = lambda t, a=6, n=1: {'t1': R(a * 0.4 * sn(t * n), 0, 0), 't2': R(a * 0.6 * sn(t * n, -0.1), 0, a * 0.5 * sn(t, 0.3)), 't3': R(a * sn(t * n, -0.2), 0, a * 0.8 * sn(t, 0.2)), 't4': R(a * 1.3 * sn(t * n, -0.3), 0, a * sn(t, 0.1))}
    tail = lambda t, a=6, n=1: {'c%d' % (i + 1): R(a * 0.5 * sn(t * n * 2, -0.1 * i), 0, a * sn(t * n, -0.12 * i)) for i in range(4)}
    blink = lambda k: {'browL': R(34 * k, 0, 0), 'browR': R(34 * k, 0, 0)}
    look = lambda x: {'pupL': R(0, 0, x), 'pupR': R(0, 0, x)}
    def idle(t):                                                           # pants like a dog; the bad castor shivers
        p = {'body': T(0, 0, 0.008 * sn(t * 3), 1.0 * sn(t * 3, 0.2), 0, 2 * sn(t)), 'lid': R(5 * sn(t * 3), 0, 0), 'flag': R(3 * sn(t * 2), 4 * sn(t), 0), 'flag2': R(0, 0, 14 * sn(t * 2)), 'shinFR': R(0, 0, 14 * sn(t * 14) * (bump(t, 0.1, 0.2, 0.34) + bump(t, 0.6, 0.72, 0.84))),
             'legFL': R(-20 * bump(t, 0.42, 0.47, 0.53) - 20 * bump(t, 0.53, 0.58, 0.64), 0, 0), 'shinFL': R(16 * bump(t, 0.42, 0.47, 0.53) + 16 * bump(t, 0.53, 0.58, 0.64), 0, 0)}
        return merge(p, lick(t, 7, 3), tail(t, 7), blink(bump(t, 0.3, 0.33, 0.37)), look(16 * (seg(t, 0.12, 0.16) - 2 * seg(t, 0.38, 0.42) + seg(t, 0.8, 0.84))))
    m.clip('idle', 2.6, idle, True)
    def move(t):                                                           # a trolley's gallop: front pair, back pair, everything rattles
        f = lambda ph: R(-26 * sn(t, ph), 0, 0); s = lambda ph: R(18 * sn(t, ph + 0.15), 0, 0)
        p = {'body': T(0.012 * sn(t * 3), 0, 0.035 + 0.045 * sn(t, 0.1), 7 * sn(t, 0.3), 2.5 * sn(t * 2), 2 * sn(t)), 'lid': R(-6 + 12 * sn(t, 0.55), 0, 0), 'legFL': f(0.0), 'legFR': f(0.08), 'legBL': f(0.46), 'legBR': f(0.54), 'shinFL': s(0.0), 'shinFR': merge({'a': s(0.08)}, {'a': R(0, 0, 13 * sn(t * 5))})['a'], 'shinBL': s(0.46), 'shinBR': s(0.54),
             'flag': R(-12 + 7 * sn(t, 0.2), 0, 0), 'flag2': R(0, 0, 12 * sn(t * 2))}
        return merge(p, W(360 * t), {k: [v[0], v[1], v[2], v[3] - 6, v[4], v[5], 1, 1, 1] for k, v in lick(t, 16).items()}, {k: [0, 0, 0, v[3] - 9, 0, v[5], 1, 1, 1] for k, v in tail(t, 12).items()})
    m.clip('move', 0.52, move, True)
    REAR = {'body': T(0, 0.26, 0.10, -20, 0, 0), 'lid': R(-26, 0, 0), 'legFL': R(-34, 0, 0), 'legFR': R(-20, 0, 0), 'shinFL': R(30, 0, 0), 'shinFR': R(22, 0, 0), 'legBL': R(20, 0, 0), 'legBR': R(20, 0, 0), 't2': R(-18, 0, 0), 't3': R(-30, 0, 0), 't4': R(-30, 0, 0), 'flag': R(-16, 0, 0), 'c1': R(20, 0, 0), **blink(-0.5)}
    CHOMP = {'body': T(0, -0.42, -0.02, 9, 0, 0), 'lid': R(24, 0, 0), 'legFL': R(16, 0, 0), 'legFR': R(12, 0, 0), 'legBL': R(-20, 0, 0), 'legBR': R(-26, 0, 0), 't2': R(20, 0, 0), 't3': R(30, 0, 0), 't4': R(24, 0, 0), 'flag': R(26, 0, 0), 'c1': R(-24, 0, 0), 'c2': R(-24, 0, 0), **W(150), **blink(0.5)}
    m.clip('attack', 0.62, lambda t: seq(t, [(0, {}), (0.28, REAR, 'o'), (0.46, CHOMP, 'I'), (0.56, {**CHOMP, 'lid': R(-10, 0, 0)}, 'o'), (0.66, {**CHOMP, 'lid': R(24, 0, 0)}, 'I'), (1, W(0))]), False)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.2, {'body': T(0, 0.12, 0.02, -7, 9, -9), 'lid': R(20, 0, 0), 'legFL': R(-18, 0, 0), 'shinFR': R(0, 0, 40), 'flag': R(-20, 14, 0), 't3': R(-30, 0, 20), **blink(1)}, 'o'), (0.5, {'body': T(0, 0.06, 0, -3, -4, 4), 'lid': R(-14, 0, 0), 'shinFR': R(0, 0, -30), 'flag': R(12, -10, 0)}), (1, {})]), False)
    def dead(t):                                                           # spins out, tips on its side; one wheel keeps going
        k = seg(t, 0.16, 0.5) ** 1.6; bo = bump(t, 0.5, 0.58, 0.68)
        p = {'body': pivot(m, (0, 86 * k - 7 * bo, 60 * seg(t, 0, 0.5)), tip=(0.38, 0, 0.0), to=(-0.2, 0, 0.12 * k), bone='body'), 'lid': R(-22 * bump(t, 0.05, 0.3, 0.55) + 10 * seg(t, 0.5, 0.62), 0, 0), 'flag': R(0, 18 * bump(t, 0.4, 0.55, 0.8), 0), 'wFR': R(900 * t * (1.4 - 0.7 * t), 0, 0), 'wBR': R(420 * seg(t, 0, 0.8), 0, 0), 'legFR': R(-16 * k, 0, 0), 'legBL': R(14 * k, 0, 0),
             't1': R(0, 0, 14 * k), 't2': R(0, 0, 24 * k), 't3': R(0, 0, 26 * k), 't4': R(0, 0, 20 * k), 'c1': R(20 * k, 0, 20 * k), 'c2': R(20 * k, 0, 10 * k), **blink(0.3 + 0.75 * seg(t, 0.55, 0.8))}
        return p
    m.clip('death', 1.3, dead, False)


r_side = lambda sx: 'L' if sx > 0 else 'R'


def _curve(P_, v):
    v = max(0.0, min(0.9999, v)) * (len(P_) - 1); i = int(v); t = v - i; p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
    return 0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


def _nrm(P_, v, x=(1, 0, 0)):
    d = _curve(P_, min(1, v + 0.01)) - _curve(P_, max(0, v - 0.01)); n = V(x).cross(d).normalized()
    return n if n.z > -0.2 or True else -n


def _tw(bones, s):
    s = max(0.0, min(len(bones) - 1.0, s)); i = min(int(s), len(bones) - 2); k = s - i
    return {bones[i]: 1 - k, bones[i + 1]: k} if 0.02 < k < 0.98 else {bones[i + int(round(k))]: 1.0}


# ------------------------------------------------------------------ mon_clearance_mannequin

def jerks(t, keys, snap=0.05):
    """Hold, snap, hold: the way a thing moves that should not. keys = [(time, pose)], each pose held till the next."""
    out = [(keys[0][0], keys[0][1])]
    for (a, p), (b_, q) in zip(keys, keys[1:]):
        out += [(b_, p), (b_ + snap, q, 'b')]
    return seq(t, out)


def stutter(m, clip, n, share=0.42):
    """Play a finished clip in n snatches with a dead stop after each."""
    d, fn, loop = m.clips[clip]

    def f(t):
        k = t * n; i = math.floor(k + 1e-9); return fn(((i + ease(min(1.0, (k - i) / share))) / n) % 1.0 if t < 1 else fn(1.0 % 1.0) and 0.0)
    m.clips[clip] = (d, f, loop)


def hand3(m, c, d, palm, s, col, bone, group, mat, thumb=1, curl=(0.1, 0.25, 0.4, 0.55), spread=0.3):
    """An open hand: d the way the fingers point, palm the way it faces, each finger curled by its own share."""
    d = V(d).normalized(); p = V(palm); p = (p - d * p.dot(d)).normalized(); w = d.cross(p); c = V(c)
    m.ell(c, (s * 0.5, s * 0.24, s * 0.62), col, bone, rot=frame_zy(d, p), fuse=group, mat=mat)
    for i, k in enumerate(curl):
        x = (i - 1.5) * 0.3 * s; o = c + d * s * 0.42 + w * x; e = (d + w * (i - 1.5) * spread * 0.5).normalized(); L = s * (1.1, 1.25, 1.18, 0.92)[i]
        m.tube([o, o + e * L * 0.5 + p * k * s * 0.12, o + e * L * (1 - 0.35 * k) + p * k * s * 0.75], [s * 0.17, s * 0.145, s * 0.09], col, bone, fuse=group, mat=mat, n=6, sub=2)
    m.tube([c - w * thumb * s * 0.35 - d * s * 0.2, c - w * thumb * s * 0.75 + d * s * 0.25 + p * s * 0.1, c - w * thumb * s * 0.8 + d * s * 0.7 + p * s * 0.25], [s * 0.19, s * 0.16, s * 0.1], col, bone, fuse=group, mat=mat, n=6, sub=2)


@model('mon_clearance_mannequin', tris=8800, size=2.0)
def mon_clearance_mannequin(m):
    b(m)
    PL = C('#ecc9a8'); PLD = C('#b98a6c'); JT = C('#54495a'); WIG = C('#1fa39a'); WIGD = C('#0f5f66'); STL = C('#aab4c0'); VOID = C('#140c12'); DRESS = C('#5a3f8f')
    M_ = 'srfw_wax'; m.alias = {'srfw_leather': 'srfw_iron', 'gloss': 'srfw_wax', 'srfw_brass': 'srfw_iron', 'srfw_canvas': 'srfw_cloth'}; m.noise = 0.05; m.hue = 0.06
    r = skeleton(m, H=2.02, hip=0.485, hunch=-2, y0=0.03, sh_w=0.245, sh_drop=0.045, hip_w=0.105, stance=1.35, knee=0.045, neck=0.1, head_r=0.17, head_fwd=0.02, ua=0.33, fa=0.3, hand=0.13, chest_at=0.3, ankle=0.17, ball=0.11, heel=0.02,
                 armR=dict(spread=34, swing=8, elbow=96, twist=-18), armL=dict(spread=20, swing=0, elbow=10), turn=6)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('wig', Hc + V((0, 0.02, 0.1)), 'head'); m.bone('tag', S + V((0, -0.13, -0.02)), 'chest')
    # ---- trunk in two shells with a steel turntable between
    g = m.group('tor', voxel=0.014, tris=1150, smooth=5)
    m.ell(Q(0.74, 0.0), (0.205, 0.125, 0.19), PL, 'chest', fuse=g, mat=M_); m.ell(Q(0.92, 0.01), (0.245, 0.09, 0.075), PL, 'chest', fuse=g, mat=M_); m.cap(Q(0.42), Q(0.6), 0.128, 0.15, PL, 'chest', fuse=g, mat=M_)
    m.cap(S + V((0, 0.0, -0.03)), S + V((0, -0.01, 0.075)), 0.066, 0.058, PL, 'chest', fuse=g, mat=M_)
    for sx in (1, -1):
        m.ell(Q(0.72, -0.085, sx * 0.085), (0.085, 0.06, 0.08), PL, 'chest', fuse=g, mat=M_)
    m.sculpt(g, s_groove([S + V((x, -0.1, -0.03 - 0.02 * (1 - abs(x) / 0.2))) for x in (-0.2, -0.1, 0, 0.1, 0.2)], 0.01, 0.014)); m.sculpt(g, s_groove([Q(k, 0.2) for k in (1, 0.8, 0.6, 0.4)], 0.02, 0.012))
    u_ = np.array(r.u); p0 = np.array(Pc); L_ = r.L
    def frock(P_, C_):                                                    # a strapless number, last year's
        k = ((P_ - p0) @ u_) / L_ + 0.05 * np.abs(P_[:, 0]) / 0.1; on = (k < 0.85)[:, None]; hem = (np.abs(k - 0.83) < 0.03)[:, None]; sh_ = C_.mean(1, keepdims=True) / np.mean(PL)
        return np.where(on, np.where(hem, np.array(C('#b89ae8')), np.array(DRESS)) * np.clip(sh_, 0.4, 1.3), C_)
    m.pattern(g, frock)
    m.lathe([(0, 0), (0.115, 0), (0.12, 0.02), (0.095, 0.035), (0.095, 0.055), (0.115, 0.07), (0, 0.075)], STL, 'body', base=Q(0.27), axis=r.u, n=14, mat='srfw_iron')
    g = m.group('pel', voxel=0.015, tris=620, smooth=5)
    m.ell(Pc + V((0, 0, 0.01)), (0.175, 0.13, 0.125), PL, 'body', fuse=g, mat=M_); m.cap(Pc, Q(0.24), 0.15, 0.112, PL, 'body', fuse=g, mat=M_); m.paint(Pc + V((0, 0, -0.1)), (0.3, 0.3, 0.09), PLD, 0.6, group=g)
    # what it was selling: one sequin skirt, slashed twice
    skirt(m, Pc + V((0, 0, 0.13)), (0.158, 0.128), (0.25, 0.215), 0.36, DRESS, 'body', n=26, rows=4, k=7, amp=0.02, rag=0.45, seed=9, wfn=lambda u, v: coat_w(split=0.35, k=0.7)(math.cos(math.tau * u) * 0.25, v), hemk=0.45)
    # ---- a face would only date it
    g = m.group('head', voxel=0.012, tris=560, smooth=6)
    m.ell(Hc + V((0, 0.01, 0.02)), (0.132, 0.158, 0.185), PL, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.06, -0.09)), (0.09, 0.09, 0.09), PL, 'head', fuse=g, mat=M_)
    m.cap(Hc + V((0, -0.135, 0.02)), Hc + V((0, -0.17, -0.05)), 0.016, 0.024, PL, 'head', fuse=g, mat=M_)
    for sx in (1, -1):
        m.sculpt(g, s_bulge(Hc + V((sx * 0.055, -0.14, 0.025)), (0.045, 0.05, 0.035), -0.03)); m.paint(Hc + V((sx * 0.055, -0.12, 0.025)), (0.06, 0.07, 0.045), PLD, 0.5, group=g)
    m.paint(Hc + V((0, -0.15, -0.095)), (0.045, 0.05, 0.018), C('#b03040'), 0.8, group=g)
    F = Fr(Hc + V((0.012, -0.178, 0.035)), frame_zy((0.08, -1, 0.3), (0, 0, 1)).to_4x4())                     # somebody has priced it. The price looks at you
    burst(m, F.o, F.d(0, 0, 1), 0.168, SALE, PAPERW, 'head', k=11, th=0.016, mark=False)
    for a in (158, -22):
        c = F.p(0.082 * math.cos(rad(a)), 0.082 * math.sin(rad(a)), 0.008)
        m.lathe([(0.053, 0), (0.053, 0.006), (0.047, 0.01), (0, 0.011)], PAPERW, 'head', base=c, axis=F.d(0, 0, 1), n=10, mat='srfw_paper'); m.lathe([(0.038, 0.008), (0.03, 0.02), (0, 0.024)], C('#ffe27a'), 'head', base=c, axis=F.d(0, 0, 1), n=8, mat='glow', thr=180); m.lathe([(0.012, 0.018), (0, 0.028)], VOID, 'head', base=c, axis=F.d(0, 0, 1), n=6, mat='srfw_paper')
    m.fin([F.p(x, y, 0.014) for x, y in ((-0.052, -0.115), (-0.02, -0.122), (0.052, 0.115), (0.02, 0.122))], 0.012, PAPERW, 'head', mat='srfw_paper')
    # the wig, on nearly straight
    g = m.group('wig', voxel=0.015, tris=900, smooth=2); W = Fr(Hc + V((-0.012, 0.03, 0.05)), (0, 13, 7))
    m.ell(W.p(0, 0.015, 0.065), (0.185, 0.19, 0.155), WIG, 'wig', rot=W.r(), fuse=g, mat='srfw_cloth')
    for sx in (1, -1):
        m.tube([W.p(sx * 0.135, 0.0, 0.08), W.p(sx * 0.185, -0.02, -0.06), W.p(sx * 0.2, -0.045, -0.17), W.p(sx * 0.155, -0.075, -0.225)], [0.08, 0.075, 0.066, 0.03], WIG, 'wig', fuse=g, mat='srfw_cloth', n=8)
    m.tube([W.p(0.13, 0.1, 0.0), W.p(0.15, 0.13, -0.18), W.p(0.12, 0.1, -0.24)], [0.09, 0.085, 0.03], WIG, 'wig', fuse=g, mat='srfw_cloth', n=8); m.tube([W.p(-0.13, 0.1, 0.0), W.p(-0.15, 0.13, -0.18), W.p(-0.12, 0.1, -0.24)], [0.09, 0.085, 0.03], WIG, 'wig', fuse=g, mat='srfw_cloth', n=8); m.tube([W.p(0, 0.12, 0.05), W.p(0, 0.17, -0.15), W.p(0, 0.13, -0.25)], [0.11, 0.09, 0.03], WIG, 'wig', fuse=g, mat='srfw_cloth', n=8)
    for i in range(4):
        x = -0.12 + 0.08 * i; m.tube([W.p(x * 0.5, -0.06, 0.19), W.p(x, -0.16, 0.14), W.p(x * 1.15, -0.182, 0.085)], [0.05, 0.05, 0.028], WIG, 'wig', fuse=g, mat='srfw_cloth', n=7)
    m.sculpt(g, s_folds(W.o, 17, 0.012, W.o.z + 0.25, W.o.z - 0.2, seed=3)); m.paint(W.p(0, 0, 0.21), (0.17, 0.17, 0.07), C('#7fe6d2'), 0.6, group=g); m.paint(W.p(0, 0, -0.2), (0.4, 0.4, 0.12), WIGD, 0.7, group=g)
    # ---- limbs: turned plastic on dark ball joints
    def limb(a, b_, prof, bone, sy=1.0):
        a, b_ = V(a), V(b_); L = (b_ - a).length; m.lathe([(0, 0.012)] + [(q, L * k) for k, q in prof] + [(0, L - 0.012)], PL, bone, base=a, axis=b_ - a, n=12, mat=M_, thr=62, scale=(1, sy, 1))
    ARM = [(0.08, 0.044), (0.16, 0.056), (0.4, 0.058), (0.75, 0.045), (0.93, 0.04)]; FORE = [(0.1, 0.038), (0.22, 0.049), (0.5, 0.045), (0.96, 0.029)]
    nm = 'R'; limb(r.sh[-1], r.el[-1], ARM, 'armR'); limb(r.el[-1], r.wr[-1], FORE, 'foreR')
    m.ball(r.sh[-1], 0.064, JT, 'armR', mat='srfw_iron', sub=2); m.ball(r.el[-1], 0.047, JT, 'foreR', mat='srfw_iron', sub=1); m.ball(r.wr[-1], 0.034, JT, 'foreR', mat='srfw_iron', sub=1)
    for sx in (1, -1):
        nm = r.side(sx); hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.ball(hj + V((sx * 0.02, 0, 0)), 0.082, JT, 'leg' + nm, mat='srfw_iron', sub=2); limb(hj, kn, [(0.1, 0.075), (0.2, 0.097), (0.45, 0.092), (0.85, 0.062), (0.95, 0.055)], 'leg' + nm); m.ball(kn, 0.06, JT, 'shin' + nm, mat='srfw_iron', sub=1)
        limb(kn, an, [(0.08, 0.05), (0.14, 0.058), (0.36, 0.07), (0.7, 0.046), (0.97, 0.034)], 'shin' + nm); m.ball(an, 0.037, JT, 'foot' + nm, mat='srfw_iron', sub=1)
        g = m.group('feet', voxel=0.011, tris=420, smooth=3); q = lambda x, y, z: V((an.x + sx * x, an.y + y, z))
        m.tube([q(0, 0.01, 0.15), q(0.0, -0.06, 0.085), q(0.004, -0.125, 0.04), q(0.006, -0.18, 0.026)], [0.036, 0.042, 0.036, 0.022], PL, 'foot' + nm, fuse=g, mat=M_, n=8)
        m.cap(q(0, 0.025, 0.12), q(0, 0.03, 0.1), 0.034, 0.03, PL, 'foot' + nm, fuse=g, mat=M_)
        m.lathe([(0.017, 0), (0.011, 0.09)], SALE, 'foot' + nm, base=q(0, 0.035, 0.0), axis=(0, 0, 1), n=6, mat=M_)
    # ---- still on its stand
    a = r.an[-1]; bs = V((a.x, a.y - 0.05, 0)); m.lathe([(0, 0.0), (0.25, 0.0), (0.255, 0.012), (0.24, 0.028), (0.07, 0.036), (0.055, 0.06), (0, 0.06)], STL, 'footR', base=bs, n=20, mat='srfw_iron', thr=40)
    m.cone(bs + V((-0.0, 0.13, 0.02)), a + V((0, 0.055, 0.2)), 0.012, 0.012, STL, 'footR', n=6, mat='srfw_iron')
    # ---- the left arm is out of its socket and in its right hand
    p = r.sh[1]; m.lathe([(0.06, 0), (0.078, 0.006), (0.078, 0.03), (0.055, 0.034), (0.05, 0.01), (0, 0.006)], STL, 'chest', base=p - V((0.045, 0, 0)), axis=(1, 0, 0.1), n=14, mat='srfw_iron'); m.lathe([(0.046, 0), (0.03, 0.014), (0, 0.018)], C('#ff3a1c'), 'chest', base=p - V((0.035, 0, 0)), axis=(1, 0, 0.1), n=8, mat='glow', thr=180)
    for y, z in ((-0.03, 0.02), (0.02, -0.03)):
        m.tube([p + V((-0.03, y, z)), p + V((0.05, y * 1.5, z - 0.02)), p + V((0.075, y * 2, z - 0.1))], [0.008, 0.008, 0.006], SALE if y > 0 else STICK, 'chest', fuse=None, mat='srfw_iron', n=4, sub=2)
    hc = r.hc[-1]; fist(m, hc, (-0.5, -0.1, 1), r.d2[-1], 0.078, PL, 'foreR', group='hand', mat=M_)
    G = V((-0.5, -0.1, 1)).normalized(); m.bone('club', hc, 'foreR'); s0, e0 = hc - G * 0.17, hc + G * 0.19; f1 = (G + V((0.22, -0.42, 0.0))).normalized(); w0 = e0 + f1 * 0.29
    limb(s0, e0, ARM, 'club'); limb(e0, w0, FORE, 'club'); m.ball(s0, 0.056, JT, 'club', mat='srfw_iron', sub=1); m.ball(e0, 0.046, JT, 'club', mat='srfw_iron', sub=1); m.ball(w0, 0.032, JT, 'club', mat='srfw_iron', sub=1)
    hand3(m, w0 + f1 * 0.07, f1 + V((0.25, -0.25, 0)), (0.3, -0.8, -0.3), 0.088, PL, 'club', 'hand2', M_, curl=(0.0, 0.25, 0.5, 0.75)); m.group('hand', voxel=0.011, tris=420); m.group('hand2', voxel=0.011, tris=480)
    # ---- reduced, reduced again, and again
    for grp, c, d, r_, k in (('tor', Q(0.86, 0, 0.12), (0.3, -1, 0.3), 0.085, 0), ('tor', Q(0.62, 0, -0.1), (-0.3, -1, 0), 0.1, 1), ('tor', Q(0.72, 0.1, 0.06), (0.1, 1, 0.1), 0.11, 0), ('tor', Q(0.94, 0.02, -0.14), (-0.2, 0.25, 1), 0.075, 0), ('pel', Pc + V((0.0, 0, 0.1)), (0.6, -1, 0.1), 0.075, 1)):
        m.stud(grp, c, d, lambda p, n, r_=r_, k=k, bn='chest' if grp == 'tor' else 'body': sale(m, p + n * 0.006, n, r_, bn, col=STICK if k else SALE, ink=SALED if k else PAPERW, k=8))
    for c, d, r_, bn, k in ((r.hj[-1].lerp(r.kn[-1], 0.75) + V((-0.03, -0.068, 0)), (-0.3, -1, 0.1), 0.07, 'legR', 0), (r.hj[1].lerp(r.kn[1], 0.62) + V((0.03, -0.078, 0)), (0.3, -1, 0), 0.075, 'legL', 0), (r.kn[-1].lerp(r.an[-1], 0.4) + V((-0.03, -0.06, 0)), (-0.4, -1, 0), 0.068, 'shinR', 1), (r.kn[1].lerp(r.an[1], 0.3) + V((0.066, 0, 0)), (1, 0.1, 0), 0.066, 'shinL', 0),
                            (r.sh[-1].lerp(r.el[-1], 0.45) + V((-0.05, -0.02, 0.035)), (-0.8, -0.2, 0.6), 0.068, 'armR', 0), (e0.lerp(w0, 0.4) + V((0, 0.052, 0.01)), (0, 1, 0.2), 0.062, 'club', 1), (s0.lerp(e0, 0.72) + V((0.0, -0.055, 0)), (0, -1, -0.2), 0.062, 'club', 0)):
        sale(m, c, d, r_, bn, col=STICK if k else SALE, ink=SALED if k else PAPERW, k=8)
    m.torus(S + V((0, -0.005, 0.03)), 0.075, 0.006, SALED, 'chest', rot=(14, 0, 0), mat='srfw_cloth', n=12, m=4); tagcard(m, S + V((0, -0.08, 0.02)), 'tag', d=(0, -0.24, -1), s=1.5, col=STICK, string=0.05)

    def tremble(t, k=1.0):
        return {'head': R(0, 1.2 * k * sn(t * 17), 0), 'club': R(1.5 * k * sn(t * 15), 0, 0)}
    P1 = {'head': R(0, 24, 14), 'body': T(0.03, 0, -0.004, 0, 3, 0), 'chest': R(0, -8, -10), 'armR': R(-14, 10, 0), 'tag': R(0, 14, 0)}
    P2 = {'head': R(8, -34, -46), 'body': T(-0.03, 0, -0.004, 0, -3, 6), 'chest': R(0, 9, 16), 'armR': R(-46, 24, 0), 'foreR': R(-20, 0, 0), 'club': R(-24, 20, 0), 'tag': R(0, -12, 0)}
    P3 = {'head': R(-14, 0, 0), 'chest': R(-4, 0, 0), 'armR': R(20, -6, 0), 'foreR': R(24, 0, 0), 'club': R(30, 0, 0)}
    m.clip('idle', 4.2, lambda t: legs(m, merge(jerks(t, [(0, {}), (0.2, P1), (0.44, P2), (0.52, {**P2, 'head': R(8, 30, -46)}), (0.74, P3), (0.92, {})], 0.022), tremble(t, bump(t, 0.4, 0.5, 0.74)))), True)
    gait(m, dur=0.92, step=0.74, lift=0.12, stance=0.56, bob=0.02, crouch=0.03, sway=0.045, lean=5, roll=6, yaw=12, arm=20, fore=4, bend=0, head=0.4, heel=4, toe=12, limp=0.03, extra=lambda t: {'head': R(0, 16 * (1 if sn(t) > 0 else -1), 0), 'club': R(10 * sn(t), 0, 0), 'tag': R(10 * sn(t * 2), 12 * sn(t), 0), 'wig': R(0, 3 * sn(t), 0)})
    stutter(m, 'move', 8)
    WIND = {'body': T(0, 0.08, -0.02, -6, 0, -20), 'chest': R(-10, 0, -34), 'head': R(0, 0, 50), 'armR': R(-120, 20, 0), 'foreR': R(30, 0, 0), 'club': R(-30, 0, 0), 'tag': R(-20, 0, 0)}
    HIT = {'body': T(0, -0.2, -0.08, 14, 0, 16), 'chest': R(16, 0, 40), 'head': R(-10, 26, -40), 'armR': R(-52, -14, 14), 'foreR': R(44, 0, 0), 'club': R(62, 0, 0), '@L': T(0, -0.3, 0), 'tag': R(30, 0, 0), 'wig': T(0, -0.01, 0.01, 12, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.07, {**WIND, 'armR': R(-60, 16, 0), 'chest': R(-4, 0, -14)}, 'o'), (0.17, {**WIND, 'armR': R(-60, 16, 0), 'chest': R(-4, 0, -14)}), (0.24, WIND, 'o'), (0.4, WIND), (0.48, HIT, 'I'), (0.74, HIT), (0.82, {}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.14, {'body': T(0, 0.07, -0.02, -7, 0, 14), 'chest': R(-12, 0, 24), 'head': R(-10, 0, 150), 'wig': T(0.01, 0, 0.03, 0, 16, 0), 'armR': R(-30, 20, 0), 'tag': R(-40, 0, 0), '@L': T(0, 0.1, 0)}, 'o'), (0.6, {'body': T(0, 0.05, -0.02, -5, 0, 10), 'chest': R(-8, 0, 16), 'head': R(-6, 0, 150), 'wig': T(0.01, 0, 0.01, 0, 10, 0)}), (0.75, {'head': R(0, 0, 0)}, 'o'), (1, {})])), False)
    from mon_things import fall_apart
    fall_apart(m, {'body': ((0.05, 0.12, 0.15), (84, 0, 24), 0.0), 'chest': ((-0.12, -0.38, 0.14), (-78, 0, -30), 0.05), 'head': ((0.52, -0.52, 0.14), (-64, 30, -30), 0.12), 'wig': ((0.62, -0.2, 0.0), (0, 0, 60), 0.2), 'armR': ((-0.52, -0.34, 0.06), (86, 0, 70), 0.08), 'foreR': ((-0.78, -0.3, 0.06), (88, 0, 160), 0.12), 'club': ((-0.62, -0.75, 0.07), (86, 0, -60), 0.14),
                    'legL': ((0.35, 0.05, 0.1), (86, 0, 70), 0.03), 'shinL': ((0.72, 0.38, 0.08), (86, 0, 10), 0.09), 'legR': ((-0.3, 0.28, 0.1), (86, 0, -50), 0.02)}, dur=1.25, wobble='chest')


# ------------------------------------------------------------------ mon_bargain_fiend

def carrier(m, base, d, out, L, w, col, col2, bone, seed=1, kind='stripe', mat='srfw_canvas'):
    """A thin plastic carrier bag blown out like a feather: crimped where it is held, two torn handles at the far end."""
    base, d = V(base), V(d).normalized(); n = V(out); n = (n - d * n.dot(d)).normalized(); s_ = d.cross(n); rnd = random.Random(seed); ph = rnd.uniform(0, 6)
    wd = lambda v: w * (0.16 + 0.84 * min(1, v * 2.3) ** 0.7) * (1 - 0.06 * v)
    P_ = lambda u, v, k: base + d * L * v + s_ * (u - 0.5) * wd(v) + n * (k * 0.24 * w * math.sin(math.pi * u) ** 0.7 * math.sin(math.pi * min(1, v * 0.94 + 0.06)) + 0.022 * math.sin(u * 13 + ph + v * 4) * v - 0.16 * L * v * v)

    def vc(u, v, c):
        k = 1 + 0.16 * math.sin(u * 9 + ph); return tuple(min(1, x * k * (0.5 + 0.5 * min(1, v * 2.4))) for x in c)
    cuts = [(0, 0.2, col), (0.2, 0.36, col2), (0.36, 0.52, col), (0.52, 0.68, col2), (0.68, 0.84, col), (0.84, 1, col2)] if kind == 'stripe' else [(0, 0.24, col), (0.24, 0.42, col), (0.42, 0.63, col2), (0.63, 0.84, col2), (0.84, 1, col)]
    for k in (1, -1):
        for v0, v1, c in cuts:
            shell(m, lambda u, v: P_(u, v0 + (v1 - v0) * v, k), 6, 1, n * k, c, bone, mat=mat, thr=70, vc=lambda u, v: vc(u, v0 + (v1 - v0) * v, c))
    for a, b_ in ((0.06, 0.34), (0.66, 0.94)):
        q0, q1 = P_(a, 1, 0), P_(b_, 1, 0); mid = (q0 + q1) * 0.5 + d * 0.15 * (0.8 + 0.4 * rnd.random()) - n * 0.03
        for x0, x1 in ((q0, mid - s_ * 0.03), (mid - s_ * 0.035, mid + s_ * 0.035), (mid + s_ * 0.03, q1)):
            m.cone(x0 - (x1 - x0).normalized() * 0.01, x1, 0.022, 0.02, col, bone, n=4, mat=mat, cap=False)
    return P_


@model('mon_bargain_fiend', tris=9000, size=1.9)
def mon_bargain_fiend(m):
    b(m)
    SK = C('#b9ad6c'); SKD = C('#5f5a3c'); RAW = C('#b5603e'); PJ = C('#5f9fd6'); PJD = C('#29508c'); HATR = C('#d3262a'); HATW = C('#f3ece0'); GOLDC = C('#ffc21e'); PINK = C('#f08fb4'); VOID = C('#1a0f12')
    m.alias = {'srfw_paper': 'srfw_canvas', 'srfw_cloth': 'srfw_canvas', 'srfw_fur': 'srfw_canvas', 'gloss': 'srfw_bone', 'srfw_leather': 'srfw_canvas'}; m.dirt = (C('#5a4c40'), 0.35, 0.4); m.cavity = 0.46; S1 = 'srfw_skin'
    r = skeleton(m, H=1.86, hip=0.43, hunch=33, y0=0.2, sh_w=0.225, sh_drop=0.05, hip_w=0.105, stance=1.5, knee=0.11, neck=-0.05, head_r=0.21, head_fwd=0.22, ua=0.5, fa=0.52, hand=0.15,
                 armR=dict(spread=33, swing=16, elbow=30, twist=6), armL=dict(spread=38, swing=44, elbow=62, twist=26), turn=14)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.02, -0.06)), 'head'); m.bone('bob', Hc + V((0.03, 0.12, 0.3)), 'head')
    g = m.group('skin', voxel=0.0135, tris=2500, smooth=4)
    # ---- ribs, and a stomach that has been queuing since Tuesday
    m.ell(Q(0.74, 0.03), (0.2, 0.155, 0.225), SK, 'chest', rot=(33, 0, 0), fuse=g, mat=S1); m.cap(Q(0.05), Q(0.5), 0.112, 0.105, SK, 'body', fuse=g, mat=S1); m.ell(Q(0.96, 0.02), (0.235, 0.09, 0.075), SK, 'chest', fuse=g, mat=S1); m.ell(Pc, (0.155, 0.12, 0.11), SK, 'body', fuse=g, mat=S1)
    for i in range(5):
        k = 0.88 - 0.1 * i
        for sx in (1, -1):
            m.sculpt(g, s_groove([Q(k + 0.05, -0.16, sx * 0.03), Q(k, -0.13, sx * 0.13), Q(k + 0.04, 0.0, sx * 0.2), Q(k + 0.1, 0.13, sx * 0.13)], 0.017, 0.026))
    for i in range(8):
        p = Q(0.12 + 0.12 * i, 0.12 + 0.05 * math.sin(math.pi * (0.12 + 0.12 * i))); m.ell(p, (0.026, 0.034, 0.028), SK, 'chest' if i > 2 else 'body', fuse=g, mat=S1, sub=1)
    m.paint(Q(0.3, -0.08), (0.17, 0.12, 0.13), C('#7d5a62'), 0.5, group=g); m.paint(Q(0.9, 0.1), (0.3, 0.12, 0.2), light(SK, 0.3), 0.4, group=g)
    # ---- the head: all eyes and all teeth
    m.tube([Q(0.96, 0.02), S.lerp(Hc, 0.45) + V((0, 0.05, -0.02)), Hc + V((0, 0.07, -0.04))], [0.075, 0.062, 0.08], SK, 'chest', fuse=g, mat=S1, n=9)
    m.ell(Hc + V((0, 0.03, 0.055)), (0.185, 0.2, 0.18), SK, 'head', fuse=g, mat=S1); m.ell(Hc + V((0, -0.1, -0.03)), (0.15, 0.12, 0.09), SK, 'head', fuse=g, mat=S1); m.cap(Hc + V((0, -0.19, 0.03)), Hc + V((0, -0.245, -0.012)), 0.026, 0.034, RAW, 'head', fuse=g, mat=S1)
    for sx in (1, -1):
        m.ell(Hc + V((sx * 0.195, 0.03, 0.0)), (0.022, 0.05, 0.08), SK, 'head', rot=(0, sx * 24, 0), fuse=g, mat=S1, sub=1); m.sculpt(g, s_bulge(Hc + V((sx * 0.095, -0.2, 0.075)), (0.075, 0.09, 0.075), -0.05)); m.paint(Hc + V((sx * 0.095, -0.17, 0.07)), (0.115, 0.1, 0.105), C('#5a2c3c'), 0.85, group=g); m.sculpt(g, s_bulge(Hc + V((sx * 0.14, -0.12, -0.05)), (0.06, 0.07, 0.04), -0.025))
        c = Hc + V((sx * 0.092, -0.165, 0.078)); d = V((sx * 0.14, -1, 0.3)).normalized(); R_ = 0.086 if sx > 0 else 0.07
        m.lathe([(R_, -0.01), (R_ * 0.96, R_ * 0.35), (R_ * 0.7, R_ * 0.75), (0, R_)], C('#fff06a'), 'head', base=c, axis=d, n=12, mat='glow', thr=180); m.lathe([(R_ * 0.42, R_ * 0.8), (0, R_ * 1.16)], VOID, 'head', base=c, axis=d + V((-sx * 0.12, 0, -0.1)), n=7, mat='srfw_bone', thr=180)
        m.lathe([(R_ * 1.2, -0.01), (R_ * 1.24, R_ * 0.12), (R_ * 1.02, R_ * 0.2)], C('#7a4450'), 'head', base=c, axis=d, n=12, mat=S1, thr=90)
    g2 = m.group('jaw', voxel=0.012, tris=420); J = Hc + V((0, -0.03, -0.115))
    m.tube([J + V((0.135, 0.07, 0.04)), J + V((0.13, -0.08, -0.03)), J + V((0, -0.185, -0.06)), J + V((-0.13, -0.08, -0.03)), J + V((-0.135, 0.07, 0.04))], [0.034, 0.044, 0.056, 0.044, 0.034], SK, 'jaw', fuse=g2, mat=S1, n=8); m.ell(J + V((0, -0.05, -0.05)), (0.11, 0.12, 0.03), C('#6e2030'), 'jaw', fuse=g2, mat=S1)
    m.ell(Hc + V((0, -0.08, -0.095)), (0.12, 0.12, 0.045), VOID, 'head', mat=S1, fuse=None, sub=1)
    for i in range(9):                                                     # too many, all different
        a = rad(-78 + 156 * i / 8); x, y = 0.128 * math.sin(a), -0.02 - 0.17 * math.cos(a); j = (i * 7) % 5
        m.bx(Hc + V((x, y - 0.012, -0.112 - 0.008 * j)), (0.032, 0.02, 0.07 + 0.012 * j), mix(TOOTH, C('#d8b850'), 0.12 * j), 'head', rot=(8, 0, math.degrees(a)), mat='srfw_bone', bevel=0.007)
        if i < 8:
            a += rad(10); m.bx(J + V((0.122 * math.sin(a), 0.0 - 0.17 * math.cos(a), 0.012 + 0.006 * j)), (0.03, 0.02, 0.062), mix(TOOTH, C('#c8a040'), 0.15 * j), 'jaw', rot=(-8, 0, math.degrees(a)), mat='srfw_bone', bevel=0)
    # ---- the hat of the faithful
    H = Fr(Hc + V((0, 0.045, 0.115)), (-16, 4, 0)); pr = [(0.216, 0.0), (0.212, 0.055), (0.192, 0.11), (0.158, 0.16), (0.11, 0.2), (0.05, 0.225), (0, 0.23)]
    m.lathe([(0.19, -0.035), (0.232, -0.035), (0.246, -0.005), (0.24, 0.035), (0.2, 0.045)], HATW, 'head', base=H.o, axis=H.d(0, 0, 1), n=18, mat='srfw_canvas', thr=70)
    for i in range(6):
        m.lathe([pr[i], pr[i + 1]], HATW if i % 2 else HATR, 'head', base=H.o, axis=H.d(0, 0, 1), n=16, mat='srfw_canvas', thr=80)
    g3 = m.group('bob', voxel=0.02, tris=260); m.ell(H.p(0, 0.01, 0.285), 0.078, HATW, 'bob', fuse=g3, mat='srfw_canvas'); m.sculpt(g3, s_lumps(26, 0.022))
    for i in range(9):                                                     # hair, some
        a = rad(-10 + 200 * i / 8); p = H.p(0.2 * math.cos(a), 0.2 * math.sin(a), -0.03); m.tube([p, p + V((0.035 * math.cos(a), 0.05, -0.1)), p + V((0.05 * math.cos(a) + 0.015 * (i % 3 - 1), 0.05, -0.2 - 0.03 * (i % 3)))], [0.017, 0.012, 0.003], C('#4c3a2c'), 'head', fuse=None, mat='srfw_canvas', n=4, sub=2)
    # ---- arms, grown for the top shelf
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]
        m.ell(sh, (0.075, 0.075, 0.075), SK, 'arm' + nm, fuse=g, mat=S1); m.tube([sh, sh.lerp(el, 0.4), el], [0.062, 0.056, 0.042], SK, 'arm' + nm, fuse=g, mat=S1, n=9); m.ell(el, (0.055, 0.055, 0.055), RAW, 'fore' + nm, fuse=g, mat=S1, sub=1); m.tube([el, el.lerp(wr, 0.35), wr], [0.046, 0.055, 0.036], SK, 'fore' + nm, fuse=g, mat=S1, n=9)
        m.paint(el, 0.09, RAW, 0.6, group=g); m.paint(wr + d2 * 0.12, 0.17, C('#7c4a3a'), 0.65, group=g)
        m.bx(wr - d2 * 0.05, (0.095, 0.095, 0.035), (SALE, C('#38b060'))[sx > 0], 'fore' + nm, rot=frame_zy(d2, (0, 1, 0)), mat='srfw_canvas', bevel=0.02)          # queue wristbands
        if sx < 0:
            hand3(m, wr + d2 * 0.08, d2, (0.7, -0.5, 0), 0.115, SK, 'foreR', 'skin', S1, thumb=-1, curl=(0.35, 0.3, 0.35, 0.45), spread=0.8)
    g = 'skin'
    dR = r.d2[-1]
    # the deal, in the other hand, held where everyone can see it
    hl = r.hc[1]; Gd = V((0.25, -0.25, 1)).normalized(); fist(m, hl, Gd, r.d2[1], 0.082, SK, 'foreL', group='skin', mat=S1, thumb=-1); m.bone('deal', hl, 'foreL')
    K = Fr(hl + Gd * 0.2 + V((0.0, -0.02, 0)), frame_zy((0.15, -1, 0.45), (0.1, 0, 1)).to_4x4()); n = 6; W_, H_ = 0.36, 0.2
    edge = [(-W_ / 2 + W_ * i / (2 * n), H_ / 2 - (0.018 if i % 2 else 0)) for i in range(2 * n + 1)]; edge += [(-x, -y) for x, y in edge]
    m.fin([K.p(x, y, 0) for x, y in edge], 0.014, GOLDC, 'deal', mat='glow'); 
    for s_ in (1, -1):
        words(m, Fr(K.p(0, 0, s_ * 0.009), K.R.to_4x4() @ Matrix.Rotation(rad(-90 * s_), 4, 'X') if s_ > 0 else K.R.to_4x4() @ Matrix.Rotation(rad(90), 4, 'X') @ Matrix.Rotation(rad(180), 4, 'Y') @ Matrix.Rotation(rad(180), 4, 'Y')), '-90%', 0.1, C('#7a1408'), 'deal', 'srfw_canvas', w=0.22)
    # ---- pyjamas: it only came down for a minute
    g4 = m.group('pj', voxel=0.016, tris=900); m.ell(Pc + V((0, 0, -0.01)), (0.18, 0.148, 0.12), PJ, 'body', fuse=g4, mat='srfw_canvas'); m.torus(Pc + r.u * 0.085, 0.142, 0.022, HATW, 'body', rot=(33, 0, 0), fuse=g4, mat='srfw_canvas')
    for sx in (1, -1):
        trouser(m, g4, r, sx, PJ, rr=(0.115, 0.098, 0.094), end=0.62 if sx > 0 else 0.42, mat='srfw_canvas', wr=0.013)
        nm = r.side(sx); an = r.an[sx]; m.tube([r.kn[sx].lerp(an, 0.3), an], [0.045, 0.04], SK, 'shin' + nm, fuse=g, mat=S1, n=8)
    m.pattern(g4, p_plaid([HATW, PJD], size=0.075, w=0.36))
    g5 = m.group('slip', voxel=0.013, tris=520); a = r.an[1]; q = lambda x, y, z: V((a.x, a.y, 0)) + Matrix.Rotation(rad(14), 3, 'Z') @ V((x, y, z))
    m.ell(q(0, -0.075, 0.062), (0.088, 0.175, 0.062), PINK, 'footL', rot=(0, 0, 14), fuse=g5, mat='srfw_canvas'); m.torus(q(0, 0.02, 0.1), 0.062, 0.03, light(PINK, 0.4), 'footL', fuse=g5, mat='srfw_canvas', n=12)
    for s_ in (1, -1):
        m.tube([q(s_ * 0.035, -0.13, 0.11), q(s_ * 0.055, -0.1, 0.2), q(s_ * (0.09 if s_ > 0 else 0.13), -0.08, 0.27 if s_ > 0 else 0.2)], [0.022, 0.03, 0.014], light(PINK, 0.25), 'footL', fuse=g5, mat='srfw_canvas', n=7); m.ball(q(s_ * 0.036, -0.21, 0.09), 0.012, VOID, 'footL', mat='srfw_canvas', sub=1)
    m.ball(q(0, -0.252, 0.068), 0.016, SALE, 'footL', mat='srfw_canvas', sub=1)
    a = r.an[-1]; q = lambda x, y, z: V((a.x, a.y, 0)) + Matrix.Rotation(rad(-14), 3, 'Z') @ V((x, y, z)); m.ell(q(0, 0.0, 0.055), (0.05, 0.065, 0.055), SK, 'footR', fuse=g, mat=S1); m.ell(q(0, -0.09, 0.04), (0.062, 0.1, 0.034), SK, 'footR', rot=(0, 0, -14), fuse=g, mat=S1)
    for i in range(4):
        m.cap(q(-0.042 + 0.03 * i, -0.16, 0.024), q(-0.05 + 0.034 * i, -0.225 + 0.006 * i, 0.018), 0.02, 0.015, SK, 'footR', fuse=g, mat=S1, n=6)
    # ---- wings: every bag it ever carried home
    bags = [(74, 0.92, 0.4, STICK, SALE, 'panel'), (45, 1.02, 0.44, HATW, C('#2f74d0'), 'stripe'), (15, 0.98, 0.42, C('#e2342c'), HATW, 'panel'), (-15, 0.8, 0.36, C('#33a65c'), HATW, 'stripe')]
    for sx in (1, -1):
        nm = r.side(sx); base = Q(0.88, 0.12, sx * 0.12); m.bone('wing' + nm, base, 'chest'); m.ell(base, (0.06, 0.05, 0.07), SK, 'chest', fuse='skin', mat=S1, sub=1)
        for i, (a, L, w, c1, c2, kd) in enumerate(bags):
            d = V((sx * math.cos(rad(a)), 0.38 + 0.1 * i, math.sin(rad(a)))).normalized(); bn = 'bag%s%d' % (nm, i); p0 = base + d * 0.13; m.bone(bn, p0, 'wing' + nm)
            cc = bags[(i + (2 if sx < 0 else 0)) % 4]
            m.tube([base, p0, p0 + d * L * 0.42 + V((0, 0.02, 0))], [0.032, 0.024, 0.008], SKD, bn, fuse=None, mat=S1, n=5, sub=1)
            P_ = carrier(m, p0 + V((0, 0.012 * i, 0)), d, (0.1 * sx, -1, 0.3), L * 0.78, w, cc[3], cc[4], bn, seed=i + (9 if sx < 0 else 1), kind=cc[5])
            if cc[5] == 'panel':
                for k in (1, -1):
                    nn = (P_(0.55, 0.64, k) - P_(0.45, 0.64, k)).cross(P_(0.5, 0.7, k) - P_(0.5, 0.58, k)).normalized(); c = P_(0.5, 0.64, k); nn = nn if nn.dot(c - P_(0.5, 0.64, 0)) > 0 else -nn
                    burst(m, c + nn * 0.012, nn, 0.1, cc[3], SALED, bn, k=8, th=0.01, up=d, mat='srfw_canvas')

    fan = lambda k, f=0.0: {**{'wing' + s_: R(0, 0, q_ * -14 * k) for s_, q_ in (('L', 1), ('R', -1))}, **{'bag%s%d' % (s_, i): R(6 * f * (i - 1), q_ * k * (-9 + 6 * i), 0) for s_, q_ in (('L', 1), ('R', -1)) for i in range(4)}}
    rus = lambda t, a=1.0, n_=1: {'bag%s%d' % (s_, i): R(a * 3 * sn(t * n_, 0.13 * i + 0.2 * (s_ == 'R')), a * 4 * sn(t * n_, 0.17 * i), 0) for s_ in 'LR' for i in range(4)}
    tw = lambda t, a, b_: bump(t, a, (a + b_) / 2, b_)
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': T(0, 0, -0.01 + 0.012 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(3 * sn(t * 2, 0.1), 0, 4 * sn(t)), 'head': R(-4 + 3 * sn(t * 2, 0.3), 18 * (seg(t, 0.2, 0.24) - seg(t, 0.45, 0.5)) - 14 * tw(t, 0.62, 0.8), 14 * sn(t)), 'jaw': R(8 + 8 * sn(t * 4), 0, 0), 'bob': R(6 * sn(t * 2), 8 * sn(t), 0),
        'armR': R(5 * sn(t, 0.2), 0, 0), 'foreR': R(-14 * tw(t, 0.5, 0.6) - 14 * tw(t, 0.6, 0.7), 0, 0), 'armL': R(-8 * tw(t, 0.1, 0.4), 0, 0), 'deal': R(4 * sn(t * 2), 10 * sn(t * 2, 0.2), 0)}, rus(t, 1, 2))), True)
    gait(m, dur=0.58, step=0.95, lift=0.16, stance=0.5, bob=0.05, crouch=0.05, sway=0.03, lean=10, roll=5, yaw=10, arm=30, fore=16, bend=8, head=0.9, toe=36, heel=14, armk=(0.35, 1.0), extra=lambda t: merge({'jaw': R(16 + 8 * sn(t * 2), 0, 0), 'bob': R(14 * sn(t * 2), 10 * sn(t), 0), 'deal': R(10 * sn(t * 2), 0, 0)}, fan(-0.6 + 0.9 * sn(t * 2)), rus(t, 1.4, 2)))
    WIND = {'body': T(0, 0.12, 0.0, -16, 0, -16), 'chest': R(-18, 0, -22), 'head': R(-4, 0, 34), 'jaw': R(40, 0, 0), 'armR': R(-130, 34, 0), 'foreR': R(-34, 0, 0), 'armL': R(20, -10, 0), '@L': T(0, -0.06, 0), **fan(1.6)}
    HIT = {'body': T(0, -0.3, -0.12, 14, 0, 18), 'chest': R(16, 0, 30), 'head': R(-26, 0, -34), 'jaw': R(10, 0, 0), 'armR': R(-44, -22, 0), 'foreR': R(18, 0, 0), 'armL': R(40, -16, 0), '@L': T(0, -0.36, 0), '@R': T(0, 0.04, 0, 26), **fan(-1.8, 1)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.48, HIT, 'I'), (0.62, {**HIT, 'armR': R(-10, -34, 0)}, 'o'), (1, {})])), False)
    m.clip('cast', 1.1, lambda t: legs(m, merge({'body': T(0, 0.04, 0.0, -14 + sn(t * 4), 0, 0), 'chest': R(-20, 0, 0), 'head': R(-8, 6 * sn(t * 4), 0), 'jaw': R(38 + 5 * sn(t * 4), 0, 0), 'armL': R(-92 + 4 * sn(t * 2), -8, 0), 'foreL': R(22, 0, 0), 'deal': R(10, 14 * sn(t * 4), 0), 'armR': R(-66, 30 + 4 * sn(t * 2), 0), 'foreR': R(-40, 0, 0)}, fan(1.2 + 0.5 * sn(t * 2)), rus(t, 1.6, 4))), True)       # behold the deal
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.12, -0.05, -12, 4, 14), 'chest': R(-14, 0, 12), 'head': R(-22, 16, 0), 'jaw': R(34, 0, 0), 'armR': R(-40, 26, 0), 'foreR': R(-60, 0, 0), 'armL': R(-20, -20, 0), 'bob': R(-40, 0, 0), '@R': T(0, 0.12, 0), **fan(-1.4)}, 'o'), (1, {})])), False)
    KN = {'body': T(0, -0.02, -(Pc.z - 0.36), 8, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-34, 0, 0), 'jaw': R(38, 0, 0), 'legL': R(-16, 0, 0), 'shinL': R(104, 0, 0), 'legR': R(-16, 0, 0), 'shinR': R(104, 0, 0), 'footL': R(30, 0, 0), 'footR': R(40, 0, 0), 'armL': R(-96, -10, 0), 'foreL': R(20, 0, 0), 'armR': R(-10, 10, 0), **fan(-0.5)}
    END = {'body': T(0, -0.08, -(Pc.z - 0.2), 58, 0, 6), 'chest': R(6, 0, 0), 'head': R(-22, 34, 0), 'jaw': R(20, 0, 0), 'legL': R(12, -10, 0), 'shinL': R(20, 0, 0), 'legR': R(16, 8, 0), 'shinR': R(16, 0, 0), 'footL': R(30, 0, 0), 'footR': R(40, 0, 0), 'armL': R(-128, -14, 0), 'foreL': R(40, 0, 0), 'armR': R(-60, 40, 0), 'foreR': R(-20, 0, 0), 'wingL': R(-20, 20, -10), 'wingR': R(-20, -20, 10), **{'bag%s%d' % (s_, i): R(-14 - 6 * i, q_ * (22 - 12 * i), 0) for s_, q_ in (('L', 1), ('R', -1)) for i in range(4)}}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.24, KN, 'I'), (0.48, {**KN, 'armL': R(-120, -10, 0), 'head': R(-44, 0, 0)}, 's'), (0.74, END, 'I'), (0.82, {**END, 'chest': R(3, 0, 0)}, 'o'), (1, END)]), False)          # reaches for it to the last


# ------------------------------------------------------------------ mon_shadow_shopper

@model('mon_shadow_shopper', tris=8600, size=2.0)
def mon_shadow_shopper(m):
    b(m)
    CL = C('#37296b'); CLD = C('#120d26'); RIM = C('#8a6ae8'); VOID = C('#07050d'); HAND = C('#5b46a8'); BSK = C('#c02a9a'); PAP = C('#cfe6f4'); CY = C('#6cf4ff')
    m.alias = {'srfw_leather': 'srfw_cloth', 'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_cloth', 'srfw_skin': 'srfw_cloth'}; m.cool = 0.02; m.hue = 0.08; m.ao = 0.5; M_ = 'srfw_cloth'
    B0, C0, H0 = V((0, 0.02, 0.98)), V((0, 0.0, 1.22)), V((0, -0.06, 1.56)); Hc = V((0, -0.12, 1.72))
    m.bone('body', B0); m.bone('chest', C0, 'body'); m.bone('head', H0, 'chest'); m.bone('tail1', (0, 0.06, 0.82), 'body'); m.bone('tail2', (0, 0.16, 0.52), 'tail1'); m.bone('tail3', (0, 0.32, 0.3), 'tail2')
    # ---- a coat with nobody in it, running out before it reaches the floor
    g = m.group('coat', voxel=0.017, tris=2300, smooth=3)
    m.ell((0, 0.02, 1.36), (0.27, 0.19, 0.2), CL, 'chest', fuse=g, mat=M_); m.cap((0, 0.02, 1.02), (0, 0.02, 1.32), 0.2, 0.2, CL, 'body', fuse=g, mat=M_); m.cap((0, -0.04, 1.44), Hc + V((0, 0.05, -0.08)), 0.13, 0.12, CL, 'chest', fuse=g, mat=M_)
    m.tube([(0, 0.02, 1.02), (0, 0.05, 0.8), (0.02, 0.14, 0.54), (-0.02, 0.3, 0.32), (0.05, 0.52, 0.26), (0.12, 0.7, 0.33)], [0.2, 0.225, 0.175, 0.11, 0.055, 0.012], CL, None, fuse=g, mat=M_, n=12, bones=['body', 'tail1', 'tail2', 'tail3', 'tail3', 'tail3'])
    m.sculpt(g, s_folds((0, 0.1, 0), 8, 0.03, 1.3, 0.5, seed=4)); m.sculpt(g, s_groove([(0.01, -0.3, 1.5), (0.03, -0.3, 1.2), (0.0, -0.3, 0.9), (0.03, -0.2, 0.7)], 0.016, 0.03))
    m.paint((0, 0.4, 0.3), (0.4, 0.5, 0.3), CLD, 0.7, group=g); m.paint((0, 0.05, 1.56), (0.36, 0.26, 0.12), RIM, 0.4, group=g)
    skirt(m, (0, 0.03, 1.08), (0.215, 0.2), (0.44, 0.4), 0.72, CL, 'body', n=30, rows=5, k=8, amp=0.045, rag=0.62, seed=11, wfn=lambda u, v: _tw(('body', 'tail1', 'tail2'), v * 1.6), tip=mix(CL, RIM, 0.65), off=(0, 0.12), back=0.5)
    skirt(m, (0, 0.0, 1.55), (0.12, 0.11), (0.40, 0.31), 0.32, mix(CL, RIM, 0.12), 'chest', n=26, rows=3, k=7, amp=0.02, rag=0.4, seed=5, tip=mix(CL, RIM, 0.55), bell=0.7, back=0.5)
    # ---- the hood, and what it is smiling about
    n_ = 20
    def hood(u, v):
        a = rad(-90 + 34 + 292 * u); w_ = 1 - v; k = math.sin(math.pi * u) ** 0.5
        # v = 0 at the rim of the opening, 1 at the back of the skull
        ang = v * 1.62; R_ = 0.262 * math.cos(ang * 0.93) + 0.0; y = -0.245 + 0.45 * math.sin(ang * 0.95)
        t = math.tau * u - math.pi / 2; x = R_ * math.cos(t) * (0.93 + 0.1 * v); z = R_ * math.sin(t) * (1.12 if math.sin(t) > 0 else 0.95)
        pk = 0.085 * max(0, math.sin(t)) ** 5 * (1 - v)
        return Hc + V((x, y - pk + 0.05 * (z < 0) * w_ + 0.17 * v ** 3, z + pk * 0.5 - 0.05 * v ** 2))
    m.sheet(hood, n_, 6, 0.03, CL, 'head', mat=M_, closed=True, back=0.16, flip=False, thr=60, vc=lambda u, v: mix(mix(CL, RIM, 0.75 * (1 - v * 3.2)) if v < 0.3 else CL, mix(CL, RIM, 0.35), v * 0.8))
    m.lathe([(0, 0), (0.24, 0.0), (0.2, 0.1), (0, 0.14)], VOID, 'head', base=Hc + V((0, -0.06, 0)), axis=(0, 1, 0), n=14, mat=M_, thr=180)
    for sx in (1, -1):
        e = Fr(Hc + V((sx * 0.092, -0.115, 0.05)), (0, -sx * 24, 0)); m.fin([e.p(x * sx, 0, z) for x, z in ((-0.066, -0.026), (-0.02, 0.012), (0.066, 0.05), (0.06, -0.005), (0.0, -0.036))], 0.03, CY, 'head', mat='glow')
    x = -0.158; k = 0                                                      # a barcode for a mouth. It scans as you
    for w_, gp in ((0.012, 0.01), (0.024, 0.012), (0.01, 0.008), (0.01, 0.014), (0.03, 0.01), (0.012, 0.01), (0.012, 0.012), (0.022, 0.01), (0.01, 0.008), (0.028, 0.012), (0.01, 0.01), (0.016, 0.0)):
        c = x + w_ / 2; q = (c / 0.158) ** 2; m.bx(Hc + V((c, -0.122 + 0.02 * q, -0.115 + 0.075 * q)), (w_, 0.016, 0.115 * (1 - 0.62 * q)), CY, 'head', mat='glow', bevel=0); x += w_ + gp
    # ---- sleeves to the knee and fingers past that
    for sx in (1, -1):
        nm = r_side(sx); sh = V((sx * 0.25, 0.0, 1.44)); el = sh + (V((sx * 0.2, -0.16, -0.22)) if sx > 0 else V((sx * 0.17, -0.06, -0.28))); wr = el + (V((sx * 0.06, -0.33, 0.06)) if sx > 0 else V((sx * 0.02, -0.17, -0.22)))
        m.bone('arm' + nm, sh, 'chest'); m.bone('fore' + nm, el, 'arm' + nm)
        g = 'coat'; m.tube([sh, sh.lerp(el, 0.5), el], [0.105, 0.09, 0.082], CL, 'arm' + nm, fuse=g, mat=M_, n=9); m.tube([el, el.lerp(wr, 0.6), wr], [0.082, 0.095, 0.115], CL, 'fore' + nm, fuse=g, mat=M_, n=9)
        d = (wr - el).normalized(); y = frame_zy(d, (0, 0, -1))
        m.sheet(lambda u, v, y=y, wr=wr, d=d, sx=sx: wr - d * 0.03 + y @ V(((0.115 + 0.03 * v) * math.cos(math.tau * u), (0.115 + 0.03 * v) * math.sin(math.tau * u), 0.06 * v + 0.0)) + V((0, 0, -0.26 * v * max(0, math.sin(math.tau * u)) ** 1.5 * (0.75 + 0.25 * math.sin(u * 40)))), 16, 3, 0.016, CL, 'fore' + nm, mat=M_, closed=True, back=0.3, flip=True, vc=lambda u, v: mix(CL, RIM, 0.75 * v ** 2))
        if sx > 0:
            hand3(m, wr + d * 0.1, d, (0, -0.2, -1), 0.1, HAND, 'foreL', 'hands', M_, thumb=1, curl=(0.25, 0.1, 0.15, 0.35), spread=0.9)
        else:
            hr = wr + d * 0.1; fist(m, hr, (0, 1, 0), d, 0.075, HAND, 'foreR', group='hands', mat=M_)
    m.group('hands', voxel=0.011, tris=760)
    # ---- a basket of things that used to be in the shop: lights, mostly
    b0 = hr + V((0, 0, 0.0)); m.bone('basket', b0, 'foreR'); ct = b0 + V((-0.02, 0, -0.33)); w0, l0, h0 = 0.2, 0.29, 0.2
    pt = lambda x, y, z: ct + V((x * w0 * (1 + 0.14 * z), y * l0 * (1 + 0.12 * z), z * h0 * 0.5))
    for z, r0 in ((1, 0.026), (0.1, 0.014), (-1, 0.02)):
        c_ = [pt(sx, sy, z) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]; wire(m, c_ + [c_[0]], r0, BSK if z < 1 else light(BSK, 0.2), 'basket', n=5, mat=M_)
    for i in range(6):
        t = -1 + 2 * i / 5
        for s_ in (1, -1):
            m.bx((pt(s_, t, 1) + pt(s_, t, -1)) * 0.5, (0.018, 0.05, h0), BSK, 'basket', rot=(0, s_ * 7, 0), mat=M_, bevel=0)
            if i < 5:
                m.bx((pt(t * 0.8 + 0.16, s_, 1) + pt(t * 0.8 + 0.16, s_, -1)) * 0.5, (0.045, 0.018, h0), BSK, 'basket', rot=(-s_ * 9, 0, 0), mat=M_, bevel=0)
    m.bx(ct - V((0, 0, h0 * 0.5)), (w0 * 1.7, l0 * 1.75, 0.02), dark(BSK, 0.5), 'basket', mat=M_, bevel=0)
    wire(m, [pt(0, -1, 1), pt(0, -0.75, 1) + V((0, 0, 0.16)), b0 + V((0, -0.08, 0.0)), b0 + V((0, 0.08, 0.0)), pt(0, 0.75, 1) + V((0, 0, 0.16)), pt(0, 1, 1)], 0.014, light(BSK, 0.3), 'basket', n=5, mat=M_)
    for i, (x, y, z, r_) in enumerate(((-0.4, -0.5, 0.35, 0.085), (0.35, -0.1, 0.5, 0.1), (-0.3, 0.5, 0.45, 0.09))):
        p = pt(x, y, z); m.lathe([(0, -r_), (r_ * 0.75, -r_ * 0.65), (r_, 0), (r_ * 0.72, r_ * 0.7), (r_ * 0.3, r_ * 1.15), (0, r_ * 1.2)], CY, 'basket', base=p, axis=(0.3 * (i - 1), 0.2, 1), n=9, mat='glow', thr=180); m.lathe([(r_ * 0.36, r_ * 0.95), (r_ * 0.36, r_ * 1.4), (0, r_ * 1.5)], C('#8d86a8'), 'basket', base=p, axis=(0.3 * (i - 1), 0.2, 1), n=7, mat=M_)
    # ---- and a receipt that never ends
    rp = [pt(0.3, 0.7, 1.0), pt(-0.4, 1.4, 1.9), pt(-1.4, 2.0, 1.2), pt(-0.9, 2.9, 0.1), pt(-1.8, 3.8, -0.5), pt(-1.2, 4.7, 0.4)]
    for i in range(3):
        m.bone('rc%d' % (i + 1), rp[i + 1], 'rc%d' % i if i else 'basket')
    m.sheet(lambda u, v: _curve(rp, v) + V(((u - 0.5) * 0.15, 0, 0.012 * math.sin(v * 30))), 2, 18, 0.008, PAP, None, mat=M_, back=0.85, thr=80, vc=lambda u, v: mix(PAP, C('#5a5a80'), 0.55 if int(v * 36) % 2 and 0.1 < v < 0.9 else 0.0), wfn=lambda u, v: _tw(('basket', 'rc1', 'rc2', 'rc3'), v * 3.6))

    wave = lambda t, k=1.0, n=1: {'tail1': R(3 * k * sn(t * n), 3 * k * sn(t * n, 0.2), 4 * k * sn(t * n)), 'tail2': R(6 * k * sn(t * n, -0.15), 0, 9 * k * sn(t * n, -0.15)), 'tail3': R(9 * k * sn(t * n, -0.3), 0, 16 * k * sn(t * n, -0.3)), 'rc1': R(7 * k * sn(t * n, -0.1), 0, 8 * k * sn(t * n, 0.1)), 'rc2': R(10 * k * sn(t * n, -0.25), 0, 10 * k * sn(t * n, -0.1)), 'rc3': R(14 * k * sn(t * n, -0.4), 0, 14 * k * sn(t * n, -0.25))}
    m.clip('idle', 3.0, lambda t: merge({'body': T(0.03 * sn(t), 0, 0.045 * sn(t, 0.1), 2 * sn(t), 3 * sn(t, 0.2), 0), 'chest': R(2 * sn(t, 0.2), 0, 4 * sn(t)), 'head': R(4 * sn(t, 0.3), 22 * (seg(t, 0.3, 0.42) - seg(t, 0.72, 0.86)), 10 * sn(t, 0.4)), 'armL': R(-6 * sn(t), 0, 5 * sn(t)), 'foreL': R(-10 * bump(t, 0.4, 0.6, 0.8), 0, 0), 'armR': R(3 * sn(t, 0.3), 0, 0), 'basket': R(6 * sn(t, 0.1), 5 * sn(t, 0.4), 0)}, wave(t)), True)
    m.clip('move', 0.9, lambda t: merge({'body': T(0, 0, 0.02 + 0.035 * sn(t), 20, 4 * sn(t), 0), 'chest': R(4, 0, 5 * sn(t)), 'head': R(-20 + 3 * sn(t, 0.2), 0, -4 * sn(t)), 'armL': R(-24 + 6 * sn(t), 0, 0), 'foreL': R(6, 0, 0), 'armR': R(10, 0, 0), 'basket': R(16 + 8 * sn(t, 0.2), 5 * sn(t), 0)}, {'tail1': R(10, 0, 0), 'tail2': R(14, 0, 0), 'tail3': R(8, 0, 0)}, wave(t, 1.3)), True)
    WIND = {'body': T(0, 0.14, 0.12, -16, 0, 18), 'chest': R(-14, 0, 22), 'head': R(-6, 0, -30), 'armL': R(-60, -40, 0), 'foreL': R(-50, 0, 0), 'armR': R(-20, 20, 0), 'basket': R(-20, 0, 0), 'tail1': R(16, 0, 0), 'tail2': R(20, 0, 0)}
    HIT = {'body': T(0, -0.38, -0.04, 24, 0, -20), 'chest': R(16, 0, -26), 'head': R(-30, 0, 34), 'armL': R(-10, 14, 0), 'foreL': R(34, 0, 0), 'armR': R(34, 16, 0), 'basket': R(40, 0, 0), 'tail1': R(-14, 0, 0), 'tail2': R(-20, 0, 0), 'tail3': R(-20, 0, 0), 'rc1': R(-20, 0, 0)}
    m.clip('attack', 0.62, lambda t: seq(t, [(0, {}), (0.3, WIND, 'o'), (0.48, HIT, 'I'), (0.62, {**HIT, 'armL': R(20, 24, 0)}, 'o'), (1, {})]), False)
    m.clip('cast', 1.2, lambda t: merge({'body': T(0, 0, 0.08 + 0.02 * sn(t * 2), -8, 0, 0), 'head': R(8, 5 * sn(t * 4), 0), 'armL': R(-36 + 4 * sn(t * 2), 0, 0), 'foreL': R(-14, 0, 6 * sn(t * 2)), 'armR': R(-50, 14, 0), 'foreR': R(-30, 0, 0), 'basket': R(70 + 8 * sn(t * 4), 6 * sn(t * 4, 0.2), 0)}, wave(t, 1.6, 2)), True)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.22, {'body': T(0.05, 0.16, 0.03, -18, 10, -20), 'head': R(-20, -24, 0), 'armL': R(-40, -30, 0), 'armR': R(-30, 30, 0), 'basket': R(-40, 0, 0), 'tail1': R(20, 0, 10), 'tail2': R(26, 0, 16), 'rc1': R(30, 0, 0)}, 'o'), (1, {})]), False)
    def dead(t):                                                           # lets go of the basket and drains into the floor; the hood goes last
        k = seg(t, 0.12, 0.72); j = seg(t, 0.05, 0.3)
        return {'body': P((0, 0.02 * k, -0.72 * k), (6 * k, 0, 120 * k * k), (1 + 0.5 * k, 1 + 0.5 * k, max(0.14, 1 - 0.86 * k))), 'chest': R(20 * k, 0, 0), 'head': P((0, 0.0, -0.05 * k), (-34 * j + 62 * k, 14 * k, 0), 1 - 0.35 * k), 'armL': R(-120 * j + 60 * k, -20 * j, 0), 'armR': R(-20 * j, 50 * k, 0), 'tail1': P((0, 0, 0.2 * k), (30 * k, 0, 0), max(0.3, 1 - 0.7 * k)), 'tail2': R(40 * k, 0, 0), 'tail3': R(20 * k, 0, 0), 'rc1': R(-20 * k, 0, 0)}
    m.clip('death', 1.25, dead, False)
