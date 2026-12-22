"""The two middle bosses of the Ember Warehouse, on the second-edition kit (monlib_d.py).

  boss_kindling_foreman  Skorch: the oil-drum fire the night crew warmed their hands at, promoted. He still wears the
                         drum, on braces, with a hi-vis vest, a white hat and a clipboard that is burning too.
  boss_pallet_colossus   The Pallet Colossus: everything the warehouse stacked too high, walking, with a furnace in it.

Flames, embers and hot iron use the 'fire' material (js/fire-mat.js): it glows as bright as its vertex paint, so a tongue
runs from white to red and a crowbar from black iron to white heat in one draw call.
"""
import functools
import math, random
from monlib import *
from monlib_d import *
from monlib_d import _eul, _sm

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
WHITEHOT, YEL, ORA, REDF, DEEP = C('#fff0b4'), C('#ffd04a'), C('#ff8a1c'), C('#f2470c'), C('#a81a06')
COAL, COALD, ASH = C('#3a332f'), C('#201b1a'), C('#8a8078')


def ramp(cols, u):
    u = max(0.0, min(0.9999, u)) * (len(cols) - 1); i = int(u); return mix(cols[i], cols[i + 1], u - i)


TONGUE = [C('#ffc030'), C('#ff9a1e'), C('#ff6a10'), REDF, DEEP]


def flame(m, base, d, L, r, bone, side=(1, 0, 0), curl=0.25, n=6, cols=TONGUE, flat=0.72, tip=None, st=6, waist=0.7):
    """One tongue of fire from base along d: L long, r wide, leaning toward `side` and back again. tip: a second bone that
    takes over toward the point."""
    base, d = V(base), V(d).normalized(); side = V(side); side = side - d * side.dot(d)
    side = side.normalized() if side.length > 1e-5 else d.orthogonal().normalized(); up = d.cross(side)
    vs, fs, vc, wl = [], [], [], []
    for i in range(st):
        u = i / st; rr = r * (waist + (1 - waist) * math.sin(min(1, u / 0.3) * math.pi / 2)) * (1 - _sm(0.22, 1.05, u) ** 0.8)
        o = base + d * (L * u) + side * (L * curl * (math.sin(u * 4.4) * 0.55 + u * u * 0.6))
        for k in range(n):
            a = math.tau * k / n; vs.append(o + side * (rr * math.cos(a)) + up * (rr * flat * math.sin(a))); vc.append(ramp(cols, u)); w = _sm(0.2, 0.7, u) if tip else 0; wl.append({bone: 1 - w, tip: w} if w > 0 else {bone: 1.0})
    vs.append(base + d * L + side * (L * curl * (math.sin(4.4) * 0.55 + 0.6))); vc.append(cols[-1]); wl.append({tip or bone: 1.0})
    for i in range(st - 1):
        for k in range(n):
            k2 = (k + 1) % n; fs.append([i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k])
    for k in range(n):
        fs.append([(st - 1) * n + k, (st - 1) * n + (k + 1) % n, len(vs) - 1])
    fs.append(list(range(n))[::-1])
    pc = push(m, vs, fs, ORA, bone, 'fire', 180, w=wl); pc['vc'] = vc
    return pc


def hot(pc, fn):
    """Paint a ready piece (or pieces) with fn(world point) -> colour per vertex; drops its face colours."""
    for q in (pc if isinstance(pc, list) else [pc]):
        q['vc'] = [fn(v) for v in q['v']]; q.pop('fc', None)
    return pc


def fbox(m, c, size, col, bone, rot=None, bevel=0.01):
    return rbox(m, c, size, col, bone, rot=rot, bevel=bevel, mat='fire')


def lump(m, c, r, col, bone, seed=0, rot=None, mat='srfw_bark', sub=2, rough=0.16, cut=0.86, thr=30, glow=None):
    """A lump of charcoal: an icosphere knocked flat on a few sides. glow: paint its lower or cracked verts (needs mat 'fire')."""
    r = r if isinstance(r, (tuple, list)) else (r, r, r); R = _rot(rot); c = V(c); rnd = random.Random(seed * 7 + 3)
    cuts = [Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized() for _ in range(7)]
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0); vs = []
    for v in bm.verts:
        q = v.co * (1 + rough * noise.noise(v.co * 1.9 + Vector((seed * 3.1, 0, seed))))
        for h in cuts:
            e = q.dot(h) - cut * 0.88
            if e > 0:
                q = q - h * e * 0.92
        vs.append(c + R @ Vector((q.x * r[0], q.y * r[1], q.z * r[2])))
    bm.verts.index_update(); fs = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return push(m, vs, fs, col, bone, mat, thr)


def _rot(rot):
    return Matrix.Identity(3) if rot is None else rot.to_3x3() if isinstance(rot, Matrix) else Euler([rad(a) for a in rot], 'XYZ').to_matrix()


def flicker(m, bones, rate=2.4, amp=1.0, skip=('death',)):
    """Tongues breathe and lean in every clip, whole cycles a clip so that loops close. bones: name -> strength."""
    for ci, (cn, (dur, _, _)) in enumerate(list(m.clips.items())):
        if cn in skip:
            continue
        k = max(1, round(dur * rate))

        def fn(t, k=k):
            out = {}
            for i, (b, a) in enumerate(bones.items()):
                a = a * amp; ph = (i * 0.381) % 1; kk = k + (i % 3 == 1)
                z = sn(kk * t, ph); y = sn((kk + 1) * t, ph * 1.7)
                out[b] = P(rot=(7 * a * y, 9 * a * sn(kk * t, ph + 0.3), 0), s=(1 - 0.08 * a * z, 1 - 0.08 * a * z, 1 + 0.2 * a * z + 0.09 * a * y))
            return out
        m.layer(cn, fn)


# ------------------------------------------------------------------ boss_kindling_foreman

@model('boss_kindling_foreman', tris=27500, size=4.2)
def boss_kindling_foreman(m):
    LIME, LIMED = C('#b7d62a'), C('#6f8a1c'); SILV = C('#d9dfe2'); WHT = C('#f1ece0'); TEAL = C('#1f7f8a'); TEALD = C('#125059'); RED = C('#c9281e'); REDD = C('#7c1512')
    TAN = C('#c08a48'); TAND = C('#7e5526'); BOOT = C('#8a5a32'); STL = C('#a9b0b6'); BLK = C('#1b191c'); PAP = C('#efe6cd'); WOODC = C('#6b4a30')
    BK, PW, CL = 'srfw_bark', 'srfw_paint_worn', 'srfw_cloth'
    d_style(m, {'matte': CL}, low=0.25, dirt=C('#1d1512'))
    rnd = random.Random(4)

    # ---- bones
    HF = Fr((0, -0.26, 3.44), (-9, 0, 0)); HT = Fr(HF.p(0, 0.05, 0.36), HF.r((-7, 5, 0)))
    SH = {1: V((1.0, 0.0, 2.78)), -1: V((-1.0, 0.0, 2.78))}; EL = {1: V((1.52, -0.12, 2.12)), -1: V((-1.56, 0.06, 2.1))}; HA = {1: V((1.12, -0.92, 2.0)), -1: V((-1.5, -0.82, 1.92))}
    m.bone('body', (0, 0.02, 1.3)); m.bone('chest', (0, 0.02, 2.05), 'body'); m.bone('head', (0, -0.14, 3.1), 'chest'); m.bone('hat', HT.o, 'head'); m.bone('core', HF.p(0, 0, -0.35), 'head')
    m.bone('jaw', HF.p(0, -0.05, -0.16), 'head'); m.bone('eyes', HF.p(0, -0.33, 0.07), 'head'); m.bone('brows', HF.p(0, -0.36, 0.2), 'head'); m.bone('tash', HF.p(0, -0.4, -0.08), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
        m.bone('leg' + L, (0.33 * s, 0.05, 1.12), 'body'); m.bone('shin' + L, (0.42 * s, -0.1, 0.76), 'leg' + L); m.bone('foot' + L, (0.44 * s, 0.06, 0.36), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)
    m.bone('bar', HA[-1], 'handR'); m.bone('clip', HA[1], 'handL')
    FL = {}

    def fb(name, at, parent, a=1.0):
        m.bone(name, at, parent); FL[name] = a; return name

    # ---- boots, full to the brim
    for s, L in ((1, 'L'), (-1, 'R')):
        o = V((0.46 * s, 0, 0)); b = 'foot' + L; f = Fr(o, (0, 0, 9 * s))
        plate(m, Fr(f.o, f.r((-90, 0, 0))), [(0.21, 0.42), (0.17, 0.12), (0.25, -0.2), (0.27, -0.42), (0.18, -0.62), (0, -0.7), (-0.18, -0.62), (-0.27, -0.42), (-0.25, -0.2), (-0.17, 0.12), (-0.21, 0.42), (-0.12, 0.5), (0.12, 0.5)], 0.12, BLK, b, 0.03, mat=CL)
        m.ell(f.p(0, 0.26, 0.24), (0.22, 0.22, 0.2), BOOT, b, rot=f.R, fuse=None, sub=2)
        m.ell(f.p(0, -0.24, 0.24), (0.25, 0.37, 0.2), BOOT, b, rot=f.R, fuse=None, sub=2)
        rings(m, f.p(0, 0.1, 0.1), Z, [(0.27, 0), (0.29, 0.12), (0.26, 0.3), (0.27, 0.46), (0.33, 0.52), (0.33, 0.6), (0.27, 0.6), (0.24, 0.5), (0, 0.48)], [BOOT, BOOT, BOOT, TAND, TAN, TAND, ORA, ORA], BOOT, b, n=14, mat=CL, thr=60)
        rings(m, f.p(0, -0.26, 0.24), f.d(0, -1, 0.12), [(0.265, 0.02), (0.262, 0.14), (0.225, 0.27), (0.13, 0.36), (0, 0.39)], None, STL, b, n=12, mat=PW, x=f.d(1, 0, 0), sq=0.82, thr=60)
        for k in range(3):
            rbox(m, f.p(0, -0.2 + 0.07 * k, 0.42 + 0.065 * k), (0.3, 0.045, 0.035), WHT, b, rot=f.r((-35, 0, (-12, 12)[k % 2])), bevel=0.01, mat=CL)
        hot(rings(m, f.p(0, 0.1, 0.52), Z, [(0.2, 0), (0.25, 0.08), (0.2, 0.26), (0.16, 0.42)], None, ORA, 'shin' + L, n=9, mat='fire', thr=180), lambda v: ramp([YEL, ORA, ORA], (v.z - 0.5) / 0.45))
        hot(m.cap((0.40 * s, 0.0, 0.8), (0.33 * s, 0.05, 1.15), 0.17, 0.24, ORA, 'leg' + L, fuse=None, mat='fire', n=9), lambda v: ramp([ORA, YEL], (v.z - 0.8) / 0.4))
        for k in range(5):
            a = math.tau * (k + 0.2) / 5; dr = f.d(math.sin(a), -math.cos(a), 0); n_ = 'bf%s%d' % (L, k % 2) if k > 1 else fb('bf%s%d' % (L, k), f.p(0, 0.1, 0.55), b, 0.8)
            flame(m, f.p(0, 0.1, 0.55) + dr * 0.22, dr * 0.55 + Z, (0.5, 0.66, 0.42)[k % 3], 0.13, n_, side=dr, curl=0.2)

    # ---- the drum: he is still in it, on braces
    def dent(v):
        a = math.atan2(v.x, -v.y); k = 1 - 0.07 * math.exp(-((a - 0.9) ** 2) / 0.12 - (v.z - 1.62) ** 2 / 0.03) - 0.05 * math.exp(-((a + 1.7) ** 2) / 0.1 - (v.z - 1.3) ** 2 / 0.03) + 0.012 * noise.noise(v * 2.3)
        return Vector((v.x * k, v.y * k, v.z + 0.02 * math.sin(3 * a) * _sm(1.8, 2.0, v.z)))
    prof = [(0.0, 0.02), (0.64, 0.0), (0.71, 0.0), (0.715, 0.05), (0.68, 0.08), (0.69, 0.32), (0.74, 0.35), (0.74, 0.40), (0.69, 0.43), (0.69, 0.68), (0.74, 0.71), (0.74, 0.76), (0.69, 0.79), (0.68, 0.98), (0.73, 1.0), (0.73, 1.06), (0.66, 1.07), (0.63, 0.94), (0.0, 0.9)]
    dc = [BLK, BLK, TEALD, TEALD, TEAL, TEAL, STL, TEAL, TEAL, STL, TEAL, STL, TEAL, TEALD, STL, STL, BLK, BLK]
    pc = rings(m, (0, 0.02, 0.96), Z, prof, dc, TEAL, 'body', n=30, mat=PW, thr=40)
    pc['v'] = [dent(v) for v in pc['v']]
    for q in range(2):                                                       # soot over the rim, burnt paint below
        for i, f in enumerate(pc['f']):
            z = sum(pc['v'][k].z for k in f) / len(f); a = math.atan2(pc['v'][f[0]].x, pc['v'][f[0]].y)
            if pc['fc'][i] in (TEAL, TEALD):
                pc['fc'][i] = mix(pc['fc'][i], BLK if z > 1.7 else C('#6d3a1e'), min(0.85, max(0, 0.5 * _sm(1.6, 1.98, z + 0.12 * math.sin(3 * a) + 0.08 * math.sin(7 * a)) + 0.35 * _sm(1.2, 1.0, z + 0.06 * math.sin(5 * a)))))
    for row, (z, n, hw, hh) in enumerate(((1.17, 11, 0.085, 0.085), (1.86, 9, 0.07, 0.04))):      # vents punched with a crowbar
        for k in range(n):
            a = math.tau * (k + 0.5) / n
            if row and abs(math.sin(a / 2)) < 0.35:
                continue
            f = Fr((0.69 * math.sin(a), 0.02 - 0.69 * math.cos(a), z), (0, 0, math.degrees(a))); pts = [(-hw, -hh), (hw, -hh), (0, hh * 1.3)] if row == 0 else [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
            plate(m, f, [(x * 1.45, (y + 0.0) * 1.45) for x, y in pts], 0.028, BLK, 'body', 0.012, mat=PW); q = plate(m, Fr(f.p(0, -0.012, 0), f.R), pts, 0.03, YEL, 'body', 0.008, mat='fire'); hot(q, lambda v, z=z: ramp([YEL, ORA], (v.z - z + 0.08) / 0.2))
    sf = Fr((0.0, -0.71, 1.5), (-3, 3, 0)); m.bone('sign', sf.p(0, 0, 0.2), 'body')                                   # the sign every site has
    plate(m, sf, [(-0.36, -0.2), (0.36, -0.2), (0.36, 0.2), (-0.36, 0.2)], 0.035, WHT, 'sign', 0.01, mat=CL); plate(m, Fr(sf.p(-0.22, -0.034, 0.02), sf.R), [(-0.1, -0.13), (0.1, -0.13), (0.1, 0.13), (-0.1, 0.13)], 0.012, BLK, 'sign', 0.004, mat=PW)
    txt(m, Fr(sf.p(-0.22, 0, -0.075), sf.R), '0', 0.2, YEL, 'sign', mat='fire', lift=0.052, th=0.036); txt(m, Fr(sf.p(0.11, 0, 0.03), sf.R), 'DAYS', 0.11, RED, 'sign', mat=CL, lift=0.041, w=0.36, th=0.026); txt(m, Fr(sf.p(0.11, 0, -0.13), sf.R), 'NO FIRE', 0.1, BLK, 'sign', mat=CL, lift=0.041, w=0.38, th=0.02)
    dangle(m, ['sign'], sf.p(0, 0, -0.2), freq=1.6, damp=0.14, hang=0.9, lim=22)
    # fire at the waist
    hot(rings(m, (0, 0.02, 1.82), Z, [(0.6, 0), (0.62, 0.1), (0.5, 0.3), (0.52, 0.5)], None, YEL, 'chest', n=14, mat='fire', thr=180), lambda v: ramp([WHITEHOT, YEL, ORA], (v.z - 1.8) / 0.5))
    for k in range(12):
        a = math.tau * (k + 0.5) / 12; dr = V((math.sin(a), -math.cos(a), 0)); front = -dr.y; n_ = 'rf%d' % (k // 2) if k % 2 else fb('rf%d' % (k // 2), dr * 0.5 + V((0, 0.02, 1.9)), 'body', 0.9)
        flame(m, dr * 0.55 + V((0, 0.02, 1.88)), dr * (0.5 if front < 0.5 else 0.75) + Z, (0.78, 0.5, 0.95, 0.62)[k % 4] * (0.66 if front > 0.5 else 1.15), 0.19, n_, side=dr, curl=0.24)

    # ---- chest: fire packed with charcoal
    hot(rings(m, (0, 0.02, 2.05), Z, [(0.42, 0), (0.62, 0.15), (0.8, 0.5), (0.8, 0.78), (0.5, 1.0), (0.2, 1.14)], None, ORA, 'chest', n=16, mat='fire', sq=0.62, thr=180), lambda v: ramp([YEL, YEL, ORA, ORA], (v.z - 2.05) / 1.0))
    for k, (x, z, rx, rz) in enumerate(((0.215, 2.84, 0.225, 0.185), (-0.215, 2.82, 0.225, 0.2), (0.17, 2.5, 0.175, 0.145), (-0.18, 2.49, 0.185, 0.14), (0.13, 2.24, 0.135, 0.105), (-0.15, 2.23, 0.15, 0.11))):
        y = -0.5 + 0.12 * _sm(2.55, 2.2, z) + 0.08 * _sm(2.7, 3.0, z); lump(m, (x, y, z), (rx, 0.17, rz), COAL, 'chest', seed=k + 1, rot=(-10, 0, 8 * (-1) ** k), sub=2, cut=0.72)
    # braces
    for s in (1, -1):
        m.tube([(0.44 * s, -0.6, 1.97), (0.4 * s, -0.56, 2.3), (0.37 * s, -0.63, 2.62), (0.42 * s, -0.5, 2.98)], [0.062] * 4, RED, 'chest', fuse=None, mat=CL, n=4, sub=3)
        rbox(m, (0.44 * s, -0.66, 1.96), (0.17, 0.05, 0.2), STL, 'body', rot=(-5, 0, 20 * s), bevel=0.02, mat=PW)
    # the vest
    PR = [(0.62, 0.50, 1.96), (0.72, 0.54, 2.12), (0.84, 0.58, 2.3), (0.95, 0.62, 2.5), (1.02, 0.64, 2.7), (0.98, 0.58, 2.88), (0.78, 0.46, 3.02), (0.5, 0.32, 3.08)]
    A0, A1, NA = 27, 333, 34
    g = []
    for i in range(NA + 1):
        a = rad(A0 + (A1 - A0) * i / NA); row = []
        for j, (rx, ry, z) in enumerate(PR):
            w = 1 + 0.03 * math.sin(a * 6 + j) * (1 - j / 7)
            q = V((rx * w * math.sin(a), 0.02 - ry * w * math.cos(a), z))
            if j == 0:
                q.z += (0.0, 0.15, -0.05, 0.2, 0.04, -0.08, 0.12)[i % 7]; q.x *= 1.04; q.y *= 1.06
            row.append(q)
        g.append(row)

    def vs_(a, j, off=0.0):                                                  # a point on the vest: a in degrees, j a row (fractions welcome)
        u = max(0.0, min(NA - 1e-6, (a - A0) / (A1 - A0) * NA)); i = int(u); w = max(0.0, min(6.999, j)); q = int(w)
        p = g[i][q].lerp(g[i + 1][q], u - i).lerp(g[i][q + 1].lerp(g[i + 1][q + 1], u - i), w - q); n = V((math.sin(rad(a)), -math.cos(rad(a)), 0.25 + 0.5 * (j > 5))).normalized(); return p + n * off

    CHAR = C('#1a1412')

    def scorch(a, j):
        b = 0.5 + 0.5 * noise.noise(Vector((a * 0.045, j * 0.8, 3.3))); hole = max(math.exp(-((a - 100) / 16) ** 2 - ((j - 3.4) / 0.9) ** 2), math.exp(-((a - 235) / 20) ** 2 - ((j - 4.6) / 0.8) ** 2))
        return max(0, min(0.97, _sm(2.2, 0.4, j + 2.2 * (b - 0.5)) + 1.2 * hole))
    sheet(m, g, 0.05, LIME, 'chest', mat=CL, colf=lambda i, j: mix(LIME if (i + j) % 2 else dark(LIME, 0.93), CHAR, scorch(A0 + (A1 - A0) * (i + 0.5) / NA, j + 0.5)), hem=BLK)
    tape = lambda pts, wfn: sheet(m, [[vs_(*wfn(p, -1), 0.034), vs_(*wfn(p, 1), 0.034)] for p in pts], 0.03, SILV, 'chest', mat=CL, colf=lambda i, j: mix(SILV, CHAR, 0.9 * scorch(*pts[i])), hem=ORAV)
    ORAV = C('#e4601c')
    tape([(A0 + 2 + (A1 - A0 - 4) * k / 26, 3.0) for k in range(27)], lambda p, s: (p[0], p[1] + 0.42 * s))
    for a in (47, 313, 152, 208):
        tape([(a, 1.0 + 5.4 * k / 9) for k in range(10)], lambda p, s: (p[0] + 5.2 * s * (1 + 0.12 * max(0, p[1] - 4)), p[1]))
    for a, j, r, sd in ((74, 4.3, 0.15, 1), (250, 4.7, 0.17, 2), (128, 2.0, 0.12, 3)):     # holes, still smouldering at the edge
        for off, k_, c_, mt in ((0.030, 1.28, ORA, 'fire'), (0.036, 1.0, C('#0f0b0a'), CL)):
            rr = [(r * k_ * (1 + 0.28 * math.sin(q * 2.3 + sd) + 0.16 * math.sin(q * 5.1 + sd * 2))) for q in range(10)]; c0 = vs_(a, j, off + 0.01); ps = [c0]
            for q in range(10):
                w = math.tau * q / 10; ps.append(vs_(a + math.degrees(rr[q] * math.cos(w) / 0.8), j + rr[q] * math.sin(w) / 0.19, off))
            n = c0 - V((0, 0, c0.z)); fs = [[0, 1 + q, 1 + (q + 1) % 10] for q in range(10)]; v0 = (ps[1] - ps[0]).cross(ps[2] - ps[0])
            push(m, ps, fs if v0.dot(n) > 0 else [x[::-1] for x in fs], c_, 'chest', mt, 180)
    bk = Fr((0, 0.695, 2.77), (10, 0, 180)); plate(m, bk, [(-0.5, -0.13), (0.5, -0.13), (0.5, 0.15), (-0.5, 0.15)], 0.025, BLK, 'chest', 0.008, mat=CL); txt(m, Fr(bk.p(0, 0, -0.08), bk.R), 'FOREMAN', 0.17, WHT, 'chest', mat=CL, lift=0.03, w=0.88, th=0.036)
    nt = Fr((0.62, -0.55, 2.86), (-20, 0, 34)); plate(m, nt, [(-0.16, -0.09), (0.16, -0.09), (0.16, 0.09), (-0.16, 0.09)], 0.025, WHT, 'chest', 0.006, mat=CL); plate(m, Fr(nt.p(0, -0.022, 0.055), nt.R), [(-0.16, -0.035), (0.16, -0.035), (0.16, 0.035), (-0.16, 0.035)], 0.008, RED, 'chest', 0.002, mat=CL); txt(m, Fr(nt.p(0, 0, -0.07), nt.R), 'HOT', 0.075, BLK, 'chest', mat=CL, lift=0.03, th=0.018)
    m.bone('whis', (-0.26, -0.68, 2.72), 'chest'); m.tube([(-0.34, -0.5, 3.0), (-0.3, -0.68, 2.86), (-0.26, -0.7, 2.62)], [0.014] * 3, REDD, 'whis', fuse=None, mat=CL, n=4, sub=2); rings(m, (-0.31, -0.72, 2.55), X, [(0, 0), (0.07, 0.0), (0.07, 0.1), (0, 0.1)], None, STL, 'whis', n=10, mat=PW); rbox(m, (-0.18, -0.72, 2.59), (0.12, 0.07, 0.05), STL, 'whis', bevel=0.012, mat=PW)
    dangle(m, ['whis'], (-0.26, -0.7, 2.5), freq=1.5, damp=0.12, hang=0.9, lim=45)

    # ---- arms: kindling, wired up, burning from the inside; work gloves
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0 = SH[s], EL[s], HA[s]; d1 = (E0 - S0).normalized(); d2 = (H0 - E0).normalized()
        for k, (o, r) in enumerate((((0, 0, 0.05), (0.33, 0.33, 0.27)), ((0.18, -0.1, -0.12), (0.2, 0.22, 0.2)), ((0.05, 0.17, -0.1), (0.21, 0.2, 0.2)))):
            lump(m, S0 + V((o[0] * s, o[1], o[2])), r, COAL, 'arm' + L, seed=20 + 5 * k + s, rot=(0, 25 * s, 0))
        hot(m.cap(S0, E0, 0.2, 0.17, ORA, 'arm' + L, fuse=None, mat='fire', n=9), lambda v: ORA)
        hot(m.cap(E0, H0, 0.19, 0.15, ORA, 'fore' + L, fuse=None, mat='fire', n=9), lambda v, H0=H0: ramp([YEL, ORA], (v - H0).length / 0.8))
        m.ell(E0, 0.2, COAL, 'fore' + L, fuse=None, mat=BK, sub=2)
        for (a, b, bn, R0, R1, n) in ((S0 + d1 * 0.12, E0 + d1 * 0.02, 'arm' + L, 0.19, 0.17, 6), (E0 - d2 * 0.12, H0 - d2 * 0.1, 'fore' + L, 0.24, 0.17, 8)):
            B = basis(b - a, X); Ln = (b - a).length
            for k in range(n):
                q = math.tau * (k + 0.3) / n; e0, e1 = rnd.uniform(-0.16, 0.02), rnd.uniform(-0.03, 0.09); r_ = lambda R, w: B @ Vector((R * math.cos(q + w), R * math.sin(q + w), 0)); w = rnd.uniform(-0.25, 0.25)
                p0 = a + r_(R0 * 1.08, 0) + B @ Vector((0, 0, e0)); p1 = b + r_(R1, w) + B @ Vector((0, 0, e1)); th = rnd.uniform(0.055, 0.085)
                pc = beam(m, p0, p1, th * 1.35, th, WOODC, bn, side=tuple(r_(1, 1.57)), bevel=0.018, mat=BK, w1=rnd.uniform(0.7, 1.0), seg=0.3); hh = p1
                hot(pc, lambda v, hh=hh, p0=p0, c=mix(C('#8a5a34'), COAL, rnd.random() * 0.7): mix(COALD, c, _sm(0.05, 0.4, min((v - hh).length, (v - p0).length))))
                if k % 3 == 0:
                    fbox(m, p0, (th * 1.2, th * 1.0, 0.035), ORA, bn, rot=basis(p1 - p0, tuple(r_(1, 1.57))), bevel=0.01)
            for u in ((0.22, 0.8) if n == 8 else (0.62,)):
                R = R0 + (R1 - R0) * u; m.torus(a.lerp(b, u), R + 0.05, 0.022, STL, bn, rot=B, n=12, m=4, mat=PW)
        # gauntlet glove
        rings(m, H0 - d2 * 0.24, d2, [(0.2, 0), (0.27, 0.0), (0.27, 0.05), (0.2, 0.17), (0.17, 0.2)], [RED, RED, TAN, TAN], TAN, 'hand' + L, n=12, mat=CL)
        for k in range(3):
            q = math.tau * k / 3 + s; dr = basis(d2) @ Vector((math.cos(q), math.sin(q), 0)); flame(m, S0 + V((0.1 * s, 0.06, 0.12)) + dr * 0.08, V((0.35 * s, 0.25, 1)) + dr * 0.4, (0.6, 0.45, 0.52)[k], 0.13, fb('sf%s%d' % (L, k), S0 + V((0.1 * s, 0.06, 0.15)), 'arm' + L), side=V((s, 0.4, 0)), curl=0.25)
        flame(m, E0 + V((0.04 * s, 0.1, 0.02)), V((0.4 * s, 0.7, 0.8)), 0.42, 0.1, fb('ef' + L, E0, 'fore' + L), side=V((0, 0, 1)), curl=0.25)

    # ---- crowbar, white hot at the business end
    h = HA[-1]; ax = V((-0.13, -0.42, 1.0)).normalized(); pr = ax.cross(X).normalized(); B0, B1 = h - ax * 0.62, h + ax * 1.45      # pr points forward
    fw = V((-0.75, -0.8, -0.25)); fw = (fw - ax * fw.dot(ax)).normalized(); wd = ax.cross(fw)
    IRN = C('#2c2a30'); heat = lambda v: ramp([IRN, IRN, C('#5a1c12'), DEEP, REDF, C('#ff6410'), C('#ff8a1c'), C('#ffb42c'), YEL], ((v - B0).dot(ax) - 0.4) / 1.95)
    path = [B0, h, h + ax * 0.7, B1, B1 + ax * 0.24 + fw * 0.05, B1 + ax * 0.38 + fw * 0.25, B1 + ax * 0.3 + fw * 0.5]
    hot(m.tube(path, [0.07, 0.07, 0.07, 0.072, 0.075, 0.072, 0.07], IRN, 'bar', fuse=None, mat='fire', n=6, sub=4, thr=40), heat)
    for s in (1, -1):                                                        # the split claw
        c0 = path[-1]; dd = (fw * 0.85 - ax * 0.55).normalized(); hot(beam(m, c0 - dd * 0.06 + wd * 0.035 * s, c0 + dd * 0.26 + wd * 0.075 * s, 0.085, 0.07, YEL, 'bar', side=wd, bevel=0.02, mat='fire', w1=0.35, seg=0.12), lambda v, c0=c0, dd=dd: ramp([C('#ffd060'), WHITEHOT], (v - c0).dot(dd) / 0.4))
    hot(beam(m, B0 + ax * 0.04, B0 - ax * 0.2 + fw * 0.05, 0.17, 0.06, IRN, 'bar', side=wd, bevel=0.02, mat='fire', w1=0.8), lambda v: IRN)
    for k in range(3):
        flame(m, B1 + ax * (0.22 - 0.3 * k) + V((0, 0.06, 0)), V((0, 0.7, 1)), (0.42, 0.3, 0.22)[k], 0.08 - 0.012 * k, fb('cf0', B1, 'bar', 0.9) if k == 0 else 'cf0', side=V(((-1) ** k, 0.5, 0)), curl=0.3, cols=[WHITEHOT, YEL, ORA, REDF])
    G = basis(ax, tuple(-fw)); rbox(m, h, (0.27, 0.26, 0.4), TAN, 'handR', rot=G, bevel=0.07, mat=CL, seg=0.2)
    for k in range(4):
        o = h + ax * (0.15 - 0.1 * k); m.cap(o + wd * -0.13 + fw * 0.12, o + wd * 0.12 + fw * 0.15, 0.062, 0.058, TAN, 'handR', fuse=None, mat=CL, n=7)
    m.cap(h - fw * 0.05 + wd * 0.1 + ax * 0.12, h + fw * 0.13 + wd * 0.13 + ax * 0.26, 0.065, 0.055, TAND, 'handR', fuse=None, mat=CL, n=7)

    # ---- the clipboard: three ticks, one fire
    KF = Fr(HA[1] + V((-0.2, -0.16, 0.2)), (-128, 0, 0)); KF = Fr(HA[1] + V((-0.22, -0.2, 0.16)), Matrix.Rotation(rad(-14), 3, 'Y') @ Euler((rad(38), 0, rad(180)), 'XYZ').to_matrix())
    # local -y of KF looks back up at him; x runs along the board, z up the page
    bd = [(-0.4, -0.52), (0.4, -0.52), (0.4, 0.3), (0.31, 0.44), (0.2, 0.36), (0.06, 0.52), (-0.1, 0.42), (-0.24, 0.55), (-0.4, 0.38)]
    pc = plate(m, KF, bd, 0.045, C('#8a5a30'), 'clip', 0.014, mat=CL)
    pp = [(-0.33, -0.47), (0.33, -0.47), (0.33, 0.2), (0.24, 0.33), (0.13, 0.24), (0.02, 0.38), (-0.12, 0.3), (-0.22, 0.4), (-0.33, 0.24)]
    f2 = Fr(KF.p(0, -0.045, 0), KF.R); plate(m, f2, pp, 0.022, PAP, 'clip', 0.006, mat=CL)
    flat(m, f2, [([(x0, 0.16), (x1, 0.12), (x1, 0.3), (x0, 0.34)], C('#4a2c18')) for x0, x1 in ((-0.32, -0.16), (-0.02, 0.1), (0.2, 0.32))], BLK, 'clip', CL, 0.026)
    for k in range(4):
        z = 0.05 - 0.125 * k; flat(m, f2, [[(-0.28, z), (-0.2, z), (-0.2, z + 0.075), (-0.28, z + 0.075)], [(-0.13, z + 0.02), (0.28 - 0.08 * (k % 2), z + 0.02), (0.28 - 0.08 * (k % 2), z + 0.05), (-0.13, z + 0.05)]], BLK, 'clip', CL, 0.026)
        flat(m, f2, [[(-0.29, z + 0.05), (-0.24, z), (-0.16, z + 0.12), (-0.24, z + 0.045)]], RED, 'clip', CL, 0.032)
    rbox(m, f2.p(0, -0.05, -0.46), (0.36, 0.07, 0.13), STL, 'clip', rot=KF.R, bevel=0.02, mat=PW)
    txt(m, Fr(KF.p(0, 0, -0.05), KF.r((0, 0, 180))), 'SAFETY', 0.15, WHT, 'clip', mat=CL, lift=0.006, w=0.66, th=0.034); txt(m, Fr(KF.p(0, 0, -0.27), KF.r((0, 0, 180))), 'FIRST', 0.15, C('#ffd23a'), 'clip', mat=CL, lift=0.006, w=0.5, th=0.034)
    for k, (x, z) in enumerate(((-0.3, 0.4), (-0.1, 0.4), (0.08, 0.44), (0.3, 0.34), (0.37, 0.12))):
        o = KF.p(x, -0.03, z); flame(m, o - Z * 0.04, KF.d(0, 0, 0.6) + Z * 0.8, (0.44, 0.32, 0.52, 0.36, 0.24)[k], 0.09, fb('pf%d' % k, o, 'clip', 1.1) if k < 2 else 'pf%d' % (k % 2), side=X, curl=0.28 * (-1) ** k, cols=[YEL, ORA, REDF, DEEP])
    H = HA[1]; hb = Fr(H, KF.R); m.ell(H + V((-0.02, 0.02, 0.02)), (0.2, 0.2, 0.16), TAN, 'handL', fuse=None, mat=CL)
    for k in range(4):
        o = KF.p(-0.1 + 0.095 * k - 0.1, 0.03, -0.44); m.cap(H + V((0.05 - 0.09 * k, -0.02, -0.08)), o + KF.d(0, 0, 0.14), 0.062, 0.052, TAN, 'handL', fuse=None, mat=CL, n=7)
    m.cap(H + V((0.08, -0.05, 0.1)), KF.p(-0.26, -0.1, -0.36), 0.065, 0.055, TAND, 'handL', fuse=None, mat=CL, n=7)

    # ---- head: fire with a face of charcoal
    pc = rings(m, HF.p(0, 0.02, -0.42), HF.d(0, 0, 1), [(0.16, -0.08), (0.27, 0.05), (0.41, 0.25), (0.44, 0.45), (0.40, 0.65), (0.3, 0.86), (0.0, 0.95)], None, ORA, 'core', n=16, mat='fire', x=HF.d(1, 0, 0), sq=0.95, thr=180)
    hot(pc, lambda v: ramp([ORA, YEL, C('#ffbe38'), ORA, REDF], (v.z - 2.95) / 0.95))
    for s in (1, -1):
        e = HF.p(0.17 * s, -0.385, 0.1)
        lump(m, HF.p(0.18 * s, -0.33, 0.1), (0.175, 0.1, 0.125), COALD, 'head', seed=40 + s, rot=HF.R, sub=2)
        q = plate(m, Fr(HF.p(0.17 * s, -0.415, 0.09), HF.r((-6, 0, 10 * s))), [(-0.115, 0.03 + 0.05 * s), (-0.085, -0.075), (0.085, -0.075), (0.115, 0.03 - 0.05 * s)], 0.05, WHITEHOT, 'eyes', 0.014, mat='fire'); hot(q, lambda v: WHITEHOT)
        m.ball(HF.p(0.15 * s, -0.475, 0.06), 0.032, COALD, 'eyes', mat=BK, sub=1)
        beam(m, HF.p(0.03 * s, -0.47, 0.155), HF.p(0.37 * s, -0.34, 0.31), 0.12, 0.11, COALD, 'brows', side=HF.d(0, -1, 0.2), bevel=0.035, mat=BK, w1=0.75, seg=0.14)
        flame(m, HF.p(0.33 * s, -0.34, 0.27), HF.d(0.8 * s, -0.2, 1), 0.24, 0.055, 'brows', side=HF.d(s, 0, 0), curl=0.3, n=5, st=5)
        # walrus moustache, singed at the ends
        for k in range(3):
            z = -0.115 - 0.035 * k; pts = [HF.p(0.0, -0.46 - 0.01 * k, z), HF.p(0.14 * s, -0.51 + 0.01 * k, z - 0.05), HF.p((0.31 + 0.02 * k) * s, -0.43, z - 0.13 - 0.015 * k), HF.p((0.47 - 0.05 * k) * s, -0.34, z - 0.08 + 0.02 * k - 0.05 * (k == 2)), HF.p((0.55 - 0.08 * k) * s, -0.31, z + (0.07, -0.03, -0.15)[k])]
            pc = m.tube(pts, [0.05, 0.07, 0.062, 0.042, 0.012], COALD, 'tash', fuse=None, mat='fire', n=6, sub=3, thr=60); tp = pts[-1]
            hot(pc, lambda v, tp=tp: ramp([YEL, ORA, DEEP, C('#2a1a16'), C('#241b19'), C('#241b19')], (v - tp).length / 0.42))
    lump(m, HF.p(0, -0.47, -0.02), (0.075, 0.1, 0.085), COAL, 'head', seed=50, rot=HF.R)
    hot(rings(m, HF.p(0, -0.36, -0.24), HF.d(0, -1, 0), [(0.0, 0.0), (0.22, 0.0), (0.2, 0.05), (0, 0.07)], None, YEL, 'jaw', n=10, mat='fire', x=HF.d(1, 0, 0), sq=0.5), lambda v: WHITEHOT)
    lump(m, HF.p(0, -0.3, -0.38), (0.32, 0.23, 0.15), COAL, 'jaw', seed=51, rot=HF.R)
    lump(m, HF.p(0.0, -0.46, -0.41), (0.15, 0.1, 0.11), COAL, 'jaw', seed=52, rot=HF.R)
    for s in (1, -1):
        lump(m, HF.p(0.3 * s, -0.14, -0.27), (0.13, 0.22, 0.2), COAL, 'jaw', seed=53 + s, rot=HF.R)
    for k in range(5):
        rbox(m, HF.p(-0.14 + 0.07 * k, -0.47, -0.27), (0.052, 0.05, 0.07 - 0.015 * (k % 2)), C('#d8cba8'), 'jaw', rot=HF.r((0, 6 * (-1) ** k, 0)), bevel=0.012, mat=PW)
    fp = [HF.p(-0.14, -0.44, -0.2), HF.p(-0.29, -0.78, -0.19)]; dr = (fp[1] - fp[0]); m.cyl(fp[0], fp[0] + dr * 0.82, 0.045, RED, 'jaw', n=8, mat=CL); hot(m.cyl(fp[0] + dr * 0.8, fp[1], 0.047, WHITEHOT, 'jaw', n=8, mat='fire'), lambda v: WHITEHOT)      # a road flare for a cigar
    flame(m, fp[1], V((-0.4, -0.2, 1)), 0.2, 0.05, fb('flare', fp[1], 'jaw', 1.4), side=X, cols=[WHITEHOT, YEL, ORA, REDF])
    # hair: tongues from under the brim, tallest behind
    for k in range(15):
        a = rad(46 + 268 * k / 14); dr = HF.d(math.sin(a), -math.cos(a), 0); back = max(0, dr.y); L_ = 0.8 + 0.95 * back ** 1.3 + (0.2, -0.12, 0.08)[k % 3]; o = HF.p(0, 0.04, -0.04) + dr * 0.36
        if k % 2 == 0:
            n0 = fb('hf%d' % k, o, 'head', 0.55); n1 = fb('ht%d' % k, o + (dr * 0.55 + Z) * L_ * 0.4, n0, 1.1)
        flame(m, o - Z * 0.08, dr * (0.85 - 0.3 * back) + Z * (0.75 + 0.35 * back), L_, 0.2 + 0.06 * back, n0, side=dr, curl=-0.22, tip=n1, n=7, st=7)
    for k in range(5):                                                       # a second, hotter row inside
        a = rad(100 + 160 * k / 4); dr = HF.d(math.sin(a), -math.cos(a), 0); flame(m, HF.p(0, 0.1, 0.1) + dr * 0.42, dr * 0.35 + Z, 0.9 + 0.3 * (k % 2), 0.15, 'hf%d' % (2 + 2 * k), side=X, curl=0.22 * (-1) ** k, tip='ht%d' % (2 + 2 * k), cols=[WHITEHOT, YEL, C('#ffa522'), ORA, REDF])

    # ---- the hat
    d = HT.d(0, 0, 1); xh = HT.d(1, 0, 0)
    rings(m, HT.o, d, [(0.47, -0.02), (0.6, -0.045), (0.625, -0.02), (0.6, 0.012), (0.485, 0.045), (0.475, 0.16), (0.42, 0.3), (0.29, 0.41), (0.12, 0.455), (0, 0.46)], [BLK, WHT, WHT, WHT, RED, WHT, WHT, WHT, WHT], WHT, 'hat', n=24, mat=PW, x=xh, sq=1.16, thr=45)
    vz = [HT.p(-0.34, -0.63, -0.03), HT.p(0, -0.86, -0.075), HT.p(0.34, -0.63, -0.03)]                       # peak
    plate(m, Fr(HT.p(0, -0.52, 0.0), HT.r((-90 + 7, 0, 0))), [(-0.47, 0.0), (0.47, 0.0), (0.4, 0.2), (0.22, 0.31), (-0.22, 0.31), (-0.4, 0.2)], 0.045, WHT, 'hat', 0.014, mat=PW)
    for x in (-0.17, 0, 0.17):                                                # pressed ridges
        pts = [HT.p(x, 0.54 * math.cos(q) * (0.96 if x else 1), 0.075 + (0.41 - 0.05 * (x != 0)) * math.sin(q)) for q in [rad(8 + 164 * i / 8) for i in range(9)]]
        m.tube(pts, [0.03] + [0.045] * 7 + [0.03], WHT, 'hat', fuse=None, mat=PW, n=5, sub=1, thr=60)
    bf = Fr(HT.p(0, -0.545, 0.17), HT.r((-20, 0, 0))); plate(m, bf, [(-0.15, -0.1), (0.15, -0.1), (0.15, 0.06), (0, 0.17), (-0.15, 0.06)], 0.03, RED, 'hat', 0.01, mat=PW); txt(m, Fr(bf.p(0, 0, -0.075), bf.R), 'V', 0.15, YEL, 'hat', mat=PW, lift=0.036, th=0.034)
    hx = HT.p(0.29, 0.2, 0.33); hd_ = (hx - HT.p(0, 0.05, -0.1)).normalized()                                 # where it burnt through
    rings(m, hx - hd_ * 0.06, hd_, [(0.19, 0.0), (0.17, 0.05), (0.12, 0.055), (0, 0.045)], [BLK, COALD, COALD], BLK, 'hat', n=9, mat=PW)
    for k in range(3):
        a = math.tau * k / 3; o = hx + basis(hd_) @ Vector((0.05 * math.cos(a), 0.05 * math.sin(a), 0)); flame(m, o - hd_ * 0.05, hd_ * 0.5 + Z, (0.62, 0.42, 0.36)[k], 0.1, fb('hh%d' % k, o, 'hat', 1.0), side=X, curl=0.25 * (-1) ** k)

    # ---- sparks for the blow, embers for the air
    tipw = B1 + ax * 0.15 + fw * 0.3; m.bone('hitfx', tipw, 'bar')
    for k in range(14):
        a = math.tau * k / 14; q = basis(fw - ax * 0.3); dd = (q @ Vector((math.cos(a), math.sin(a), 0.1 + 0.5 * (k % 2)))).normalized(); flame(m, tipw + dd * 0.12, dd, 0.6 + 0.25 * (k % 3), 0.075, 'hitfx', curl=0.0, n=4, st=3, cols=[WHITEHOT, YEL, ORA])
    for g_ in range(2):
        b = 'orb%d' % g_; m.bone(b, (0, 0, 2.4), 'body')
        for k in range(6):
            a = math.tau * (k + 0.5 * g_) / 6 + rnd.uniform(-.2, .2); R = 1.35 + 0.5 * rnd.random(); lump(m, (R * math.sin(a), -R * math.cos(a), 1.5 + 1.9 * rnd.random()), rnd.uniform(0.03, 0.06), ORA, b, seed=60 + k, mat='fire', sub=1)

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}
    orb = lambda t, k=1, z=0.0: {'orb0': P(loc=(0, 0, 0.12 * sn(t) + z), rot=(0, 0, 60 * k * t)), 'orb1': P(loc=(0, 0, 0.12 * sn(t, 0.5) + z), rot=(0, 0, 60 * k * t))}
    grow = lambda k: {b: P(s=(1 + 0.25 * (k - 1), 1 + 0.25 * (k - 1), k)) for b in FL if b[:2] in ('hf', 'rf', 'sf', 'hh')}

    def idle(t):
        rd = bump(t, 0.38, 0.5, 0.82); sh = math.sin((t - 0.5) * 60) * bump(t, 0.52, 0.6, 0.76)        # reads the list, does not like it
        return merge(nofx, orb(t), {'body': P(loc=(0.03 * sn(t), 0, 0.03 * sn(2 * t)), rot=(1.2 * sn(2 * t, 0.1), 1.8 * sn(t), 0)), 'chest': P(loc=(0, 0, 0.02 * sn(2 * t, 0.2)), rot=(2 + 1.5 * sn(2 * t, 0.15), 1.2 * sn(t, 0.1), 4 * sn(t, 0.05) + 5 * rd)),
                                    'head': P(rot=(2 * sn(2 * t, 0.4) + 5 * rd, 0, 9 * sn(t, 0.2) * (1 - rd) + 24 * rd + 9 * sh)), 'hat': P(loc=(0, 0, 0.012 + 0.012 * sn(4 * t)), rot=(0, 2 * sn(2 * t), 0)), 'jaw': P(rot=(4 + 4 * sn(3 * t) + 8 * abs(sh), 0, 0)), 'brows': P(loc=(0, 0, 0.02 * rd)), 'tash': P(rot=(0, 3 * sn(2 * t, 0.2) + 5 * sh, 0)),
                                    'armL': P(rot=(-14 * rd, 0, 4 * rd)), 'foreL': P(rot=(-14 * rd + 2 * sn(t), 0, 0)), 'armR': P(rot=(3 * sn(2 * t, 0.2), 2 * sn(t), 0)), 'foreR': P(rot=(-3 * sn(2 * t, 0.3), 0, 0)), 'handR': P(rot=(5 * sn(2 * t, 0.35), 0, 0))})
    m.clip('idle', 3.0, idle, True)

    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < 0.55:
                k = u / 0.55; return V((0, -0.4 + 0.8 * k, 0)), (0, 0, 0)
            k = (u - 0.55) / 0.45; return V((0, 0.4 - 0.8 * ease(k), 0.3 * math.sin(math.pi * k))), (-18 * math.sin(math.pi * k) * (1 - 2 * k), 0, 0)
        return mv
    for _, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, orb(t), {'body': P(loc=(0.06 * sn(t, 0.05), 0, 0.05 * b - 0.04), rot=(6, 5 * sn(t, 0.05), 6 * sn(t, 0.3))), 'chest': P(rot=(9 + 2 * b, -4 * sn(t, 0.05), -10 * sn(t, 0.3))), 'head': P(rot=(-9 - 3 * b, 0, 5 * sn(t, 0.3))), 'hat': P(loc=(0, 0, 0.02 + 0.03 * sn(2 * t, 0.3)), rot=(-3, 0, 0)),
                                    'jaw': P(rot=(8 + 6 * b, 0, 0)), 'armR': P(rot=(13 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(5 * sn(t, 0.35), 0, 0)), 'armL': P(rot=(-9 * sn(t, 0.3), 0, 0)), 'foreL': P(rot=(-4 * sn(t, 0.2), 0, 0)),
                                    **{b_: P(rot=(-14, 0, 0)) for b_ in FL if b_[:2] in ('hf', 'rf', 'sf', 'hh')}})
    m.clip('move', 0.8, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.28) * (1 - seg(t, 0.29, 0.40)); k = seg(t, 0.29, 0.40) * (1 - seg(t, 0.58, 1.0)); im = bump(t, 0.37, 0.43, 0.68); q = math.sin(t * 80) * bump(t, 0.39, 0.43, 0.6)
        return merge(orb(t), grow(1 + 0.35 * w + 0.2 * k), {'hitfx': P(s=max(0.02, 1.2 * im), rot=(0, 40 * t, 0)), 'body': P(loc=(0, 0.24 * w - 0.42 * k, 0.05 * w - 0.12 * k + 0.02 * q), rot=(-6 * w + 12 * k, 0, -10 * w + 9 * k)), 'chest': P(rot=(-14 * w + 22 * k + q, 0, -16 * w + 16 * k)),
                                                        'head': P(rot=(6 * w - 20 * k, 0, 18 * w - 14 * k)), 'jaw': P(rot=(16 * w + 26 * k, 0, 0)), 'brows': P(loc=(0, 0, -0.03 * k)), 'eyes': P(s=1 + 0.25 * k), 'hat': P(loc=(0, 0, 0.12 * im), rot=(-8 * im, 0, 0)),
                                                        'armR': P(rot=(-78 * w - 12 * k, 14 * w, 0)), 'foreR': P(rot=(-20 * w + 14 * k, 0, 6 * k)), 'handR': P(rot=(-20 * w + 74 * k, 0, 0)), 'armL': P(rot=(20 * w - 8 * k, -16 * w - 10 * k, 0)), 'foreL': P(rot=(10 * w, 0, 0))})
    m.clip('attack', 0.64, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 42) * (1 - t) * k
        return merge(nofx, orb(t), grow(1 - 0.45 * k), {'body': P(loc=(0, 0.09 * k, 0), rot=(-5 * k, 3 * j, 5 * k)), 'chest': P(rot=(-10 * k, 3 * j, 8 * k)), 'head': P(rot=(-12 * k, 8 * j, -10 * k)), 'hat': P(loc=(0, 0, 0.16 * k), rot=(-10 * k, 14 * k, 0)), 'jaw': P(rot=(20 * k, 0, 0)), 'eyes': P(s=(1, 1, 1 - 0.7 * k)), 'armR': P(rot=(8 * k, 6 * k, 0)), 'armL': P(rot=(-10 * k, -10 * k, 0))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, orb(t, 2, 0.2), grow(1.45 + 0.12 * b), {'body': P(loc=(0.012 * j, 0, -0.05 + 0.05 * b), rot=(6 + 3 * b, 0, 5 * sn(t))), 'chest': P(rot=(7 + 3 * b, 0, -8 * sn(t))), 'head': P(rot=(-10 + 5 * b, 1.5 * j, 6 * sn(t))), 'hat': P(loc=(0, 0, 0.12 + 0.04 * j), rot=(0, 4 * j, 0)), 'jaw': P(rot=(22 + 6 * j, 0, 0)), 'eyes': P(s=1.15),
                                                                 'armR': P(rot=(-20 + 10 * b, 6, 0)), 'handR': P(rot=(-10 - 12 * b, 0, 0)), 'armL': P(rot=(-12 - 14 * abs(b), -6, 0)), 'foreL': P(rot=(-16 * abs(b), 0, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Safety meeting: arms wide, everything in him goes up."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        return merge(nofx, orb(t, 2, 0.35), grow(1.6 + 0.15 * b), {'body': P(loc=(0, 0.06, 0.02 * b), rot=(-5 + 2 * b, 0, 0)), 'chest': P(rot=(-9 + 3 * b, 0, 3 * sn(t))), 'head': P(rot=(-4 + 4 * b, 1.5 * j, 5 * sn(t, 0.1))), 'hat': P(loc=(0, 0, 0.18 + 0.05 * b), rot=(-6, 3 * j, 0)), 'jaw': P(rot=(32 + 6 * j, 0, 0)), 'eyes': P(s=1.2 + 0.08 * b), 'tash': P(rot=(-8, 2 * j, 0)),
                                                                 'armR': P(rot=(-58 + 7 * b, 22, 0)), 'foreR': P(rot=(-14, 0, 0)), 'handR': P(rot=(20 + 6 * b, 0, 0)), 'armL': P(rot=(-50 - 7 * b, -26, 0)), 'foreL': P(rot=(-20, 0, 0))})
    m.clip('cast', 1.6, cast, True)
    flicker(m, FL)

    # death: he gutters, there is nothing holding the drum up, and the hat comes down last
    tg = {'body': ((0.05, 0.1, 0.36), (4, 0, 14), 0.34, 0.5, dict(hop=0.05)), 'chest': ((0.0, 0.1, 0.75), (12, 0, 20), 0.36, 0.6, dict(hop=0.0)), 'head': ((0.1, -0.05, 1.12), (6, 0, 10), 0.36, 0.6, dict(hop=0.0)),
          'hat': ((0.12, -0.02, 1.42), (-9, 8, 16), 0.42, 0.8, dict(arc=0.75, spin=(0, 0, 360), hop=0.07)), 'armL': ((1.25, 0.15, 0.3), (0, 75, 10), 0.38, 0.62, dict(hop=0.05)), 'armR': ((-1.3, 0.1, 0.3), (0, -80, -12), 0.38, 0.62, dict(hop=0.05)),
          'bar': ((-1.3, -1.55, 0.12), (70, 10, 30), 0.36, 0.64, dict(arc=0.5, spin=(360, 0, 0), hop=0.12)), 'clip': ((1.3, -1.55, 0.12), (52, 0, 24), 0.4, 0.9, dict(arc=0.9, spin=(0, 0, 360), hop=0.0)),
          'footL': ((0.75, -0.75, 0.33), (0, 0, 26), 0.32, 0.5, dict(hop=0.04)), 'footR': ((-0.62, -0.95, 0.25), (0, -84, -40), 0.32, 0.52, dict(hop=0.05))}

    def last(t):
        r = seg(t, 0.02, 0.16); q = r * (1 - seg(t, 0.3, 0.4)); f = seg(t, 0.32, 0.55); sh = math.sin(t * 75) * q; out = seg(t, 0.24, 0.52); em = max(0.03, 1 - 0.97 * out); hv = 0.75 + 0.1 * math.sin(t * 40) * (1 - t)
        p = merge(nofx, {'orb0': P(s=max(0.02, 1 - f), rot=(0, 0, 90 * t)), 'orb1': P(s=max(0.02, 1 - f), rot=(0, 0, 60 * t))},
                  {'body': P(loc=(0, 0.08 * q, 0.03 * q), rot=(-6 * q, 2 * sh, 0)), 'chest': P(rot=(-12 * q, 3 * sh, 0)), 'head': P(rot=(-16 * q, 6 * sh, 0)), 'jaw': P(rot=(34 * r - 20 * f, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.3 * r - 1.3 * seg(t, 0.5, 0.62))), 'armR': P(rot=(-40 * q, 20 * q, 0)), 'armL': P(rot=(-40 * q, -20 * q, 0)),
                   'core': P(s=1 - 0.62 * f), 'legL': P(s=max(0.05, 1 - f)), 'legR': P(s=max(0.05, 1 - f)), 'shinL': P(s=1), 'shinR': P(s=1)})
        for i, b in enumerate(FL):
            fl = 0.10 * math.sin(t * 60 + i * 2.1); keep = hv * 0.45 if b in ('rf0', 'rf2', 'rf4', 'pf0', 'bfL1', 'hh0', 'flare') else 0
            k = (1 + 0.5 * r) * em * (1 + fl); k = max(k, keep * f * (1 + fl)); p[b] = P(rot=(6 * math.sin(t * 30 + i), 0, 0), s=max(0.02, k))
        return p
    scatter2(m, tg, 2.2, last, hop=0.05)


# ------------------------------------------------------------------ boss_pallet_colossus

@model('boss_pallet_colossus', tris=27800, size=5.0)
def boss_pallet_colossus(m):
    PINE, PINE2, PINE3 = C('#d79c5a'), C('#bd8044'), C('#e6b877'); BLU, BLUD = C('#2f6fb0'), C('#1f4a80'); CH = C('#241a17'); FYEL = C('#eea80e'); BLK = C('#1b1a1e'); STL = C('#a4abb2'); IRN = C('#4a4c55'); RED = C('#cc2a20'); WHT = C('#f1eadb'); STR = C('#f5c518')
    TM, PW, FE, CL = 'srfw_timber', 'srfw_paint_worn', 'srfw_iron', 'srfw_cloth'
    d_style(m, {'matte': TM}, low=0.12, ao=0.34, dirt=C('#2a1a12'))
    rbox = functools.partial(globals()['rbox'], thr=80)                    # hundreds of planks: soft corners share their vertices, which is a third of the file
    rnd = random.Random(11); FL = {}
    jit = lambda k: rnd.uniform(-k, k)

    def fb(name, at, parent, a=1.0):
        m.bone(name, at, parent); FL[name] = a; return name

    def char(pc, base, seed=0.0, k=0.0, ends=None):
        """Wood burnt in patches; ends: (point, point) of a board, black there."""
        def fn(v):
            q = 0.5 + 0.5 * noise.noise(Vector((v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5 - seed))) + 0.18 * noise.noise(v * 4.1)
            c = _sm(0.62, 0.80, q + k)
            if ends:
                g = min(0.4, 0.24 * (ends[0] - ends[1]).length); c = max(c, _sm(g, g * 0.1, min((v - ends[0]).length, (v - ends[1]).length) + 0.5 * g * noise.noise(v * 3.3 + Vector((seed, 0, 0)))) * 0.95)
            return mix(base, CH, min(0.96, c))
        return hot(pc, fn)

    def board(f, c, size, bn, base=None, seg=0.5, broke=0.0, k=0.0, ember=0.3, bevel=0.012, rot=(0, 0, 0)):
        """A plank, longest along one local axis; broke: how ragged its ends are; ember: chance that an end still glows."""
        ax = max(range(3), key=lambda i: size[i]); h = size[ax] / 2; oa = [i for i in range(3) if i != ax]; j = [jit(broke) for _ in range(4)]

        def bend(v):
            if abs(v[ax]) > h * 0.8 and broke:
                i = (2 if v[ax] > 0 else 0) + (1 if v[oa[0]] * size[oa[1]] > v[oa[1]] * size[oa[0]] else 0); v = v.copy(); v[ax] += j[i]
            return v
        base = base or (PINE, PINE2, PINE3)[rnd.randrange(3)]; Rm = f.r(rot); o = f.p(*c); d = Rm @ Vector([1.0 if i == ax else 0.0 for i in range(3)])
        pc = rbox(m, o, size, base, bn, rot=Rm, bevel=bevel, seg=seg, mat=TM, fn=bend); char(pc, base, jit(9), k, (o - d * h, o + d * h) if seg and seg * 2.5 < size[ax] else None)      # without corners between the ends all of it would be burnt
        pc['shade'] = 0.4                                                    # the same with shade: its few corners all sit under a batten
        for s in (1, -1):
            if rnd.random() < ember:
                sz = [x * 0.86 for x in size]; sz[ax] = 0.05; e = o + d * s * (h - 0.012 + (max(j[2:]) if s > 0 else -min(j[:2]))); hot(rbox(m, e, sz, ORA, bn, rot=Rm, bevel=0.012, mat='fire'), lambda v, q=jit(5): ramp([DEEP, REDF, ORA, YEL], 0.5 + 0.6 * noise.noise(v * 6 + Vector((q, 0, 0)))))
        return pc

    def pallet(f, w, d, bn, top=6, bot=2, broke=0.05, paint=None, k=0.0, miss=(), ember=0.3):
        """Deck boards along x on three runners, centred on f, 0.21 thick: seen from the front it is a pallet at once."""
        bw = d / top
        for i in range(top):
            if i not in miss:
                board(f, (jit(0.03), -d / 2 + bw * (i + 0.5), 0.085 + jit(0.006)), (w * rnd.uniform(0.95, 1.04), bw * 0.8, 0.045), bn, paint and mix(paint, PINE2, rnd.uniform(0, 0.25)), broke=broke, k=k, ember=ember, rot=(jit(1.5), 0, jit(1.5)))
        for x in (-w / 2 + 0.07, 0, w / 2 - 0.07):
            board(f, (x, 0, 0), (0.12, d * 0.98, 0.13), bn, paint and mix(paint, PINE2, 0.2), k=k, ember=0, seg=0.8)
        for i in range(bot):
            board(f, (0, (-d / 2 + bw * 0.45) * (1 - 2 * i / max(1, bot - 1)), -0.085), (w * rnd.uniform(0.96, 1.02), bw * 0.8, 0.04), bn, paint, k=k, ember=ember, broke=broke * 0.5)

    def crate(f, size, bn, base=PINE, k=0.0, brace=True, lid=True, sides='xXyY', fine=0.6):
        """A slatted crate: a dark box, boards on it, battens round the edges, one brace across."""
        x, y, z = (q / 2 for q in size); t = 0.045
        rbox(m, f.o, (2 * x - 0.06, 2 * y - 0.06, 2 * z - 0.05), CH, bn, rot=f.R, bevel=0.01, mat=TM)
        n = max(2, int(round(2 * z / 0.24))); hgt = 2 * z / n
        for sd in sides:
            r = {'y': 0, 'X': 90, 'Y': 180, 'x': -90}[sd]; q = Fr(f.o, f.r((0, 0, r))); hw, hd = (x, y) if sd in 'yY' else (y, x)
            for i in range(n):
                board(q, (0, -hd + 0.01, -z + hgt * (i + 0.5)), (2 * hw - 0.05, t, hgt * 0.86), bn, mix(base, PINE2, rnd.uniform(0, 0.5)), seg=fine, k=k, ember=0, bevel=0.008)
            for s in (1, -1):
                board(q, (s * (hw - 0.05), -hd - 0.025, 0), (0.11, 0.05, 2 * z + 0.02), bn, PINE3, seg=0.6, k=k + 0.05, ember=0)
            if brace:
                a = math.degrees(math.atan2(2 * z - 0.1, 2 * hw - 0.2)); board(q, (0, -hd - 0.02, 0), (math.hypot(2 * z, 2 * hw) - 0.24, 0.035, 0.1), bn, PINE3, seg=0.6, k=k + 0.05, ember=0, rot=(0, -a if sd in 'yX' else a, 0))
        if lid:
            for i in range(3):
                board(f, (0, -y + 2 * y * (i + 0.5) / 3, z), (2 * x + 0.05, 2 * y / 3 * 0.88, t), bn, mix(base, PINE3, 0.5), seg=0.6, k=k, ember=0.2, broke=0.02)

    def strap(pts, bn, side, w=0.1, col=STR):
        pts = [V(p) for p in pts]; sheet(m, [[p + V(side) * w * 0.5, p - V(side) * w * 0.5] for p in pts], 0.03, col, bn, mat=CL, hem=dark(col, 0.6), thr=50)

    def ratchet(f, bn):
        rbox(m, f.o, (0.17, 0.07, 0.2), STL, bn, rot=f.R, bevel=0.018, mat=PW); rbox(m, f.p(0, -0.05, 0.05), (0.2, 0.05, 0.05), BLK, bn, rot=f.r((20, 0, 0)), bevel=0.012, mat=PW)

    # ---- bones
    SH = {1: V((1.42, 0.02, 3.3)), -1: V((-1.42, 0.02, 3.3))}; EL = {1: V((2.02, 0.1, 2.5)), -1: V((-2.02, 0.1, 2.5))}; HA = {1: V((1.86, -0.62, 1.78)), -1: V((-1.86, -0.62, 1.78))}
    HF = Fr((0, -0.66, 3.98), (-17, 0, 0))
    m.bone('body', (0, 0.1, 1.55)); m.bone('chest', (0, 0.1, 2.0), 'body'); m.bone('head', HF.p(0, 0.25, -0.35), 'chest'); m.bone('jaw', HF.p(0, 0.18, -0.2), 'head'); m.bone('eyes', HF.p(0, -0.38, 0.12), 'head'); m.bone('lid', HF.p(0, 0.4, 0.38), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
        m.bone('leg' + L, (0.62 * s, 0.1, 1.5), 'body'); m.bone('shin' + L, (0.80 * s, -0.16, 0.98), 'leg' + L); m.bone('foot' + L, (0.84 * s, 0.1, 0.46), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)

    # ---- legs: crates for boots, blocks of runners for shins
    for s, L in ((1, 'L'), (-1, 'R')):
        f = Fr((0.86 * s, -0.05, 0.27), (0, 0, 8 * s)); b = 'foot' + L
        crate(f, (0.84, 1.12, 0.42), b, base=PINE, k=0.0, brace=False)
        for x in (-0.24, 0.24):
            rbox(m, f.p(x, 0, -0.235), (0.2, 1.1, 0.07), PINE2, b, rot=f.R, bevel=0.012, mat=TM)
        strap([f.p(-0.47, -0.3, -0.2), f.p(-0.47, -0.3, 0.24), f.p(0.47, -0.3, 0.24), f.p(0.47, -0.3, -0.2)], b, f.d(0, 1, 0), 0.11); ratchet(Fr(f.p(0.12, -0.3, 0.29), f.r((-90, 0, 0))), b)
        K0, A0 = V((0.80 * s, -0.16, 0.98)), V((0.84 * s, 0.06, 0.45)); B = basis(K0 - A0); mid = (K0 + A0) / 2; ff = Fr(mid, B)
        hot(rbox(m, mid, (0.36, 0.36, 0.62), ORA, 'shin' + L, rot=B, bevel=0.05, mat='fire', seg=0.32), lambda v: ramp([YEL, ORA, REDF], 0.4 + 0.7 * noise.noise(v * 3)))
        for (x, y) in ((-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)):
            board(ff, (x, y, 0), (0.17, 0.17, 0.66), 'shin' + L, seg=0.35, k=0.05, ember=0)
        board(ff, (0, -0.3, 0.12), (0.62, 0.05, 0.16), 'shin' + L, rot=(0, 5, 0), k=0.0); board(ff, (0, -0.3, -0.1), (0.58, 0.05, 0.14), 'shin' + L, rot=(0, -6, 0), k=0.06)
        H0 = V((0.62 * s, 0.1, 1.5)); tf = Fr((K0 + H0) / 2 + V((0.02 * s, 0, 0.0)), basis(H0 - K0)); hot(m.cap(K0, H0, 0.24, 0.24, ORA, 'leg' + L, fuse=None, mat='fire', n=8), lambda v: ORA)
        crate(tf, (0.62, 0.66, 0.5), 'leg' + L, base=PINE2, k=0.08, brace=False, lid=False, fine=1)
        kf = Fr(K0 + V((0, -0.3, 0.02)), (-12, 0, 0)); plate(m, kf, [(-0.2, -0.2), (0.2, -0.2), (0.26, 0.05), (0.14, 0.22), (-0.14, 0.22), (-0.26, 0.05)], 0.07, FYEL, 'shin' + L, 0.02, mat=PW); haz(m, Fr(kf.p(0, -0.07, -0.02), kf.R), 0.34, 0.16, 'shin' + L, sw=0.07, base=False)

    # ---- hips
    pallet(Fr((0, 0.1, 1.76), (0, 0, -3)), 1.75, 1.2, 'body', top=5, k=0.05); crate(Fr((0, 0.1, 1.42)), (0.8, 0.8, 0.46), 'body', base=PINE2, k=0.15, brace=False, lid=False, fine=1, sides='yY')
    sf = Fr((0, -0.62, 1.42), (-8, 2, 0)); m.bone('sign', sf.p(0, 0, 0.22), 'body')                                  # nobody read it
    plate(m, sf, [(-0.42, -0.24), (0.42, -0.24), (0.42, 0.22), (-0.42, 0.22)], 0.035, RED, 'sign', 0.012, mat=PW); plate(m, Fr(sf.p(0, -0.03, 0), sf.R), [(-0.38, -0.2), (0.38, -0.2), (0.38, 0.18), (-0.38, 0.18)], 0.015, WHT, 'sign', 0.004, mat=CL)
    txt(m, Fr(sf.p(0, 0, 0.03), sf.R), 'DO NOT', 0.12, RED, 'sign', mat=CL, lift=0.052, w=0.6, th=0.028); txt(m, Fr(sf.p(0, 0, -0.15), sf.R), 'STACK', 0.135, BLK, 'sign', mat=CL, lift=0.052, w=0.6, th=0.03)
    dangle(m, ['sign'], sf.p(0, 0, -0.24), freq=1.5, damp=0.14, hang=0.9, lim=24)

    # ---- the stack: five pallets that never quite agree, fire between them
    ST = [(2.06, 1.72, 1.12, 4, 0.03), (2.34, 1.98, 1.2, -5, -0.04), (2.62, 2.2, 1.26, 3, 0.05), (2.9, 2.5, 1.3, -3, -0.03), (3.2, 2.86, 1.42, 2, 0.0)]
    for i, (z, w, d, a, x) in enumerate(ST):
        b = 'pl%d' % i; m.bone(b, (x, 0.1, z), 'chest'); f = Fr((x, 0.1, z), (0, jit(1.2), a))
        pallet(f, w, d, b, top=6 if i == 4 else 5, bot=2, paint=BLU if i == 2 else None, k=(0.02, 0.1, 0.0, 0.08, -0.02)[i], broke=0.09 if i == 4 else 0.06, miss=(1, 2, 3) if i < 4 else ())
    hot(rbox(m, (0, 0.12, 2.6), (1.35, 0.8, 1.15), ORA, 'chest', bevel=0.1, mat='fire', seg=0.45), lambda v: ramp([ORA, C('#ffa526'), YEL], 0.5 + 0.7 * noise.noise(v * 2.6)))
    for s in (1, -1):                                                        # straps over the lot
        x = 0.86 * s; strap([(x * 0.9, -0.62, 1.95), (x, -0.66, 2.5), (x * 1.06, -0.7, 3.0), (x * 1.06, -0.68, 3.38), (x * 1.06, 0.1, 3.4), (x * 1.06, 0.86, 3.38), (x, 0.8, 2.8), (x * 0.9, 0.72, 1.95)], 'chest', X, 0.13); ratchet(Fr((x * 1.02, -0.71, 2.8), (0, 0, 0)), 'chest')
        m.bone('st%s' % s if False else ('stA' if s > 0 else 'stB'), (x * 1.0, -0.74, 2.72), 'chest'); bn = 'stA' if s > 0 else 'stB'
        strap([(x, -0.75, 2.74), (x * 1.02, -0.79, 2.4), (x * 1.0, -0.78, 2.1), (x * 1.04, -0.8, 1.84)], bn, X, 0.12); m.torus((x * 1.04, -0.8, 1.77), 0.07, 0.02, STL, bn, rot=(90, 0, 0), n=8, m=4, mat=PW); dangle(m, [bn], (x, -0.79, 1.9), freq=1.1, damp=0.14, hang=0.9, lim=40)

    # ---- the furnace in its chest
    W = Fr((0, -0.62, 2.62), (-7, 0, 0))
    arch = lambda w, h0, h1, n=7: [(-w, h0), (w, h0)] + [(w * math.cos(math.pi * k / n), h1 + w * 0.72 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    pc = plate(m, W, arch(0.62, -0.56, 0.12), 0.2, IRN, 'chest', 0.035, mat=FE)
    plate(m, Fr(W.p(0, -0.19, 0), W.R), arch(0.51, -0.45, 0.10), 0.03, BLK, 'chest', 0.01, mat=FE)
    m.bone('core', W.p(0, -0.22, -0.4), 'chest'); hot(plate(m, Fr(W.p(0, -0.21, 0), W.R), arch(0.46, -0.41, 0.09), 0.02, YEL, 'core', 0.006, mat='fire', cells=0.2), lambda v: ramp([WHITEHOT, YEL, ORA, REDF], (v.z - 2.2) / 0.85))
    for k in range(5):
        x = -0.32 + 0.16 * k; flame(m, W.p(x, -0.24, -0.4), W.d(0, -0.12, 1), (0.42, 0.62, 0.76, 0.58, 0.46)[k], 0.1, fb('gf%d' % k, W.p(x, -0.24, -0.4), 'chest', 0.8), side=X, curl=0.2 * (-1) ** k, cols=[WHITEHOT, YEL, C('#ffa01e'), ORA, REDF])
    for k in range(4):                                                       # the grate: bars that make it a mouthful
        x = -0.3 + 0.2 * k; m.cyl(W.p(x, -0.33, -0.46), W.p(x, -0.33, 0.12 + 0.32 * math.sqrt(max(0, 1 - (x / 0.5) ** 2))), 0.032, IRN, 'chest', n=6, mat=FE)
    for z in (-0.46, -0.12):
        rbox(m, W.p(0, -0.33, z), (1.06, 0.07, 0.075), IRN, 'chest', rot=W.R, bevel=0.015, mat=FE)
    m.bone('door', W.p(0.6, -0.2, 0), 'chest'); df = Fr(W.p(0.6, -0.22, 0), W.r((0, 0, -112)))                          # its door, long since off the latch
    plate(m, df, [(-x if False else x + 0.0, z) for x, z in [(0.02, -0.44), (0.9, -0.44), (0.9, 0.1), (0.8, 0.34), (0.6, 0.46), (0.32, 0.46), (0.1, 0.34), (0.02, 0.1)]], 0.07, IRN, 'door', 0.02, mat=FE)
    for z in (-0.3, 0.1):
        rbox(m, df.p(0.42, -0.08, z), (0.8, 0.03, 0.08), STL, 'door', rot=df.R, bevel=0.01, mat=FE)
    m.torus(df.p(0.74, -0.12, -0.1), 0.09, 0.024, STL, 'door', rot=df.r((90, 0, 0)), n=10, m=5, mat=FE)
    for a in range(8):                                                       # rivets round the arch
        q = math.pi * a / 7; m.ball(W.p(0.565 * math.cos(q), -0.2, 0.12 + 0.41 * math.sin(q)), 0.035, STL, 'chest', mat=FE, sub=1)

    # ---- arms: posts and planks above, forklift below, tines for hands
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0 = SH[s], EL[s], HA[s]; d1 = (E0 - S0).normalized(); d2 = (H0 - E0).normalized(); a, fo, h = 'arm' + L, 'fore' + L, 'hand' + L
        af = Fr((S0 + E0) / 2, basis(-d1, (0, -1, 0))); Ln = (E0 - S0).length
        hot(m.cap(S0, E0, 0.2, 0.2, ORA, a, fuse=None, mat='fire', n=8), lambda v: ramp([ORA, YEL], 0.5 + noise.noise(v * 3)))
        for (x, y) in ((-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)):
            board(af, (x, y, jit(0.04)), (0.16, 0.16, Ln + 0.12), a, seg=0.5, k=0.02, ember=0.4)
        sg = -s
        for k in range(4):
            board(af, (jit(0.03), 0.31 * sg, 0.36 - 0.24 * k), (0.72 + jit(0.1), 0.05, 0.18), a, rot=(0, jit(5), 0), broke=0.06, k=0.0, ember=0.5)
            if k % 2 == 0:
                board(af, (-0.31, 0, 0.3 - 0.24 * k), (0.05, 0.6, 0.18), a, k=0.05, ember=0); board(af, (0.31, 0, 0.3 - 0.24 * k), (0.05, 0.6, 0.18), a, k=0.05, ember=0)
        m.cyl(E0 - V((0.34, 0, 0)), E0 + V((0.34, 0, 0)), 0.2, IRN, fo, n=14, mat=FE, bevel=0.03); m.cyl(E0 - V((0.38, 0, 0)), E0 + V((0.38, 0, 0)), 0.09, STL, fo, n=8, mat=FE, bevel=0.02)
        # the mast
        up = d2.cross(X).normalized(); up = up if up.y < 0 else -up; B = basis(d2, X); mf = Fr(E0, B); LL = (H0 - E0).length
        for x in (-0.27, 0.27):
            rbox(m, mf.p(x, 0, LL * 0.5 + 0.02), (0.12, 0.24, LL + 0.24), FYEL, fo, rot=B, bevel=0.022, mat=PW, seg=0.6); rbox(m, mf.p(x * 0.72, 0, LL * 0.5), (0.05, 0.13, LL + 0.1), BLK, fo, rot=B, bevel=0.01, mat=FE)
        for z in (0.16, LL * 0.62):
            rbox(m, mf.p(0, 0, z), (0.56, 0.12, 0.12), FYEL, fo, rot=B, bevel=0.02, mat=PW)
        m.cyl(mf.p(0, 0, 0.05), mf.p(0, 0, LL * 0.6), 0.085, IRN, fo, n=10, mat=FE); m.cyl(mf.p(0, 0, LL * 0.55), mf.p(0, 0, LL), 0.05, STL, fo, n=8, mat=FE)
        # carriage and tines. they reach forward and down, tips glowing from the last thing they picked up
        td = V((0.03 * s, -0.86, -0.5)).normalized(); tb = basis(-td.cross(X).normalized() if td.cross(X).z < 0 else td.cross(X).normalized(), X); cf = Fr(H0, tb)       # local z up the carriage, -y or +y forward
        fwd = td
        for z in (-0.1, 0.22):
            rbox(m, cf.p(0, 0, z), (1.02, 0.12, 0.13), FYEL if z > 0 else IRN, h, rot=tb, bevel=0.022, mat=PW, seg=0.4)
        for x in (-0.42, 0, 0.42):
            rbox(m, cf.p(x, 0, 0.06), (0.1, 0.1, 0.34), FYEL, h, rot=tb, bevel=0.018, mat=PW)
        hz = Fr(cf.p(0, 0, 0.22) + fwd * 0.062, basis(cf.d(0, 0, 1), X)); hz = Fr(hz.o, Matrix((X, -fwd, cf.d(0, 0, 1))).transposed()); haz(m, hz, 0.98, 0.11, h, sw=0.09, base=False)
        for i, x in enumerate((-0.3, 0.3)):
            o = cf.p(x, 0, 0) + fwd * 0.1; uz = cf.d(0, 0, 1); T = Matrix((X, uz.cross(X).normalized(), uz)).transposed()
            rbox(m, o + uz * 0.02, (0.2, 0.09, 0.62), IRN, h, rot=T, bevel=0.02, mat=FE)
            c0 = o - uz * 0.27; Lb = 1.42

            def tine(v, Lb=Lb):
                u = (v.z + Lb / 2) / Lb; return Vector((v.x * (1 - 0.45 * _sm(0.7, 1, u)), v.y * (1 - 0.72 * _sm(0.2, 1, u)) + 0.045 * u, v.z))
            bl = rbox(m, c0 + fwd * (Lb / 2 - 0.04), (0.21, 0.1, Lb), IRN, h, rot=basis(fwd, X), bevel=0.018, mat='fire', seg=0.28, fn=tine)
            hot(bl, lambda v, c0=c0: ramp([C('#33343b'), C('#33343b'), C('#3a2a2c'), C('#7a1e10'), REDF, C('#ff7a18'), YEL], (v - c0).dot(fwd) / 1.42))
        flame(m, S0 + V((0.1 * s, 0.2, 0.05)), V((0.5 * s, 0.45, 1)), 0.75, 0.17, fb('af%s0' % L, S0 + V((0.1 * s, 0.2, 0.1)), a), side=V((s, 0.3, 0)), curl=0.25); flame(m, E0 + V((0.1 * s, 0.22, 0)), V((0.4 * s, 0.6, 1)), 0.62, 0.14, fb('af%s1' % L, E0, a), side=V((s, 0.3, 0)), curl=0.25); flame(m, S0 + V((0.28 * s, -0.1, 0.0)), V((0.8 * s, 0.0, 1)), 0.5, 0.12, 'af%s0' % L, side=V((s, 0.3, 0)), curl=0.2)

    # ---- what it carries on its shoulders
    c1 = Fr((1.12, 0.12, 3.78), (3, -4, 12)); m.bone('cr0', c1.p(0, 0, -0.4), 'pl4'); crate(c1, (0.82, 0.82, 0.76), 'cr0', base=PINE3, k=-0.06)
    lb = Fr(c1.p(0.02, -0.5, 0.0), c1.r((0, 8, 0))); plate(m, lb, [(-0.3, -0.13), (0.3, -0.13), (0.3, 0.13), (-0.3, 0.13)], 0.02, RED, 'cr0', 0.006, mat=CL); txt(m, Fr(lb.p(0, 0, -0.065), lb.R), 'FRAGILE', 0.13, WHT, 'cr0', mat=CL, lift=0.026, w=0.54, th=0.026)
    c2 = Fr((-1.1, 0.16, 3.66), (-2, 3, -9)); m.bone('cr1', c2.p(0, 0, -0.28), 'pl4'); crate(c2, (0.94, 0.86, 0.5), 'cr1', base=PINE2, k=0.08, brace=False)
    c3 = Fr((-1.0, 0.2, 4.18), (4, -7, 24)); m.bone('cr2', c3.p(0, 0, -0.24), 'cr1'); crate(c3, (0.54, 0.54, 0.44), 'cr2', base=BLU, k=0.0)
    for k, (p, L_, r, bn) in enumerate((((1.2, 0.3, 4.1), 0.95, 0.2, 'cr0'), ((0.92, 0.05, 4.12), 0.6, 0.15, 'cr0'), ((-1.4, 0.3, 3.88), 0.7, 0.17, 'cr1'), ((-0.95, 0.25, 4.38), 0.6, 0.15, 'cr2'))):
        flame(m, p, V((0.12 * (1 if p[0] > 0 else -1), 0.35, 1)), L_, r, fb('kf%d' % k, p, bn, 0.9), side=X, curl=0.24 * (-1) ** k, n=7, st=7)

    # ---- two pallets on its back, like wings nobody asked for
    for s, L in ((1, 'L'), (-1, 'R')):
        o = V((0.62 * s, 0.98, 2.75)); b = 'wing' + L; m.bone(b, (0.4 * s, 0.86, 2.2), 'chest'); f = Fr(o + V((0.32 * s, 0.1, 0.55)), Matrix.Rotation(rad(24 * s), 3, 'Y') @ Matrix.Rotation(rad(16 * s), 3, 'Z') @ Euler((rad(-80), 0, 0), 'XYZ').to_matrix() @ Matrix.Rotation(rad(90), 3, 'Z'))
        pallet(f, 1.95, 1.12, b, top=5, bot=0, broke=0.16, k=0.06, ember=0.7, paint=None if s > 0 else mix(PINE2, CH, 0.2), miss=(3,) if s > 0 else (1,))
        for k in range(4):
            q = f.p(-0.95 + 0.1 * (k % 2), -0.45 + 0.3 * k, 0.05) if f.d(-1, 0, 0).z > 0 else f.p(0.95 - 0.1 * (k % 2), -0.45 + 0.3 * k, 0.05)
            n_ = fb('wf%s%d' % (L, k // 2), q, b, 0.8) if k % 2 == 0 else 'wf%s%d' % (L, k // 2)
            flame(m, q - Z * 0.12, V((0.35 * s, 0.15, 1)), (0.7, 0.95, 0.6, 0.8)[k], 0.18, n_, side=X, curl=0.22 * (-1) ** k, n=7)
    m.cyl((0, 0.95, 2.3), (0, 1.0, 3.9), 0.09, IRN, 'chest', n=10, mat=FE, bevel=0.02); rings(m, (0, 1.0, 3.86), V((0, 0.35, 1)), [(0.09, 0), (0.12, 0.02), (0.12, 0.26), (0.08, 0.27), (0, 0.1)], None, IRN, 'chest', n=10, mat=FE)         # exhaust stack
    flame(m, (0, 1.1, 4.05), V((0, 0.4, 1)), 0.7, 0.13, fb('ex', (0, 1.05, 4.05), 'chest', 1.2), side=X, curl=0.3)

    # ---- between the pallets
    for k in range(10):
        a = math.tau * (k + 0.5) / 10; x, y = math.sin(a), -math.cos(a)
        if y < -0.7:
            continue
        i = k % 4; z, w, d, _, _ = ST[i]; p = V((x * w * 0.47, 0.1 + y * d * 0.47, z + 0.12)); n_ = fb('sf%d' % k, p, 'pl%d' % i, 0.9); flame(m, p, V((x * 0.7, y * 0.6, 1)), (0.5, 0.66, 0.42)[k % 3], 0.13, n_, side=V((x, y, 0)), curl=0.24)

    # ---- the head: a crate, the wrong way up
    fx = lambda *c: HF.p(*c)
    rbox(m, fx(0, 0.06, 0.08), (0.86, 0.66, 0.62), CH, 'head', rot=HF.R, bevel=0.02, mat=TM)
    hot(rbox(m, fx(0, 0.02, 0.0), (0.8, 0.62, 0.7), ORA, 'head', rot=HF.R, bevel=0.05, mat='fire', seg=0.4), lambda v: ramp([ORA, YEL], 0.5 + noise.noise(v * 4)))
    for sd, r in (('X', 90), ('x', -90), ('Y', 180)):                       # sides and back
        q = Fr(HF.p(0, 0.06, 0.08), HF.r((0, 0, r))); hw, hd = (0.33, 0.43) if sd != 'Y' else (0.43, 0.33)
        for i in range(3):
            board(q, (0, -hd - 0.01, -0.22 + 0.22 * i), (2 * hw, 0.05, 0.185), 'head', PINE3, seg=0.7, ember=0)
        for s in (1, -1):
            board(q, (s * (hw - 0.02), -hd - 0.05, 0), (0.12, 0.05, 0.74), 'head', PINE, seg=0.8, ember=0)
    Fz = Fr(HF.p(0, -0.29, 0.08), HF.R)
    board(Fz, (0, 0, 0.27), (0.94, 0.07, 0.17), 'head', PINE3, seg=0.3, k=-0.1, ember=0); board(Fz, (0, 0, -0.135), (0.9, 0.06, 0.15), 'head', PINE3, seg=0.3, k=-0.12, ember=0)
    for x, w in ((0, 0.15), (0.41, 0.13), (-0.41, 0.13)):
        board(Fz, (x, -0.035 if x else -0.01, 0.06), (w, 0.07, 0.5 if x else 0.3), 'head', PINE, seg=0.3, k=-0.1, ember=0)
    rbox(m, Fz.p(0, 0.03, 0.06), (0.8, 0.03, 0.3), BLK, 'head', rot=HF.R, bevel=0.005, mat=FE)
    for s in (1, -1):                                                        # eyes: what shows through the gap
        hot(plate(m, Fr(Fz.p(0.215 * s, -0.0, 0.06), HF.R), [(-0.12, 0.06 - 0.055 * s), (-0.1, -0.085), (0.1, -0.085), (0.12, 0.06 + 0.055 * s)], 0.05, WHITEHOT, 'eyes', 0.012, mat='fire'), lambda v: WHITEHOT)
        m.ball(Fz.p(0.19 * s, -0.055, 0.0), 0.036, CH, 'eyes', mat=TM, sub=1)
        board(Fz, (0.24 * s, -0.09, 0.2), (0.46, 0.09, 0.12), 'head', PINE2, rot=(0, -20 * s, 0), broke=0.05, seg=0.25, k=0.12, ember=0.6)
        for x, z in ((0.41 * s, 0.26), (0.41 * s, -0.13)):
            m.ball(Fz.p(x, -0.075, z), 0.025, STL, 'head', mat=FE, sub=1)
    # the jaw: the crate's other half, nails up
    J = Fr(HF.p(0, -0.02, -0.36), HF.r((9, 0, 0)))
    board(J, (0, -0.36, 0.0), (0.92, 0.06, 0.2), 'jaw', PINE3, seg=0.3, k=-0.06, ember=0); board(J, (0, 0, -0.1), (0.9, 0.7, 0.05), 'jaw', PINE2, seg=0.3, ember=0)
    for s in (1, -1):
        board(J, (0.44 * s, 0, 0.0), (0.06, 0.7, 0.2), 'jaw', PINE, seg=0.3, ember=0); board(J, (0.41 * s, -0.4, 0.0), (0.12, 0.05, 0.26), 'jaw', PINE, seg=0.3, k=-0.05, ember=0)
    for k in range(7):                                                       # teeth
        x = -0.33 + 0.11 * k; q = J.p(x, -0.35, 0.09); d_ = HF.d(0.12 * jit(1), -0.08, 1).normalized(); L_ = 0.15 + 0.05 * (k % 2); m.cone(q, q + d_ * L_, 0.026, 0.006, STL, 'jaw', n=5, mat=FE)
        if k < 6:
            q = Fz.p(x + 0.055, -0.02, -0.2); m.cone(q, q - HF.d(0.1 * jit(1), 0.05, 1).normalized() * (0.13 + 0.05 * ((k + 1) % 2)), 0.026, 0.006, STL, 'head', n=5, mat=FE)
    hot(rbox(m, J.p(0, -0.03, 0.02), (0.78, 0.58, 0.14), YEL, 'jaw', rot=J.R, bevel=0.04, mat='fire'), lambda v: YEL)
    lb = Fr(Fz.p(0.24, -0.045, -0.15), HF.r((0, -7, 0))); plate(m, lb, [(-0.17, -0.07), (0.17, -0.07), (0.17, 0.07), (-0.17, 0.07)], 0.015, WHT, 'head', 0.004, mat=CL)                       # an address label for a plaster
    flat(m, lb, [[(-0.14, -0.05), (-0.13, -0.05), (-0.13, 0.05), (-0.14, 0.05)]] + [[(-0.1 + 0.035 * k, -0.05), (-0.1 + 0.035 * k + 0.012 + 0.008 * (k % 3), -0.05), (-0.1 + 0.035 * k + 0.012 + 0.008 * (k % 3), 0.05), (-0.1 + 0.035 * k, 0.05)] for k in range(7)], BLK, 'head', CL, 0.019)
    ar = Fr(HF.p(0, 0.4, 0.42), HF.r((-90, 0, 0)))
    for i in range(3):                                                       # lid, ajar
        board(Fr(HF.p(0, 0.4, 0.42), HF.r((9, 0, 0))), (0, -0.62 + 0.27 * i, 0.03), (0.98, 0.24, 0.05), 'lid', PINE3, seg=0.3, k=-0.12, ember=0.2, broke=0.03)
    lf = Fr(HF.p(0, 0.06, 0.535), HF.r((-81, 0, 180))); flat(m, lf, [[(-0.06, -0.16), (0.06, -0.16), (0.06, 0.04), (-0.06, 0.04)], [(-0.16, 0.04), (0.16, 0.04), (0.0, 0.22)]], RED, 'lid', CL, 0.012); flat(m, lf, [[(-0.2, -0.22), (0.2, -0.22), (0.2, -0.185), (-0.2, -0.185)]], RED, 'lid', CL, 0.012)
    for k in range(7):
        a = rad(-90 + 180 * k / 6); x, y = 0.42 * math.sin(a), 0.1 + 0.34 * math.cos(a); p = HF.p(x, y, 0.36); n_ = fb('hf%d' % k, p, 'head', 0.9); flame(m, p, HF.d(0.5 * math.sin(a), 0.35, 1), 0.55 + 0.35 * math.cos(a) + 0.1 * (k % 2), 0.16, n_, side=V((math.sin(a), 0.4, 0)), curl=0.24, n=7)
    # reversing beacon
    bc = Fr(HF.p(-0.3, 0.02, 0.5), HF.R); m.bone('beac', bc.o, 'lid'); rings(m, bc.o, bc.d(0, 0, 1), [(0.13, 0), (0.13, 0.05), (0.1, 0.06)], None, BLK, 'lid', n=12, mat=PW); hot(rings(m, bc.p(0, 0, 0.05), bc.d(0, 0, 1), [(0.1, 0), (0.105, 0.1), (0.08, 0.17), (0, 0.2)], None, ORA, 'beac', n=10, mat='fire', thr=60), lambda v: C('#ff9a14'))
    rbox(m, bc.p(0, -0.075, 0.13), (0.1, 0.09, 0.14), BLK, 'beac', rot=bc.R, bevel=0.015, mat=PW)

    # ---- splinters and sparks for the slam
    hc = V((0, -2.25, 0.3)); m.bone('hitfx', hc, 'root')
    for k in range(14):
        a = math.tau * k / 14; dd = V((math.cos(a), math.sin(a) * 0.9, 0.55 + 0.55 * (k % 2))).normalized(); flame(m, hc + V((dd.x, dd.y, 0)) * 0.35, dd, 0.75 + 0.3 * (k % 3), 0.1, 'hitfx', curl=0.0, n=4, st=3, cols=[WHITEHOT, YEL, ORA])

    # ---- motion
    nofx = {'hitfx': P(s=0.02)}
    beac = lambda t, k=2: {'beac': P(rot=(0, 0, 360 * k * t))}
    grow = lambda k: {b: P(s=(1 + 0.25 * (k - 1), 1 + 0.25 * (k - 1), k)) for b in FL}

    def stack(t, k=1.0, n=1, sq=0.0):                                        # the pile shuffles, one pallet after the other
        o = {'pl%d' % i: P(loc=(0.025 * k * sn(n * t, 0.13 * i), 0.012 * k * sn(n * t, 0.13 * i + 0.3), 0.012 * k * sn(2 * n * t, 0.1 * i) - sq * 0.035 * (i - 1)), rot=(0, 0.8 * k * sn(n * t, 0.17 * i), 2.2 * k * sn(n * t, 0.15 * i))) for i in range(5)}
        o.update({'cr0': P(loc=(0, 0, 0.02 * k * abs(sn(n * t, 0.1))), rot=(2 * k * sn(n * t, 0.2), 2 * k * sn(n * t, 0.4), 3 * k * sn(n * t))), 'cr1': P(rot=(2 * k * sn(n * t, 0.6), 1.5 * k * sn(n * t, 0.1), -2 * k * sn(n * t))), 'cr2': P(loc=(0, 0, 0.03 * k * abs(sn(n * t, 0.3))), rot=(4 * k * sn(n * t, 0.35), 5 * k * sn(n * t, 0.2), 4 * k * sn(n * t, 0.1)))}); return o

    def idle(t):
        ck = bump(t, 0.5, 0.58, 0.8)                                         # opens and shuts one hand, tilts its head at you
        return merge(nofx, beac(t), stack(t), {'body': P(loc=(0.04 * sn(t), 0, 0.03 * sn(2 * t)), rot=(1.2 * sn(2 * t, 0.1), 1.5 * sn(t), 0)), 'chest': P(rot=(2 + 1.6 * sn(2 * t, 0.15), 1.2 * sn(t, 0.1), 3 * sn(t, 0.05))), 'head': P(rot=(2 * sn(2 * t, 0.4), 13 * ck, 11 * sn(t, 0.2))), 'jaw': P(rot=(8 + 5 * sn(2 * t, 0.3), 0, 0)), 'lid': P(rot=(-5 - 4 * sn(2 * t, 0.3), 0, 0)), 'door': P(rot=(0, 0, 9 * sn(t, 0.3))), 'core': P(s=(1, 1, 1)),
                                                'wingL': P(rot=(1.5 * sn(2 * t, 0.2), 2 * sn(t, 0.3), 0)), 'wingR': P(rot=(1.5 * sn(2 * t, 0.3), 2 * sn(t, 0.1), 0)), 'armL': P(rot=(3 * sn(2 * t, 0.2), -2 * sn(t), 0)), 'armR': P(rot=(3 * sn(2 * t, 0.35), -2 * sn(t), 0)), 'foreR': P(rot=(-12 * ck, 0, 0)), 'handL': P(rot=(3 * sn(2 * t, 0.5), 0, 0)), 'handR': P(rot=(3 * sn(2 * t, 0.6) - 16 * ck, 0, 0))})
    m.clip('idle', 3.2, idle, True)

    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < 0.58:
                k = u / 0.58; return V((0, -0.45 + 0.9 * k, 0)), (0, 0, 0)
            k = (u - 0.58) / 0.42; return V((0, 0.45 - 0.9 * ease(k), 0.32 * math.sin(math.pi * k))), (-14 * math.sin(math.pi * k) * (1 - 2 * k), 0, 0)
        return mv
    for _, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, beac(t, 1), stack(t, 1.8), {'body': P(loc=(0.1 * sn(t, 0.05), 0, 0.06 * b - 0.05), rot=(6, 5 * sn(t, 0.05), 5 * sn(t, 0.3))), 'chest': P(rot=(7 + 2 * b, -3 * sn(t, 0.05), -9 * sn(t, 0.3))), 'head': P(rot=(-8 - 3 * b, 0, 5 * sn(t, 0.3))), 'jaw': P(rot=(12 + 8 * b, 0, 0)), 'lid': P(rot=(-8 - 8 * b, 0, 0)), 'door': P(rot=(0, 0, 14 * sn(t, 0.2))),
                                                     'wingL': P(rot=(3 * b, 0, 0)), 'wingR': P(rot=(-3 * b, 0, 0)), 'armR': P(rot=(14 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(6 * sn(t, 0.35), 0, 0)), 'armL': P(rot=(-14 * sn(t, 0.3), 0, 0)), 'foreL': P(rot=(-6 * sn(t, 0.35), 0, 0)), **{b_: P(rot=(-12, 0, 0)) for b_ in FL if b_[:2] in ('hf', 'wf', 'kf', 'sf', 'ex')}})
    m.clip('move', 1.0, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.3) * (1 - seg(t, 0.31, 0.42)); k = seg(t, 0.31, 0.42) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.4, 0.46, 0.7); q = math.sin(t * 75) * bump(t, 0.41, 0.45, 0.62)
        return merge(beac(t, 1), stack(t, 1.0 + 3 * im, sq=im), grow(1 + 0.3 * w), {'hitfx': P(s=max(0.02, 1.2 * im), rot=(0, 0, 40 * t)), 'body': P(loc=(0, 0.25 * w - 0.42 * k, 0.05 * w - 0.22 * k + 0.02 * q), rot=(-6 * w + 10 * k, 0, 0)), 'chest': P(rot=(-13 * w + 20 * k + q, 0, 0)), 'head': P(rot=(4 * w - 18 * k, 0, 0)), 'jaw': P(rot=(18 * w + 26 * k, 0, 0)), 'lid': P(rot=(-10 * w - 34 * im, 0, 0)), 'eyes': P(s=1 + 0.15 * k), 'door': P(rot=(0, 0, 30 * im)),
                                                                                'armR': P(rot=(-112 * w - 12 * k, 0, 6 * w + 16 * k)), 'foreR': P(rot=(-26 * w + 10 * k, 0, 12 * k)), 'handR': P(rot=(-34 * w + 14 * k, 0, 0)), 'armL': P(rot=(-112 * w - 12 * k, 0, -6 * w - 16 * k)), 'foreL': P(rot=(-26 * w + 10 * k, 0, -12 * k)), 'handL': P(rot=(-34 * w + 14 * k, 0, 0)), 'wingL': P(rot=(-6 * k, 0, 0)), 'wingR': P(rot=(-6 * k, 0, 0))})
    m.clip('attack', 0.78, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 42) * (1 - t) * k
        return merge(nofx, beac(t, 1), stack(t, 3.0 * k, n=2), grow(1 - 0.35 * k), {'body': P(loc=(0, 0.08 * k, 0), rot=(-4 * k, 0, 4 * k)), 'chest': P(rot=(-7 * k, 2 * j, 6 * k)), 'head': P(rot=(-10 * k, 8 * j, -9 * k)), 'jaw': P(rot=(22 * k, 0, 0)), 'lid': P(rot=(-26 * k, 0, 0)), 'eyes': P(s=(1, 1, 1 - 0.7 * k)), 'armR': P(rot=(-8 * k, 6 * k, 0)), 'armL': P(rot=(-8 * k, -6 * k, 0))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, beac(t, 3), stack(t, 1.6, n=3), grow(1.4 + 0.1 * b), {'body': P(loc=(0.012 * j, 0, -0.06 + 0.05 * b), rot=(6 + 2 * b, 0, 4 * sn(t))), 'chest': P(rot=(6 + 3 * b, 0, -7 * sn(t))), 'head': P(rot=(-10 + 5 * b, 1.5 * j, 6 * sn(t))), 'jaw': P(rot=(24 + 7 * j, 0, 0)), 'lid': P(rot=(-20 - 9 * j, 0, 0)), 'eyes': P(s=1.12), 'door': P(rot=(0, 0, 24 + 8 * j)),
                                                                               'armR': P(rot=(-18 + 12 * b, 4, 0)), 'armL': P(rot=(-18 - 12 * b, -4, 0)), 'handR': P(rot=(-8 * b, 0, 0)), 'handL': P(rot=(8 * b, 0, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Braces: the stack pulls itself tight, tines crossed over the fire, furnace roaring."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        return merge(nofx, beac(t, 2), stack(t, 0.4, n=2, sq=1.0), grow(1.3 + 0.15 * b), {'body': P(loc=(0, 0.02, -0.14 + 0.02 * b), rot=(3, 0, 0)), 'chest': P(rot=(4 + 2 * b, 0, 0)), 'head': P(loc=(0, 0, -0.08), rot=(-6 + 2 * b, j, 0)), 'jaw': P(rot=(20 + 6 * j, 0, 0)), 'lid': P(rot=(-10 - 6 * j, 0, 0)), 'eyes': P(s=1.15 + 0.05 * b), 'core': P(s=(1, 1.1, 1.05)), 'door': P(rot=(0, 0, 20 + 6 * j)),
                                                                                        'armR': P(rot=(-30 + 3 * b, 0, 30)), 'foreR': P(rot=(-34, 0, 30)), 'handR': P(rot=(-26 + 3 * b, 0, 0)), 'armL': P(rot=(-36 - 3 * b, 0, -30)), 'foreL': P(rot=(-26, 0, -30)), 'handL': P(rot=(-26 - 3 * b, 0, 0)), 'wingL': P(rot=(8, 0, 0)), 'wingR': P(rot=(8, 0, 0))})
    m.clip('cast', 1.6, cast, True)
    flicker(m, FL, rate=2.0)

    # death: the straps let go. It ends the way it should have been stored: flat, and out of the walkway, mostly
    A_ = 0.3
    tg = {'body': ((0, 0.25, 0.26), (0, 0, 16), A_, A_ + 0.16, dict(hop=0.03)), 'chest': ((0.0, 0.2, 0.55), (-62, 0, 8), A_ + 0.04, A_ + 0.26, dict(hop=0.0))}
    pos = [((0.1, 0.1, 0.66), (2, 3, 12)), ((-0.5, -0.45, 0.55), (-14, 6, -22)), ((0.35, 0.05, 0.95), (3, -4, 38)), ((-0.2, 0.15, 1.2), (-3, 3, -9)), ((0.12, -0.05, 1.46), (3, -5, 20))]
    for i, (p, r) in enumerate(pos):
        tg['pl%d' % i] = (p, r, A_ + 0.03 * i, A_ + 0.22 + 0.04 * i, dict(hop=0.04))
    tg.update({'head': ((-0.35, -1.75, 0.42), (0, 0, 24), A_ + 0.05, 0.72, dict(arc=0.5, spin=(360, 0, 0), hop=0.14)), 'cr0': ((1.95, -1.0, 0.03), (0, 0, 40), A_, 0.66, dict(arc=0.4, spin=(0, 360, 0), hop=0.1)), 'cr1': ((-2.2, 0.4, 0.03), (0, 0, -30), A_, 0.6, dict(arc=0.3, hop=0.08)), 'cr2': ((-1.75, -1.4, 0.03), (0, 0, 60), A_, 0.78, dict(arc=0.7, spin=(360, 0, 0), hop=0.14)),
               'armL': ((1.6, 0.6, 0.42), (0, 62, 20), A_, A_ + 0.26, dict(hop=0.05)), 'armR': ((-1.55, 1.05, 0.42), (0, -62, -14), A_, A_ + 0.26, dict(hop=0.05)), 'wingL': ((0.75, 1.5, 0.35), (-76, 0, 20), A_ + 0.04, A_ + 0.34, dict(hop=0.05)), 'wingR': ((-0.8, 1.55, 0.3), (-80, 0, -24), A_ + 0.02, A_ + 0.3, dict(hop=0.05)),
               'door': ((1.05, -1.7, 0.08), (88, 0, 50), A_, 0.62, dict(arc=0.3, spin=(0, 360, 0), hop=0.06)), 'footL': ((1.05, -0.35, 0.46), (0, 0, 30), A_, A_ + 0.14, dict(hop=0.03)), 'footR': ((-0.95, -0.2, 0.46), (0, 0, -24), A_, A_ + 0.14, dict(hop=0.03))})

    def last(t):
        r = seg(t, 0.02, 0.18); q = r * (1 - seg(t, 0.28, 0.36)); f = seg(t, 0.3, 0.55); sh = math.sin(t * 70) * q; em = 1 - 0.95 * seg(t, 0.45, 0.8)
        p = merge(nofx, {'beac': P(rot=(0, 0, 720 * seg(t, 0, 0.9)))}, {'body': P(rot=(-4 * q, 2 * sh, 0)), 'chest': P(rot=(-9 * q, 3 * sh, 0)), 'head': P(rot=(-14 * q, 7 * sh, 0)), 'jaw': P(rot=(30 * r - 10 * f, 0, 0)), 'lid': P(rot=(-30 * q, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.2 * r - 1.3 * seg(t, 0.74, 0.88))), 'armR': P(rot=(-30 * q, 16 * q, 0)), 'armL': P(rot=(-30 * q, -16 * q, 0)), 'core': P(s=max(0.3, 1 - 0.7 * f)),
                                                                     'legL': P(s=max(0.3, 1 - 0.7 * f)), 'legR': P(s=max(0.3, 1 - 0.7 * f)), **{'pl%d' % i: P(rot=(0, 2 * sh * (-1) ** i, 0)) for i in range(5)}})
        for i, b in enumerate(FL):
            fl = 0.1 * math.sin(t * 55 + i * 2.1); keep = 0.55 if i % 4 == 0 and b[:2] != 'gf' else 0; k = max((1 + 0.4 * r) * em, keep * f) * (1 + fl); p[b] = P(rot=(6 * math.sin(t * 28 + i), 0, 0), s=max(0.02, k))
        return p
    scatter2(m, tg, 2.4, last, hop=0.05)
