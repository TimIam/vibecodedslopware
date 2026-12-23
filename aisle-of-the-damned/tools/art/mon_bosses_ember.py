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
    pc = push(m, vs, fs, ORA, bone, 'fire', 180, w=wl); pc['vc'] = vc; pc['va'] = [1 - 0.95 * (i // n) / st for i in range(st * n)] + [0.0]
    return pc


def hot(pc, fn):
    """Paint a ready piece (or pieces) with fn(world point) -> colour per vertex; drops its face colours."""
    for q in (pc if isinstance(pc, list) else [pc]):
        q['vc'] = [fn(v) for v in q['v']]; q.pop('fc', None)
    return pc


def coals(pc, soft=False):
    """A bed of coals: js/fire-mat.js breaks its paint up into black crust and glowing cracks; soft: a thin skin on something molten."""
    for q in (pc if isinstance(pc, list) else [pc]):
        q['va'] = [0.996 if soft else 0.992] * len(q['v'])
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


FIRE = [C('#ffe08a'), C('#ffb52e'), C('#ff8a1c'), C('#ff6a12'), REDF, DEEP]


def jig(k):
    return math.sin(k * 12.9898) * 1.0


def tongue(m, pts, r, bone, tip=None, side=(1, 0, 0), cols=FIRE, n=8, st=8, flat=0.6, a0=0.0, forks=(), loose=False):
    """A broad tongue of fire along a curve. Its vertex alpha runs from 1 at the root to 0 at the point: js/fire-mat.js eats
    the edges and the end of it, so it is modelled fat. forks: (where on it, direction, length, width share) tongues that
    split off, already as burnt out as the place they leave from. loose: its foot is ragged too (a fire standing on something)."""
    p = Path_(pts, 1.0); N = len(pts) - 1; vs, fs, vc, va, wl = [], [], [], [], []
    for i in range(st + 1):
        u = i / st; s = u * N; o = p.pos(min(s, N - 1e-4)); B = basis(p.tan(min(s, N - 0.03)), side); rr = r * (0.66 + 0.34 * math.sin(min(1, u / 0.3) * math.pi / 2)) * (1 - 0.88 * _sm(0.3, 1.02, u)); life = a0 + (1 - a0) * u; w = _sm(0.25, 0.75, u) if tip else 0
        for k in range(n):
            a = math.tau * k / n; vs.append(o + B @ Vector((rr * math.cos(a), rr * flat * math.sin(a), 0))); vc.append(ramp(cols, life)); va.append(min(1 - life, 0.42 + 3.2 * u) if loose else 1 - life); wl.append({bone: 1 - w, tip: w} if w > 0 else {bone: 1.0})
    for i in range(st):
        for k in range(n):
            k2 = (k + 1) % n; fs.append([i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k])
    fs.append(list(range(n))[::-1]); pc = push(m, vs, fs, ORA, bone, 'fire', 180, w=wl); pc['vc'] = vc; pc['va'] = va
    for u, d, L, k in forks:
        o = p.pos(u * N); t = p.tan(u * N); d = V(d).normalized()
        tongue(m, [o - t * r * 0.3, o + (t * 0.5 + d * 0.5) * L * 0.42, o + d * L * 0.72 + Z * L * 0.05, o + d * L + Z * L * 0.22], r * k, tip or bone, None, side, cols, max(6, n - 2), max(5, st - 3), flat, a0 + (1 - a0) * u * 0.55)
    return pc


def curtain(m, a, b, h, bone, nx=6, seed=0, lean=(0, 0, 0), cols=FIRE, rows=3, a0=0.12):
    """Low flames along an edge from a to b: one ragged sheet, h high, that the shader tears into tongues."""
    a, b = V(a), V(b); out = (b - a).cross(Z); out = out.normalized() if out.length > 1e-5 else X; vs, fs, vc, va = [], [], [], []
    for j in range(rows + 1):
        u = j / rows
        for i in range(nx + 1):
            q = a.lerp(b, i / nx); k = 0.65 + 0.7 * abs(noise.noise(Vector((i * 0.83 + seed * 3.1, seed, 0)))) + 0.25 * (i % 2); vs.append(q + Z * h * u * k + (V(lean) * u + out * 0.10 * h * math.sin(i * 1.9 + j * 1.3 + seed)))
            life = a0 + (1 - a0) * u; life = max(life, 0.55 if i in (0, nx) else 0); vc.append(ramp(cols, life)); va.append(1 - life)
    for j in range(rows):
        for i in range(nx):
            o = j * (nx + 1) + i; fs.append([o, o + 1, o + nx + 2, o + nx + 1])
    pc = push(m, vs, fs, ORA, bone, 'fire', 180); pc['vc'] = vc; pc['va'] = va
    return pc


def rise(m, bones, h, rate, skip=('death',)):
    """Licks that tear loose, climb h and go out, one after the other, whole rounds a clip."""
    for cn, (dur, _, _) in list(m.clips.items()):
        if cn in skip:
            continue
        k = max(1, round(dur * rate))

        def fn(t, k=k):
            out = {}
            for i, b in enumerate(bones):
                u = (k * t + i / len(bones)) % 1.0; s = max(0.02, math.sin(math.pi * min(1, u * 1.02)) ** 0.7); out[b] = P(loc=(0.08 * math.sin(u * 9 + i), 0, h * (u - 0.3)), s=(s, s, s * (0.8 + 0.5 * u)))
            return out
        m.layer(cn, fn)


def blast(m, c, bone, R=1.0, seed=1, n=9):
    """What a blow throws up: a low ragged ring of fire along the floor round c, a short white heart, embers going over the top."""
    rnd = random.Random(seed); c = V(c); n0 = len(m.pieces)
    for k in range(n):
        a = math.tau * (k + rnd.uniform(-0.28, 0.28)) / n; d = V((math.cos(a), math.sin(a), 0)); L = R * rnd.uniform(0.75, 1.35); sd = d.cross(Z); w = rnd.uniform(-0.25, 0.25) * L
        tongue(m, [c + d * 0.10 * R + Z * 0.05, c + d * 0.45 * L + Z * 0.13 * R + sd * w * 0.5, c + d * 0.80 * L + Z * 0.22 * R + sd * w, c + d * 1.02 * L + Z * rnd.uniform(0.38, 0.75) * R + sd * w * 0.6], R * rnd.uniform(0.17, 0.27), bone, side=sd, n=6, st=6, flat=0.7, cols=[WHITEHOT] + FIRE, a0=0.05)
    for k in range(3):
        a = math.tau * k / 3 + 0.5; d = V((math.cos(a), math.sin(a), 0)) * R; tongue(m, [c + d * 0.05, c + d * 0.16 + Z * 0.22 * R, c + d * 0.12 + Z * 0.42 * R, c + d * 0.30 + Z * 0.72 * R], 0.20 * R, bone, side=d.cross(Z), n=6, st=6, cols=[WHITEHOT, WHITEHOT, YEL, ORA, REDF])
    hot(lump(m, c + Z * 0.06, (0.36 * R, 0.36 * R, 0.24 * R), WHITEHOT, bone, seed=seed, mat='fire', sub=1), lambda v: WHITEHOT)
    for k in range(8):
        a = math.tau * (k + rnd.random()) / 8; q = R * rnd.uniform(0.7, 1.6); lump(m, c + V((math.cos(a) * q, math.sin(a) * q, R * rnd.uniform(0.35, 1.15))), R * rnd.uniform(0.03, 0.06), YEL if k % 2 else ORA, bone, seed=seed + k, mat='fire', sub=1)
    for pc in m.pieces[n0:]:                                                 # it lies on the floor, never in it
        pc['v'] = [Vector((v.x, v.y, max(v.z, c.z - 0.02))) for v in pc['v']]


def frame2(z, x):
    """Rotation whose local z is z and local x as near x as it can be."""
    return basis(z, tuple(x))


class Reach:
    """Two-bone arm posed by its hand, in the space of its resting parent: R(offset, turn) from the rest pose, at((position,
    turn)) outright, between(a, b, u) for keys. turn is a rotation applied to the hand as it was modelled."""

    def __init__(self, m, arm, fore, hand, pole):
        self.n = (arm, fore, hand); self.S, self.E, self.H = (m.bones[b][0].copy() for b in self.n); self.rest = (self.H.copy(), Matrix.Identity(3)); d = (self.H - self.S).normalized(); e = self.E - self.S; self.b0 = (e - d * e.dot(d)).normalized(); self.pole = (V(pole) - self.b0).length and V(pole).normalized()

    def __call__(self, off=(0, 0, 0), R=None):
        return self.at((self.H + V(off), R or Matrix.Identity(3)))

    def between(self, a, b, u):
        return a[0].lerp(b[0], u), a[1].to_quaternion().slerp(b[1].to_quaternion(), u).to_matrix()

    def at(self, key):
        A, Rh = key; u1, u2 = self.E - self.S, self.H - self.E; L1, L2 = u1.length, u2.length; d = A - self.S; D = max(abs(L1 - L2) + 0.02, min((L1 + L2) * 0.998, d.length)); dn = d.normalized()
        near = min(1.0, (A - self.H).length / 0.5); bend = self.b0.lerp(self.pole, near * 0.6); bd = (bend - dn * bend.dot(dn)).normalized(); x = (L1 * L1 - L2 * L2 + D * D) / (2 * D); K = dn * x + bd * math.sqrt(max(0.0, L1 * L1 - x * x)); d0 = (self.H - self.S).normalized()
        def fr(u, b):
            u = u.normalized(); s = u.cross(b).normalized(); return Matrix((u, s, u.cross(s))).transposed()
        R1 = fr(K, bd) @ fr(u1, self.b0).inverted(); R2 = fr(dn * D - K, bd) @ fr(u2, self.b0).inverted(); out = {}
        for b, R in ((self.n[0], R1), (self.n[1], R1.inverted() @ R2), (self.n[2], R2.inverted() @ Rh)):
            out[b] = P(rot=_eul(R))
        return out


# ------------------------------------------------------------------ boss_kindling_foreman

@model('boss_kindling_foreman', tris=27500, size=4.6)
def boss_kindling_foreman(m):
    """Three masses you can tell apart from the far side of the hall: a bright head, a hi-vis vest, dark limbs and drum."""
    LIME, LIMED = C('#d2f533'), C('#a6cf26'); SILV = C('#e6ebe8'); WHT = C('#f6f3ea'); TEAL = C('#e2694c'); TEALD = C('#b34a38'); RED = C('#c9281e'); REDD = C('#7c1512')
    TAN = C('#b98244'); TAND = C('#7e5526'); BOOT = C('#8d5a34'); STL = C('#dfe5e8'); BLK = C('#1b191c'); PAP = C('#efe6cd'); CHAR = C('#1a1412'); BRK = C('#4a3426'); ASHL = C('#b3aaa2')
    m.fire_name = 'fire_rich'
    BK, PW, CL, HM = 'srfw_bark', 'srfw_paint_worn', 'srfw_cloth', 'gloss'      # HM: smooth moulded plastic without a tile, for the hat and nothing else
    d_style(m, {'matte': CL, 'gloss': 'gloss'}, low=0.25, dirt=C('#1d1512'))
    rnd = random.Random(4); FL = {}

    def fb(name, at, parent, a=1.0):
        m.bone(name, at, parent); FL[name] = a; return name

    # ---- bones
    HF = Fr((0, -0.36, 3.72), (-6, 0, 0)); HT = Fr(HF.p(0, 0.09, 0.37), HF.r((-13, 4, 0))); SW = HF.p(0, 0.1, -0.42)         # the head is built small and swollen at the end
    SH = {1: V((1.26, -0.12, 3.0)), -1: V((-1.26, -0.12, 3.0))}; EL = {1: V((1.94, -0.06, 2.26)), -1: V((-1.80, -0.06, 2.3))}; HA = {1: V((1.70, -1.00, 2.46)), -1: V((-1.52, -1.02, 2.60))}
    m.bone('body', (0, 0.06, 1.5)); m.bone('chest', (0, 0.04, 2.1), 'body'); m.bone('head', HF.p(0, 0.2, -0.42), 'chest'); m.bone('hat', HT.o, 'head'); m.bone('core', HF.p(0, 0, -0.35), 'head')
    m.bone('jaw', HF.p(0, -0.02, -0.2), 'head'); m.bone('eyes', HF.p(0, -0.36, 0.06), 'head'); m.bone('brows', HF.p(0, -0.36, 0.2), 'head'); m.bone('tash', HF.p(0, -0.4, -0.08), 'head')
    HP, KN, AN = {}, {}, {}
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
        HP[s], KN[s], AN[s] = V((0.42 * s, 0.08, 1.52)), V((0.60 * s, -0.26, 0.98)), V((0.68 * s, 0.06, 0.44))
        m.bone('leg' + L, HP[s], 'body'); m.bone('shin' + L, KN[s], 'leg' + L); m.bone('foot' + L, AN[s], 'shin' + L); plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)
    m.bone('bar', HA[-1], 'handR'); m.bone('clip', HA[1], 'handL')

    def log(a, b, prof, bone, seed, crack=None, n=11, rows=8, x=(1, 0, 0), ck=0.5):
        """A charred log from a to b. prof(u) -> radius; crack(u) 0..1 lets the fire inside show through its bark."""
        a, b = V(a), V(b); B = basis(b - a, x); Ln = (b - a).length; vs, fs, vc, hr = [], [], [], []

        def grey(q, k, u, c):                                                # ash lies on the ridges and wherever it faces up
            z_ = (B @ Vector((math.cos(q), math.sin(q), 0))).z; w = 0.62 * _sm(0.15, 0.85, z_ + 0.4 * noise.noise(Vector((q * 2, u * 5, seed)))) + (0.55 * _sm(-0.25, 0.25, noise.noise(Vector((q, u * 3.7, seed + 4)))) if k % 3 == 0 else 0)
            return mix(c, ASHL, min(0.72, w))
        for i in range(rows + 1):
            u = i / rows
            for k in range(n):
                q = math.tau * k / n; r = prof(u) * (1 + 0.10 * (1 if k % 3 == 0 else -0.4 if k % 3 == 1 else 0.1) + 0.12 * noise.noise(Vector((k * 1.7 + seed, u * 3.1, seed))))
                g = crack(u) if crack else 0.0; hole = g > 0 and noise.noise(Vector((math.cos(q) * 1.3 + seed, math.sin(q) * 1.3, u * 2.6 + seed * 0.7))) > ck - g * 0.55
                e = 0.05 * (1 if k % 2 else -1) * (i in (0, rows))
                vs.append(a + B @ Vector((r * math.cos(q) * (0.62 if hole else 1), r * math.sin(q) * (0.62 if hole else 1), Ln * u + e)))
                vc.append(grey(q, k, u, mix(COALD, BRK, max(0, min(0.8, 0.45 + 0.9 * noise.noise(Vector((q, u * 4, seed))))))) if not hole else CHAR); hr.append(hole)
        for i in range(rows):
            for k in range(n):
                k2 = (k + 1) % n; fs.append([i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k])
        fs.append(list(range(n))[::-1]); fs.append(list(range(rows * n, rows * n + n)))
        pc = push(m, vs, fs, COAL, bone, BK, 42); pc['vc'] = vc
        if any(hr):
            us = [i / rows for i in range(rows + 1) if any(hr[i * n:(i + 1) * n])]; u0, u1 = max(0.03, us[0] - 0.1), min(0.97, us[-1] + 0.1)
            coals(hot(rings(m, a + B @ Vector((0, 0, Ln * u0)), b - a, [(prof(u0 + (u1 - u0) * j / 4) * 0.84, Ln * (u1 - u0) * j / 4) for j in range(5)], None, ORA, bone, n=9, mat='fire', thr=180), lambda v: ramp([REDF, C('#ff6a12'), C('#ff8a1e')], 0.5 + 0.8 * noise.noise(v * 4))))
        return pc

    def ashen(pc, c, k=0.75):
        c = V(c); return hot(pc, lambda v: mix(mix(COALD, COAL, 0.7), ASHL, k * _sm(0.1, 0.9, (v - c).normalized().z + 0.55 * noise.noise(v * 3.7))))

    # ---- boots, wide apart, and two burnt trees to stand on
    for s, L in ((1, 'L'), (-1, 'R')):
        b = 'foot' + L; f = Fr((0.70 * s, -0.02, 0), (0, 0, 13 * s)); K = 1.2
        plate(m, Fr(f.o, f.r((-90, 0, 0))), [(x * K, y * K) for x, y in [(0.21, 0.42), (0.17, 0.12), (0.25, -0.2), (0.27, -0.42), (0.18, -0.62), (0, -0.7), (-0.18, -0.62), (-0.27, -0.42), (-0.25, -0.2), (-0.17, 0.12), (-0.21, 0.42), (-0.12, 0.5), (0.12, 0.5)]], 0.15, BLK, b, 0.035, mat=CL)
        m.ell(f.p(0, 0.30, 0.30), (0.27, 0.27, 0.23), BOOT, b, rot=f.R, fuse=None, sub=2); m.ell(f.p(0, -0.29, 0.26), (0.30, 0.42, 0.215), BOOT, b, rot=f.R, fuse=None, sub=2)
        rings(m, f.p(0, 0.11, 0.12), Z, [(0.32, 0), (0.35, 0.14), (0.31, 0.34), (0.32, 0.50), (0.365, 0.55), (0.365, 0.64), (0.32, 0.65), (0.2, 0.6), (0, 0.58)], [BOOT, BOOT, BOOT, BOOT, TAND, TAND, CHAR, CHAR], BOOT, b, n=14, mat=CL, thr=60)
        rings(m, f.p(0, -0.40, 0.245), f.d(0, -1, 0.04), [(0.325, 0.0), (0.325, 0.035), (0.30, 0.05), (0.292, 0.13), (0.245, 0.27), (0.15, 0.35), (0, 0.385)], [C('#a9b0b6'), C('#a9b0b6'), C('#62666e'), C('#62666e'), C('#767b83'), C('#767b83')], C('#62666e'), b, n=14, mat='srfw_iron', x=f.d(1, 0, 0), sq=0.70, thr=60)      # a dull steel cap with a worn rim, no higher than the boot
        for k in range(3):
            rbox(m, f.p(0, -0.24 + 0.085 * k, 0.5 + 0.075 * k), (0.34, 0.055, 0.045), TAN, b, rot=f.r((-35, 0, (-12, 12)[k % 2])), bevel=0.012, mat=CL)
        log(AN[s] + V((0, 0, 0.06)), KN[s] + V((0, 0, 0.1)), lambda u: 0.31 - 0.03 * u, 'shin' + L, 3.1 + s, None, rows=5)
        log(KN[s] - V((0, 0, 0.12)), HP[s] + V((0, 0, 0.2)), lambda u: 0.29 + 0.07 * u, 'leg' + L, 5.3 + s, lambda u: bump(u, -0.1, 0.15, 0.5), rows=6, ck=0.35)
        ashen(lump(m, KN[s] + V((0.01 * s, -0.12, 0.02)), (0.24, 0.2, 0.24), COAL, 'shin' + L, seed=11 + s, sub=2), KN[s] - V((0, 0, 0.06)))

    # ---- the drum: he is still in it, on braces
    DZ, DR = 1.24, 1.04

    def dent(v):
        a = math.atan2(v.x, -v.y); k = 1 - 0.09 * math.exp(-((a - 0.9) ** 2) / 0.12 - (v.z - DZ - 0.6) ** 2 / 0.03) - 0.07 * math.exp(-((a + 1.7) ** 2) / 0.1 - (v.z - DZ - 0.3) ** 2 / 0.03) + 0.012 * noise.noise(v * 2.3)
        return Vector((v.x * k, v.y * k + 0.04, v.z + 0.025 * math.sin(3 * a) * _sm(DZ + 0.75, DZ + 0.9, v.z)))
    prof = [(0.0, 0.02), (0.64, 0.0), (0.71, 0.0), (0.715, 0.05), (0.68, 0.08), (0.69, 0.32), (0.74, 0.35), (0.74, 0.40), (0.69, 0.43), (0.69, 0.68), (0.74, 0.71), (0.74, 0.76), (0.69, 0.79), (0.68, 0.98), (0.73, 1.0), (0.73, 1.06), (0.66, 1.07), (0.63, 0.94), (0.0, 0.9)]
    dc = [BLK, BLK, TEALD, TEALD, TEAL, TEAL, STL, TEAL, TEAL, STL, TEAL, STL, TEAL, TEALD, STL, STL, BLK, BLK]
    pc = rings(m, (0, 0.02, DZ), Z, [(r * DR, h * 0.86) for r, h in prof], dc, TEAL, 'body', n=28, mat=PW, thr=40, ); pc['shade'] = 0.5; pc['v'] = [dent(v) for v in pc['v']]
    for i, f in enumerate(pc['f']):
        z = sum(pc['v'][k].z for k in f) / len(f) - DZ; a = math.atan2(pc['v'][f[0]].x, pc['v'][f[0]].y)
        if pc['fc'][i] in (TEAL, TEALD):
            pc['fc'][i] = mix(pc['fc'][i], BLK, min(0.9, max(0, 0.55 * _sm(0.62, 0.9, z + 0.12 * math.sin(3 * a) + 0.08 * math.sin(7 * a)) + 0.5 * _sm(0.24, 0.06, z + 0.06 * math.sin(5 * a)))))
    for k in range(8):                                                       # vents punched with a crowbar: dull red, the fire is upstairs
        a = math.tau * (k + 0.5) / 8
        f = Fr((0.705 * math.sin(a), 0.04 - 0.705 * math.cos(a), DZ + 0.18), (0, 0, math.degrees(a))); pts = [(-0.055, -0.07), (0.055, -0.07), (0.03, 0.08), (-0.03, 0.08)]
        plate(m, f, [(x * 1.4, z * 1.3) for x, z in pts], 0.028, BLK, 'body', 0.012, mat=PW); hot(plate(m, Fr(f.p(0, -0.012, 0), f.R), pts, 0.03, REDF, 'body', 0.008, mat='fire'), lambda v: ramp([C('#ff6a14'), DEEP], (v.z - DZ - 0.1) / 0.17))
    sf = Fr((-0.22, -0.80, DZ + 0.50), (-3, 3, -13)); m.bone('sign', sf.p(0, 0, 0.27), 'body'); K = 1.18                  # the sign every site has, hung to one side so that the drum shows
    plate(m, sf, [(-0.42 * K, -0.23 * K), (0.42 * K, -0.23 * K), (0.42 * K, 0.23 * K), (-0.42 * K, 0.23 * K)], 0.035, WHT, 'sign', 0.012, mat=CL); plate(m, Fr(sf.p(-0.25 * K, -0.034, 0.0), sf.R), [(-0.125 * K, -0.17 * K), (0.125 * K, -0.17 * K), (0.125 * K, 0.17 * K), (-0.125 * K, 0.17 * K)], 0.012, BLK, 'sign', 0.004, mat=PW)
    txt(m, Fr(sf.p(-0.25 * K, 0, -0.11 * K), sf.R), '0', 0.25 * K, C('#ffb02a'), 'sign', mat='fire', lift=0.052, th=0.055); txt(m, Fr(sf.p(0.14 * K, 0, 0.03 * K), sf.R), 'DAYS', 0.135 * K, RED, 'sign', mat=CL, lift=0.041, w=0.44 * K, th=0.038); txt(m, Fr(sf.p(0.14 * K, 0, -0.16 * K), sf.R), 'NO FIRE', 0.12 * K, BLK, 'sign', mat=CL, lift=0.041, w=0.46 * K, th=0.028)
    dangle(m, ['sign'], sf.p(0, 0, -0.22), freq=1.6, damp=0.14, hang=0.9, lim=22)

    # ---- chest: four great plates of charcoal with the fire showing between them
    cy = lambda z: 0.05 - 0.22 * _sm(2.3, 3.2, z)                             # he hunches: the higher, the further forward
    pc = coals(hot(rings(m, (0, 0, 1.98), Z, [(0.5, 0), (0.6, 0.15), (0.82, 0.5), (0.98, 0.85), (0.9, 1.15), (0.55, 1.4), (0.3, 1.5)], None, ORA, 'chest', n=16, mat='fire', sq=0.6, thr=180), lambda v: ramp([C('#ff8a1c'), C('#ff6a12'), REDF], (v.z - 1.98) / 1.2)))
    pc['v'] = [V((v.x, v.y + cy(v.z), v.z)) for v in pc['v']]
    for k, (x, z, r, y) in enumerate(((0.33, 2.86, (0.36, 0.2, 0.29), -0.50), (-0.33, 2.84, (0.36, 0.2, 0.30), -0.50), (0.24, 2.38, (0.255, 0.18, 0.22), -0.42), (-0.25, 2.37, (0.26, 0.18, 0.23), -0.42))):
        lump(m, (x, y, z), r, COAL, 'chest', seed=k + 1, rot=(-14 if k < 2 else 8, 0, 9 * (-1) ** k), sub=2, cut=0.70, rough=0.10)
    for k, a in enumerate((118, 160, 205, 246)):                              # and across the back, where the vest has burnt away
        z = 2.42; q = rad(a); lump(m, (0.74 * math.sin(q), cy(z) - 0.5 * math.cos(q), z), (0.24, 0.24, 0.36), COAL, 'chest', seed=31 + k, sub=2, cut=0.75)

    # ---- the vest: 1.8 times as wide as the drum, clean enough to be seen across the hall, burnt only at the hem and the armholes
    PR = [(0.80, 0.62, 2.19), (0.85, 0.65, 2.30), (0.94, 0.70, 2.45), (1.05, 0.74, 2.62), (1.14, 0.76, 2.80), (1.17, 0.75, 2.96), (1.09, 0.67, 3.14), (0.84, 0.52, 3.28), (0.52, 0.38, 3.33)]; NR = len(PR) - 1
    A0, A1, NA = 13, 347, 56; g = []; FOLD = {}
    BOX = lambda c: math.copysign(abs(c) ** 0.74, c)                         # flat in front and behind, square at the sides: cloth over slabs of coal, not a balloon

    def fold(a, j):                                                          # broad folds, dragged from the armholes down to the zip and to the hem at the back
        f = min(a, 360 - a); w = _sm(1.2, 2.6, j) * _sm(7.4, 5.6, j) * 0.45 + 0.55; q = (j - 5.2) * 0.62 + (95 - f) * 0.030 if f < 95 else (j - 5.0) * 0.55 - (f - 95) * 0.038
        s_ = math.sin(q * 2.9 + 0.5); return w * (s_ if s_ < 0 else s_ ** 0.6) * (_sm(8, 26, f) if f < 95 else 0.55 * _sm(178, 130, f))

    for i in range(NA + 1):
        a = rad(A0 + (A1 - A0) * i / NA); ad = math.degrees(a); row = []
        bite = min(1.65, max(0, 0.30 + 0.16 * math.sin(a * 5.3 + 1) + 0.13 * math.sin(a * 11.7) + 1.25 * math.exp(-((ad - 232) / 15) ** 4) + 0.9 * math.exp(-((ad - 118) / 11) ** 4) + 0.45 * math.exp(-((ad - 60) / 8) ** 2) + 0.35 * math.exp(-((ad - 300) / 10) ** 2)))      # rows burnt off the hem, never as far as the tape
        for j in range(NR + 1):
            jj = min(NR, j + bite * max(0, 1 - j / 2.6)); q0 = int(min(NR - 0.001, jj)); w_ = jj - q0; rx, ry, z = (PR[q0][k] * (1 - w_) + PR[q0 + 1][k] * w_ for k in range(3))
            w = 1 + 0.03 * math.sin(a * 6 + j) * max(0, 1 - j / 3) + 0.05 * (j == 0); fo = fold(ad, jj); FOLD[(i, j)] = fo; w *= 0.985 + 0.052 * fo; row.append(V((rx * w * BOX(math.sin(a)), cy(z) - ry * w * BOX(math.cos(a)), z - 0.02 * fo)))
        g.append(row)

    def vs_(a, j, off=0.0):                                                  # a point on the vest: a in degrees, j a row (fractions welcome)
        u = max(0.0, min(NA - 1e-6, (a - A0) / (A1 - A0) * NA)); i = int(u); w = max(0.0, min(NR - 0.001, j)); q = int(w)
        p = g[i][q].lerp(g[i + 1][q], u - i).lerp(g[i][q + 1].lerp(g[i + 1][q + 1], u - i), w - q); n = V((math.sin(rad(a)), -math.cos(rad(a)), 0.25 + 0.5 * (j > 5.5))).normalized(); return p + n * off

    HOLES = ((52, 1.55, 0.15, 5), (304, 4.9, 0.17, 6), (72, 4.5, 0.12, 1), (262, 4.6, 0.14, 2), (292, 1.7, 0.11, 3), (150, 1.7, 0.12, 4))

    def scorch(a, j):
        b = noise.noise(Vector((a * 0.05, j * 0.8, 3.3))); hole = max(math.exp(-((a - h[0]) / 10) ** 2 - ((j - h[1]) / 0.8) ** 2) for h in HOLES); arm = max(math.exp(-((a - q) / 13) ** 2) for q in (92, 268)) * _sm(5.2, 6.4, j)
        return max(0, min(0.97, _sm(2.7, 0.6, j + 1.9 * b) + 0.9 * hole + 0.8 * arm + 0.85 * _sm(5.9, 7.7, j + 1.5 * b)))
    burnt = lambda c, q: mix(mix(c, C('#8a4a14'), _sm(0.05, 0.45, q)), CHAR, _sm(0.28, 0.72, q))      # it browns before it blackens
    pc = sheet(m, g, 0.05, LIME, 'chest', mat=CL); pc.pop('fc', None); nr = len(g[0]); no = (NA + 1) * nr; pc['shade'] = 0.55
    pc['vc'] = [tuple(x * (0.45 if k >= no else 1) for x in burnt(mix(LIME, LIMED, 0.45 + 0.8 * noise.noise(pc['v'][k] * 2.3)), scorch(A0 + (A1 - A0) * (k % no // nr) / NA, k % nr) + 0.16 * max(0, -FOLD[(k % no // nr, k % nr)]) + 0.12 * noise.noise(pc['v'][k] * 5.1) - 0.05)) for k in range(len(pc['v']))]
    hot(m.tube([g[i][0] + V((0, 0, -0.005)) for i in range(0, NA + 1)], [0.022 + 0.012 * math.sin(i * 2.1) for i in range(NA + 1)], ORA, 'chest', fuse=None, mat='fire', n=3, sub=1), lambda v: ramp([DEEP, REDF, C('#ff8a1c')], 0.5 + 1.1 * noise.noise(v * 3.3)))      # the hem still smoulders

    def tape(pts, wfn):
        """A strip of its own with straight edges: orange webbing and the bright band on it, dulled evenly, never in steps."""
        for wd, off, c_ in ((1.0, 0.030, C('#ff7a1e')), (0.66, 0.046, SILV)):
            pc = sheet(m, [[vs_(*wfn(p, -wd), off), vs_(*wfn(p, wd), off)] for p in pts], 0.026, c_, 'chest', mat=CL, grime=0.2); pc.pop('fc', None); pc['shade'] = 0.35; pc['vc'] = [mix(c_, CHAR, 0.10 + 0.16 * noise.noise(v * 1.7) + 0.72 * _sm(0.08, 0.42, noise.noise(v * 1.35 + V((3.1, 0, 1.7)))) + 0.55 * _sm(2.35, 2.22, v.z)) for v in pc['v']]
    tape([(A0 + 1 + (A1 - A0 - 2) * k / 36, 3.2) for k in range(37)], lambda p, s: (p[0], p[1] + 0.62 * s))
    for a in (33, 327, 134, 226):
        tape([(a, 3.7 + 3.9 * k / 7) for k in range(8)], lambda p, s: (p[0] + 6.4 * s * (1 + 0.14 * max(0, p[1] - 5)), p[1]))
    for a, j, r, sd in HOLES:                                                 # burn holes, still smouldering at the edge
        for off, k_, c_, mt in ((0.032, 1.3, ORA, 'fire'), (0.040, 1.0, C('#0f0b0a'), CL)):
            rr = [(r * k_ * (1 + 0.28 * math.sin(q * 2.3 + sd) + 0.16 * math.sin(q * 5.1 + sd * 2))) for q in range(10)]; c0 = vs_(a, j, off + 0.01); ps = [c0]
            for q in range(10):
                w = math.tau * q / 10; ps.append(vs_(a + math.degrees(rr[q] * math.cos(w) / 0.95), j + rr[q] * math.sin(w) / 0.17, off))
            n = c0 - V((0, 0, c0.z)); fs = [[0, 1 + q, 1 + (q + 1) % 10] for q in range(10)]; v0 = (ps[1] - ps[0]).cross(ps[2] - ps[0])
            push(m, ps, fs if v0.dot(n) > 0 else [x[::-1] for x in fs], c_, 'chest', mt, 180)
    for s in (1, -1):                                                        # braces in the opening, down to the drum
        m.tube([(0.23 * s, -0.66, 2.12), (0.20 * s, -0.72, 2.42), (0.19 * s, -0.78, 2.76), (0.24 * s, -0.72, 3.08), (0.30 * s, -0.4, 3.3)], [0.062] * 5, RED, 'chest', fuse=None, mat=CL, n=5, sub=3)
        rbox(m, (0.24 * s, -0.78, 2.10), (0.19, 0.06, 0.22), STL, 'body', rot=(-5, 0, 14 * s), bevel=0.025, mat=PW)
    bk = Fr((0, 0.70, 2.90), (3, 0, 180)); plate(m, bk, [(-0.62, -0.15), (0.62, -0.13), (0.6, 0.15), (0.2, 0.17), (-0.62, 0.16)], 0.03, BLK, 'chest', 0.01, mat=CL); txt(m, Fr(bk.p(0, 0, -0.085), bk.R), 'FOREMAN', 0.21, WHT, 'chest', mat=CL, lift=0.036, w=1.10, th=0.036)
    nt = Fr(vs_(53, 4.7, 0.035), (-14, 0, 53)); plate(m, nt, [(-0.17, -0.1), (0.17, -0.1), (0.17, 0.1), (-0.17, 0.1)], 0.025, WHT, 'chest', 0.006, mat=CL); plate(m, Fr(nt.p(0, -0.022, 0.06), nt.R), [(-0.17, -0.04), (0.17, -0.04), (0.17, 0.04), (-0.17, 0.04)], 0.008, RED, 'chest', 0.002, mat=CL); txt(m, Fr(nt.p(0, 0, -0.08), nt.R), 'HOT', 0.09, BLK, 'chest', mat=CL, lift=0.03, th=0.02)

    # ---- arms: two charred logs each, one split near the elbow; shoulders like boulders
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0 = SH[s], EL[s], HA[s]; d1 = (E0 - S0).normalized(); d2 = (H0 - E0).normalized()
        for k, (o, r) in enumerate((((0.10, 0, 0.04), (0.38, 0.40, 0.33)), ((0.22, -0.16, -0.16), (0.27, 0.29, 0.27)), ((0.10, 0.22, -0.12), (0.29, 0.28, 0.27)))):
            ashen(lump(m, S0 + V((o[0] * s, o[1], o[2])), r, COAL, 'arm' + L, seed=20 + 5 * k + s, rot=(0, 25 * s, 0)), S0 + V((o[0] * s, o[1], o[2])))
        so = V((0.72 * s, -0.05, 0.70)).normalized(); pc = rings(m, S0 + V((0.09 * s, 0, 0.0)) + so * 0.02, so, [(q_ * (1 if s > 0 else 0.9), z_ * (1 if s > 0 else 0.86)) for q_, z_ in ((0.47, -0.10), (0.49, -0.02), (0.47, 0.13), (0.42, 0.24), (0.27, 0.39), (0.0, 0.45))], None, LIME, 'arm' + L, n=20, mat=CL, thr=80, cap=False); pc['shade'] = 0.5      # what is left of the sleeves
        cb = basis(so)

        def wob(v, s=s, S0=S0, cb=cb):                                       # cloth over coal: flat on top, dragged in three folds, never a ball
            q = cb.transposed() @ (v - S0); a = math.atan2(q.y, q.x); r = math.hypot(q.x, q.y); f = math.sin(3 * a + s + 3.2 * q.z); return S0 + cb @ Vector((q.x * (1 + 0.055 * f), q.y * (1 + 0.055 * f), min(q.z, 0.41 + 0.10 * q.z) - 0.035 * f * _sm(0.1, 0.4, r)))
        pc['v'] = [wob(v + so * (0.10 * math.sin(i * 2.4 + s) + 0.05 * math.sin(i * 5.1)) if i < 20 else v) for i, v in enumerate(pc['v'])]; rim_ = pc['v'][:20]
        push(m, [S0 + (v - S0) * 0.93 for v in pc['v']], [f[::-1] for f in pc['f']], CHAR, 'arm' + L, CL, 80)      # it has a lining, and a hem that still burns
        hot(m.tube(rim_ + rim_[:1], [0.018 + 0.012 * math.sin(i * 1.9) for i in range(21)], ORA, 'arm' + L, fuse=None, mat='fire', n=3, sub=1), lambda v: ramp([DEEP, REDF, C('#ff8a1c')], 0.5 + 1.1 * noise.noise(v * 3.3))); soot = lambda c, v, S0=S0, so=so, s=s: burnt(c, 0.95 * _sm(0.13, -0.10, (v - S0).dot(so) + 0.10 * noise.noise(v * 3.0)) + 0.55 * noise.noise(v * 2.1 + Vector((s, 0, 0))) + 0.05)
        hot(pc, lambda v: soot(LIME, v)); k_ = 1 if s > 0 else 0.9               # soot in patches, up from the torn edge; the reflective band is its own strip
        for q0, q1, e_, c_ in ((0.03, 0.20, 0.022, C('#ff7a1e')), (0.06, 0.17, 0.036, SILV)):
            rr_ = lambda z: 0.47 - 0.05 * _sm(0.13, 0.24, z) if z > 0.13 else 0.49 - 0.02 * _sm(-0.02, 0.13, z)
            pc = rings(m, S0 + V((0.09 * s, 0, 0.0)) + so * 0.02, so, [((rr_(q) + e_) * k_, q * k_) for q in (q0, (q0 + q1) / 2, q1)], None, c_, 'arm' + L, n=20, mat=CL, thr=80, cap=False); pc['shade'] = 0.4; pc['v'] = [wob(v) for v in pc['v']]; hot(pc, lambda v, c_=c_: mix(c_, CHAR, 0.10 + 0.70 * _sm(0.05, 0.4, noise.noise(v * 1.7 + V((s, 2, 0))))))
        log(S0, E0 + d1 * 0.06, lambda u: 0.26 - 0.03 * u, 'arm' + L, 7.7 + s, None, rows=5)
        log(E0 - d2 * 0.16, H0 - d2 * 0.16, lambda u: 0.24 + 0.09 * math.sin(math.pi * min(1, u * 1.15)) ** 1.0, 'fore' + L, 9.1 + 3 * s, lambda u: bump(u, -0.05, 0.22, 0.62), rows=8, ck=0.36)
        ashen(lump(m, E0, 0.27, COAL, 'fore' + L, seed=70 + s, cut=0.8), E0)
        for k, (u, an) in enumerate(((0.3, 50), (0.55, 200))):                # snapped-off branches
            q = basis(d2) @ Vector((math.cos(rad(an * s)), math.sin(rad(an * s)), 0.35)); p = E0.lerp(H0, u); m.cone(p + q * 0.2, p + q * (0.5 - 0.1 * k), 0.085, 0.055, BRK, 'fore' + L, n=6, mat=BK)
        P0 = E0.lerp(H0, 0.68); m.torus(P0, 0.325, 0.036, STL, 'fore' + L, rot=basis(d2), n=14, m=5, mat=PW)
        rings(m, H0 - d2 * 0.34, d2, [(0.0, 0.03), (0.30, 0.03), (0.37, -0.02), (0.38, 0.05), (0.26, 0.26), (0.21, 0.31)], [CHAR, CHAR, RED, TAN, TAN], TAN, 'fore' + L, n=14, mat=CL); m.ell(H0 - d2 * 0.05, 0.235, TAN, 'fore' + L, fuse=None, mat=CL, sub=2)
    tongue(m, [SH[1] + V(o) for o in ((0.05, 0.12, 0.18), (0.24, 0.26, 0.5), (0.20, 0.34, 0.85), (0.42, 0.44, 1.2))], 0.27, fb('sfL', SH[1] + V((0.05, 0.15, 0.2)), 'armL', 0.7), forks=((0.35, (0.55, 0.2, 0.6), 0.5, 0.6),))
    tongue(m, [SH[-1] + V(o) for o in ((-0.12, 0.2, 0.12), (-0.34, 0.36, 0.34), (-0.36, 0.48, 0.62), (-0.55, 0.6, 0.85))], 0.2, fb('sfR', SH[-1] + V((-0.1, 0.2, 0.15)), 'armR', 0.7))

    # ---- crowbar, white hot at the business end, carried on the shoulder
    h = HA[-1]; ax = V((-0.26, 0.88, 0.38)).normalized(); B0, B1 = h - ax * 0.62, h + ax * 1.95
    fw = V((-0.40, 0.0, 0.92)); fw = (fw - ax * fw.dot(ax)).normalized(); wd = ax.cross(fw)
    IRN = C('#2c2a30'); heat = lambda v: ramp([IRN, IRN, IRN, C('#4a1a12'), DEEP, REDF, C('#ff8a1c'), C('#ffd868'), WHITEHOT, WHITEHOT, WHITEHOT, WHITEHOT], ((v - B0).dot(ax) - 0.3) / 2.75)
    path = [B0, h, h + ax * 1.0, B1, B1 + ax * 0.32 + fw * 0.06, B1 + ax * 0.50 + fw * 0.32, B1 + ax * 0.40 + fw * 0.66]
    hot(m.tube(path, [0.09, 0.09, 0.09, 0.095, 0.10, 0.10, 0.095], IRN, 'bar', fuse=None, mat='fire', n=7, sub=4, thr=50), heat)
    for s in (1, -1):                                                        # the split claw
        c0 = path[-1]; dd = (fw * 0.85 - ax * 0.55 + wd * 0.30 * s).normalized(); hot(beam(m, c0 - dd * 0.08 + wd * 0.035 * s, c0 + dd * 0.42 + wd * 0.05 * s, 0.13, 0.09, YEL, 'bar', side=wd, bevel=0.025, mat='fire', w1=0.3, seg=0.14), lambda v: WHITEHOT)
    hot(beam(m, B0 + ax * 0.04, B0 - ax * 0.24 + fw * 0.06, 0.22, 0.08, IRN, 'bar', side=wd, bevel=0.025, mat='fire', w1=0.8), lambda v: IRN)
    G = basis(ax, tuple(-fw)); rbox(m, h, (0.35, 0.33, 0.50), TAN, 'handR', rot=G, bevel=0.09, mat=CL, seg=0.25)
    for k in range(4):
        o = h + ax * (0.19 - 0.128 * k); m.cap(o + wd * -0.17 + fw * 0.15, o + wd * 0.16 + fw * 0.19, 0.082, 0.076, TAN, 'handR', fuse=None, mat=CL, n=7)
    m.cap(h - fw * 0.05 + wd * 0.13 + ax * 0.15, h + fw * 0.17 + wd * 0.17 + ax * 0.33, 0.085, 0.07, TAND, 'handR', fuse=None, mat=CL, n=7)

    # ---- the clipboard: held up for you to read, by its bottom corner, while it burns
    KF = Fr(HA[1] + V((-0.25, -0.08, 0.60)), (-25, 6, 6)); W_, H_ = 0.50, 0.64
    plate(m, KF, [(-W_, -H_), (W_, -H_), (W_, H_ - 0.3), (W_ - 0.09, H_ - 0.17), (W_ - 0.16, H_ - 0.22), (W_ - 0.26, H_), (-W_, H_)], 0.05, C('#7a4a26'), 'clip', 0.016, mat=CL)
    pp = [(-0.44, -0.40), (-0.36, -0.55), (0.30, -0.57), (0.44, -0.52), (0.44, 0.16), (0.35, 0.24), (0.38, 0.33), (0.24, 0.40), (0.20, 0.54), (-0.44, 0.54)]; f2 = Fr(KF.p(0, -0.05, 0), KF.R)
    pc = plate(m, f2, pp, 0.024, PAP, 'clip', 0.007, mat=CL, cells=0.16); cn = f2.p(0.46, 0, 0.50); cn2 = f2.p(-0.44, 0, -0.56)
    hot(pc, lambda v: mix(PAP, mix(C('#8a4a1c'), CHAR, _sm(0.36, 0.2, (v - cn).length)), 0.97 * max(_sm(0.56, 0.26, (v - cn).length), 0.8 * _sm(0.24, 0.1, (v - cn2).length))))
    txt(m, Fr(f2.p(-0.06, 0, 0.10), f2.R), 'SAFETY', 0.20, RED, 'clip', mat=CL, lift=0.033, w=0.66, th=0.046); txt(m, Fr(f2.p(-0.02, 0, -0.17), f2.R), 'FIRST', 0.23, BLK, 'clip', mat=CL, lift=0.033, w=0.74, th=0.052)
    for k in range(2):                                                       # and the list: two ticks
        z = -0.32 - 0.13 * k; flat(m, f2, [[(-0.10, z), (0.10 - 0.06 * k, z), (0.10 - 0.06 * k, z + 0.035), (-0.10, z + 0.035)]], BLK, 'clip', CL, 0.03); flat(m, f2, [[(-0.30, z + 0.05), (-0.25, z - 0.01), (-0.15, z + 0.12), (-0.25, z + 0.045)]], C('#2f8a3a'), 'clip', CL, 0.034)
    rbox(m, KF.p(-0.04, -0.085, H_ - 0.05), (0.52, 0.09, 0.14), STL, 'clip', rot=KF.R, bevel=0.028, mat=PW); m.cyl(KF.p(-0.2, -0.07, H_ + 0.04), KF.p(0.12, -0.07, H_ + 0.04), 0.045, C('#6d747b'), 'clip', n=8, mat=PW)
    tongue(m, [KF.p(0.36, 0.03, 0.40), KF.p(0.42, 0.06, 0.68), KF.p(0.28, 0.08, 0.96), KF.p(0.42, 0.1, 1.28)], 0.19, fb('pf0', KF.p(0.34, 0, 0.32), 'clip', 1.0), forks=((0.3, (0.5, 0, 0.7), 0.4, 0.6),))
    curtain(m, KF.p(0.20, -0.075, 0.42), KF.p(0.46, -0.075, 0.30), 0.22, 'clip', nx=5, seed=3)
    H = HA[1]; m.ell(H + V((0.0, 0.10, 0.0)), (0.26, 0.23, 0.22), TAN, 'handL', fuse=None, mat=CL)
    for k in range(4):                                                       # fingers behind the board, a thumb on the corner
        o = KF.p(0.24 - 0.0 * k, 0.07, -0.54 + 0.125 * k); m.cap(H + V((0.08, 0.10, -0.12 + 0.08 * k)), o, 0.082, 0.07, TAN, 'handL', fuse=None, mat=CL, n=7)
    m.cap(H + V((0.12, -0.02, 0.02)), KF.p(0.33, -0.12, -0.42), 0.09, 0.07, TAND, 'handL', fuse=None, mat=CL, n=7)

    # ---- head: a face of embers with charcoal brows
    pc = rings(m, HF.p(0, 0.02, -0.46), HF.d(0, 0, 1), [(0.22, -0.05), (0.33, 0.06), (0.43, 0.25), (0.455, 0.45), (0.42, 0.65), (0.36, 0.86), (0.0, 0.95)], None, ORA, 'core', n=18, mat='fire', x=HF.d(1, 0, 0), sq=0.95, thr=180)
    coals(hot(pc, lambda v: ramp([REDF, C('#ff7614'), C('#ff8a1e'), C('#ff7614'), C('#ff7614'), C('#3a130a'), C('#1a0d0a'), C('#1a0d0a')], ((HF.R.transposed() @ (v - HF.o)).z + 0.5) / 1.05)), soft=True)
    def lid(u):                                                              # the eye between its corners: (low, high)
        return -0.045 - 0.075 * math.sin(math.pi * min(1, u * 1.15) ** 0.8) + 0.13 * _sm(0.55, 1, u), 0.065 + 0.135 * u ** 0.8 - 0.045 * _sm(0.75, 1, u)

    def onhead(s, th, z, r):
        a = rad(th); return HF.p(r * math.sin(a) * s, 0.02 - 0.96 * r * math.cos(a), z)
    for s in (1, -1):                                                        # white heat wrapped round the side of the head, so that he glares at you from there too
        vs, fs, vc, NU, NV = [], [], [], 10, 4
        for i in range(NU + 1):
            u = i / NU; lo, hi = lid(u)
            for j in range(NV + 1):
                w = j / NV; e = 4 * w * (1 - w); vs.append(onhead(s, 7 + 60 * u, lo + (hi - lo) * w, 0.462 + 0.034 * e)); q = max(1 - e, abs(u - 0.42) * 1.5 - 0.25); vc.append(ramp([C('#fffbe6'), C('#fff6d2'), C('#ffe27a'), C('#ffa21c')], q * 0.95))
        for i in range(NU):
            for j in range(NV):
                q = [i * (NV + 1) + j, (i + 1) * (NV + 1) + j, (i + 1) * (NV + 1) + j + 1, i * (NV + 1) + j + 1]; fs.append(q if s > 0 else q[::-1])
        push(m, vs, fs, WHITEHOT, 'eyes', 'fire', 180)['vc'] = vc
        u = 0.36; lo, hi = lid(u); sl = [(0.0, lo + 0.012), (1.5, lo * 0.45 + hi * 0.55), (0.0, hi - 0.004), (-1.5, lo * 0.45 + hi * 0.55)]; q = [0, 1, 2, 3]      # a slit, no more
        hot(push(m, [onhead(s, 7 + 60 * u + a, z, 0.462 + (0.044 if a else 0.012)) for a, z in sl], [q if s > 0 else q[::-1]], DEEP, 'eyes', 'fire', 180), lambda v: C('#7a1204'))
        m.tube([onhead(s, 7 + 60 * u, lid(u)[0] - 0.012, 0.475) for u in (0, 0.22, 0.45, 0.7, 0.96)], [0.018, 0.024, 0.026, 0.022, 0.012], COALD, 'head', fuse=None, mat=BK, n=5, sub=2, thr=60)
        pb = [HF.p(0.015 * s, -0.475, 0.135), HF.p(0.17 * s, -0.48, 0.215), HF.p(0.35 * s, -0.405, 0.305), HF.p(0.50 * s, -0.25, 0.385)]      # brows down to the nose
        m.tube(pb, [0.040, 0.058, 0.052, 0.018], COALD, 'brows', fuse=None, mat=BK, n=6, sub=2, thr=40)
        for k in range(2):                                                   # walrus moustache, singed at the ends, clear of the beard
            z = -0.105 - 0.026 * k; pts = [HF.p(0.0, -0.49, z), HF.p(0.15 * s, -0.54, z - 0.035), HF.p((0.33 + 0.02 * k) * s, -0.47, z - 0.085), HF.p((0.50 - 0.05 * k) * s, -0.35, z - 0.04 - 0.04 * k), HF.p((0.60 - 0.1 * k) * s, -0.28, z + (0.13, -0.06)[k])]
            pc = m.tube(pts, [0.026, 0.052, 0.056, 0.040, 0.014], COALD, 'tash', fuse=None, mat='fire', n=6, sub=3, thr=60); tp = pts[-1]
            ql = [HF.R.transposed() @ (p - HF.o) for p in pts]

            def lit(v, tp=tp, ql=ql, k=k):                                   # singed at the ends, and lit along the top by what is behind it
                q = HF.R.transposed() @ (v - HF.o); i = min(range(len(ql) - 1), key=lambda i: abs(abs(q.x) - (abs(ql[i].x) + abs(ql[i + 1].x)) / 2)); u = max(0, min(1, (abs(q.x) - abs(ql[i].x)) / max(1e-4, abs(ql[i + 1].x) - abs(ql[i].x)))); up_ = q.z - (ql[i].z * (1 - u) + ql[i + 1].z * u)
                return mix(ramp([C('#ff8a1c'), DEEP, C('#2a1a16'), C('#1c1413'), C('#1c1413'), C('#1c1413')], (v - tp).length / 0.45), C('#ff7a18'), 0.95 * _sm(0.012, 0.034, up_) if k == 0 else 0)
            hot(pc, lit)
        lump(m, HF.p(0.33 * s, -0.16, -0.40), (0.14, 0.23, 0.15), COAL, 'jaw', seed=53 + s, rot=HF.R)
    lump(m, HF.p(0, -0.50, 0.0), (0.085, 0.12, 0.09), COAL, 'head', seed=50, rot=HF.R)
    coals(hot(rings(m, HF.p(0, -0.30, -0.31), HF.d(0, -1, 0), [(0.0, 0.0), (0.30, 0.0), (0.285, 0.10), (0.18, 0.15), (0, 0.16)], None, YEL, 'head', n=12, mat='fire', x=HF.d(1, 0, 0), sq=0.62), lambda v: ramp([WHITEHOT, YEL, ORA], (HF.p(0, -0.42, -0.28) - v).length / 0.36)), soft=True)      # the furnace behind the teeth
    lump(m, HF.p(0, -0.28, -0.50), (0.34, 0.25, 0.115), COAL, 'jaw', seed=51, rot=HF.R); lump(m, HF.p(0.0, -0.47, -0.50), (0.17, 0.10, 0.10), COAL, 'jaw', seed=52, rot=HF.R)
    for k in range(5):
        x = -0.24 + 0.12 * k; q = HF.p(x, -0.47 + 0.35 * x * x, -0.43); m.cone(q, q + HF.d(0.05 * jig(k), 0, 1) * (0.13 + 0.05 * (k % 2)), 0.055, 0.012, COALD, 'jaw', n=5, mat=BK)      # lower teeth, black against the fire
    fp = [HF.p(-0.22, -0.46, -0.30), HF.p(-0.50, -0.84, -0.33)]; dr = (fp[1] - fp[0]); m.cyl(fp[0], fp[0] + dr * 0.82, 0.055, RED, 'jaw', n=8, mat=CL); hot(m.cyl(fp[0] + dr * 0.8, fp[1], 0.058, WHITEHOT, 'jaw', n=8, mat='fire'), lambda v: WHITEHOT)      # a road flare for a cigar
    tongue(m, [fp[1], fp[1] + V((-0.02, 0, 0.12)), fp[1] + V((-0.08, 0.02, 0.24)), fp[1] + V((-0.06, 0.04, 0.38))], 0.075, fb('flare', fp[1], 'jaw', 1.2), st=6, n=6)

    # ---- hair: one blaze. Below the brim it rolls out and up round the hat; the mane has gone through the crown
    # hat brim radius 0.625 at local z 0.37: everything here keeps outside it
    for s in (1, -1):
        L = 'L' if s > 0 else 'R'
        n0 = fb('hs' + L, HF.p(0.38 * s, 0.05, -0.2), 'head', 0.4); n1 = fb('ht' + L, HF.p(0.95 * s, 0.1, 0.3), n0, 0.8)
        tongue(m, [HF.p(0.30 * s, 0.32, -0.20), HF.p(0.70 * s, 0.38, -0.08), HF.p(1.00 * s, 0.44, 0.28), HF.p(0.98 * s, 0.46, 0.72), HF.p(1.26 * s, 0.54, 1.22)], 0.31, n0, tip=n1, side=(0, 1, 0), forks=((0.42, (0.75 * s, 0.05, 0.35), 0.55, 0.62), (0.62, (-0.12 * s, 0, 0.7), 0.45, 0.6)))
        tongue(m, [HF.p(0.36 * s, 0.14, 0.14), HF.p(0.62 * s, 0.14, 0.17), HF.p(0.80 * s, 0.18, 0.46), HF.p(0.74 * s, 0.26, 0.80), HF.p(0.96 * s, 0.36, 1.14)], 0.17, fb('tm' + L, HF.p(0.42 * s, -0.04, 0.15), 'head', 0.7), side=(0, 1, 0), forks=((0.45, (0.8 * s, 0, 0.35), 0.40, 0.6),))      # it licks out from under the brim, on both sides of his face
        tongue(m, [HF.p(0.24 * s, 0.22, -0.34), HF.p(0.62 * s, 0.32, -0.28), HF.p(0.90 * s, 0.42, -0.02), HF.p(1.18 * s, 0.50, 0.10)], 0.18, n0, side=(0, 1, 0))
        tongue(m, [HF.p(0.20 * s, 0.26, -0.24), HF.p(0.50 * s, 0.66, -0.10), HF.p(0.72 * s, 0.92, 0.16), HF.p(0.80 * s, 1.14, 0.42)], 0.25, fb('hn' + L, HF.p(0.3 * s, 0.3, -0.2), 'head', 0.4), side=(0, 0, 1), forks=((0.5, (0.35 * s, 0.4, 0.3), 0.4, 0.6),))
    tongue(m, [HF.p(0, 0.26, -0.16), HF.p(0.05, 0.66, -0.06), HF.p(-0.05, 0.90, 0.14), HF.p(0.06, 1.16, 0.34)], 0.22, fb('hnM', HF.p(0, 0.3, -0.2), 'head', 0.4), side=(1, 0, 0))

    # ---- the hat, and the hole in it
    d = HT.d(0, 0, 1); xh = HT.d(1, 0, 0); HB = C('#8a3a16'); RX, RY, RZ, NH = 0.50, 0.585, 0.49, 40; SN = noise.noise
    dome = lambda a, ph, e=0.0: Vector(((RX + e) * math.cos(ph) * math.sin(a), -(RY + e) * math.cos(ph) * math.cos(a), 0.03 + (RZ + e) * math.sin(ph)))      # a: round it from the front, ph: up it
    PH = [rad(x) for x in (0, 8, 18, 28, 37, 44, 48)]; TT = (0.24, 0.09, 0.27, 0.13, 0.20)      # five great splinters where it blew
    vs, vc, fs = [], [], []
    for j, ph in enumerate(PH):
        for k in range(NH):
            a = math.tau * k / NH; p = dome(a, ph); x = (k / NH * 5) % 5; u = x % 1; tri = 1 - abs(2 * u - 1)
            if j == len(PH) - 1:
                h_ = TT[int(x)] * tri - 0.05 * (1 - tri); up_ = Vector((-0.30 * math.sin(a), 0.30 * math.cos(a), 1)).normalized(); p += up_ * h_ + Vector((math.sin(a), -math.cos(a), 0)) * (0.10 * tri)
            vs.append(HT.o + HT.R @ p); vc.append(mix(WHT, CHAR, 0.92 * _sm(4.3, 5.9, j + 0.7 * SN(p * 7) - 0.4 * tri * (j == 6))))
    for j in range(len(PH) - 1):
        for k in range(NH):
            k2 = (k + 1) % NH; fs.append([j * NH + k, (j + 0) * NH + k2, (j + 1) * NH + k2, (j + 1) * NH + k])
    n0_ = (vs[fs[0][1]] - vs[fs[0][0]]).cross(vs[fs[0][3]] - vs[fs[0][0]]); fs = fs if n0_.dot(vs[0] - HT.o) > 0 else [f[::-1] for f in fs]
    pc = push(m, vs, fs, WHT, 'hat', HM, 60, grime=0.15); pc['vc'] = vc; pc['shade'] = 0.4
    pc = push(m, [HT.o + (v - HT.o) * 0.955 for v in vs], [f[::-1] for f in fs], CHAR, 'hat', HM, 60)

    def band(ph0, ph1, e, col):                                              # paint that goes round it, raised a hair so its edges are true
        vv = [HT.o + HT.R @ dome(math.tau * k / NH, ph, e) for ph in (ph0, (ph0 + ph1) / 2, ph1) for k in range(NH)]; ff = [[j * NH + k, j * NH + (k + 1) % NH, (j + 1) * NH + (k + 1) % NH, (j + 1) * NH + k] for j in range(2) for k in range(NH)]
        nn = (vv[1] - vv[0]).cross(vv[NH] - vv[0]); q = push(m, vv, ff if nn.dot(vv[0] - HT.o) > 0 else [f[::-1] for f in ff], col, 'hat', HM, 180, grime=0.1, wear=0); q['shade'] = 0.3
    band(rad(3), rad(17), 0.010, RED)

    def rib(x0, w, h, p0, p1, back):                                         # pressed ridge along the crown at x0: flat top, steep sides
        vv, N_ = [], 7
        for i in range(N_ + 1):
            q = rad(p0 + (p1 - p0) * i / N_); en = 0.25 if i in (0, N_) else 1.0
            for dx, dh in ((-w / 2, -0.01), (-w / 2 + h * 0.5, h * en), (w / 2 - h * 0.5, h * en), (w / 2, -0.01)):
                x = x0 + dx; k_ = math.sqrt(1 - (x / RX) ** 2); p = Vector((x, (1 if back else -1) * RY * k_ * math.cos(q), RZ * k_ * math.sin(q))); n = Vector((p.x / RX ** 2, p.y / RY ** 2, p.z / RZ ** 2)).normalized(); vv.append(HT.o + HT.R @ (p + n * dh + Vector((0, 0, 0.03))))
        ff = [[i * 4 + k, i * 4 + k + 1, (i + 1) * 4 + k + 1, (i + 1) * 4 + k] for i in range(N_) for k in range(3)]; nn = (vv[2] - vv[1]).cross(vv[5] - vv[1]); ff = ff if nn.dot(vv[1] - HT.o) > 0 else [f[::-1] for f in ff]
        q = push(m, vv, ff, WHT, 'hat', HM, 30, grime=0.1); q['shade'] = 0.3; q['vc'] = [mix(WHT, CHAR, 0.9 * _sm(p1 - 9, p1 + 1, p0 + (p1 - p0) * (i // 4) / N_)) for i in range(len(vv))]
    for bk_ in (False, True):
        rib(0.0, 0.17, 0.050, 19, 46, bk_)
        for sx in (-1, 1):
            rib(0.245 * sx, 0.085, 0.034, 19, 45, bk_)
    pk = lambda v: v + HT.R @ (Vector((0, -1, -0.10)) * (0.20 * max(0.0, -(HT.R.transposed() @ (v - HT.o)).normalized().y) ** 2.5))      # the brim runs out to a short peak in front

    pc = rings(m, HT.o, d, [(0.48, 0.0), (0.535, -0.028), (0.578, -0.026), (0.590, 0.0), (0.575, 0.022), (0.505, 0.042)], [HB, HB, WHT, WHT, WHT], WHT, 'hat', n=NH, mat=HM, x=xh, sq=1.17, thr=60, cap=False); pc['grime'] = 0.15; pc['shade'] = 0.4
    pc['v'] = [pk(v) if i >= NH else v for i, v in enumerate(pc['v'])]
    pc = rings(m, HT.p(0, 0, -0.035), d, [(0.40, 0.0), (0.545, -0.010), (0.576, -0.012)], None, ORA, 'hat', n=NH, mat='fire', x=xh, sq=1.17, cap=False); pc['v'] = [pk(v) if i >= NH else v for i, v in enumerate(pc['v'])]
    pc.pop('fc', None); pc['vc'] = [C('#22120d') if i < 2 * NH else C('#a8481a') for i in range(len(pc['v']))]; hot(rings(m, HT.p(0, 0, 0.17), d, [(0.0, 0.0), (0.47, 0.0), (0.47, 0.01)], None, CHAR, 'hat', n=16, mat='fire', x=xh, sq=1.15, cap=False), lambda v: C('#1a100d'))      # the brim's underside: brown, with the fire only on its lip
    pc = rings(m, HT.p(0, 0, -0.10), d, [(0.462, 0.0), (0.478, 0.02), (0.478, 0.085), (0.462, 0.105)], None, C('#c39a5e'), 'hat', n=24, mat=CL, x=xh, sq=1.10, thr=80, cap=False); pc['shade'] = 0.5      # the headband, sweated through
    for k in range(6):                                                       # and the webbing that goes up from it
        a = math.tau * (k + 0.5) / 6; p0, p1 = (Vector((0.462 * math.sin(a), -0.51 * math.cos(a), -0.02)), Vector((0.36 * math.sin(a), -0.42 * math.cos(a), 0.28))); beam(m, HT.o + HT.R @ p0, HT.o + HT.R @ p1, 0.085, 0.014, C('#d8b67c'), 'hat', side=HT.R @ Vector((math.cos(a), math.sin(a), 0)), bevel=0.004, mat=CL)
    bf = Fr(HT.p(0, -0.585, 0.20), HT.r((-24, 0, 0))); K = 1.12
    for k_, th_, c_, y_ in ((1.16, 0.02, WHT, 0.012), (1.0, 0.03, RED, 0.0)):
        plate(m, Fr(bf.p(0, y_, 0), bf.R), [(x * K * k_, z * K * k_) for x, z in [(-0.17, -0.10), (0, -0.17), (0.17, -0.10), (0.17, 0.12), (-0.17, 0.12)]], th_, c_, 'hat', 0.008, mat=HM, wear=0)
    txt(m, Fr(bf.p(0, 0, -0.105), bf.R), 'V', 0.19, YEL, 'hat', mat=HM, lift=0.036, th=0.048)
    hot(rings(m, HT.p(0, 0, 0.24), d, [(0.36, 0), (0.26, 0.1), (0, 0.16)], None, YEL, 'hat', n=12, mat='fire', sq=1.1, x=xh, thr=180), lambda v: YEL)
    o = HT.p(0, 0.02, 0.26); n0 = fb('mn0', o, 'hat', 0.45); n1 = fb('mn1', HT.p(0.02, 0.16, 1.05), n0, 0.8)      # the blaze: one great S leaning back, a lesser one on either side
    tongue(m, [HT.p(0, 0.04, 0.22), HT.p(-0.26, 0.08, 0.70), HT.p(0.20, 0.22, 1.24), HT.p(-0.12, 0.46, 1.80), HT.p(0.24, 0.76, 2.34)], 0.38, n0, tip=n1, n=10, st=12, a0=0.05, forks=((0.30, (0.65, 0.05, 0.55), 0.85, 0.66), (0.50, (-0.60, 0.1, 0.55), 0.78, 0.62), (0.68, (0.5, 0.2, 0.6), 0.5, 0.5)))
    tongue(m, [HT.p(0.20, 0.0, 0.24), HT.p(0.52, 0.02, 0.58), HT.p(0.44, 0.12, 1.02), HT.p(0.86, 0.30, 1.56)], 0.24, fb('mn2', HT.p(0.14, 0, 0.3), 'hat', 0.8), a0=0.17, n=10, st=9, forks=((0.42, (0.7, -0.1, 0.4), 0.46, 0.7),))
    tongue(m, [HT.p(-0.20, 0.02, 0.24), HT.p(-0.56, 0.05, 0.56), HT.p(-0.46, 0.16, 1.04), HT.p(-0.92, 0.34, 1.68)], 0.24, fb('mn3', HT.p(-0.14, 0, 0.3), 'hat', 0.8), a0=0.17, n=10, st=9, forks=((0.40, (-0.7, -0.1, 0.4), 0.46, 0.7),))
    tongue(m, [HT.p(0.0, 0.18, 0.24), HT.p(0.05, 0.44, 0.60), HT.p(-0.10, 0.60, 0.98), HT.p(0.10, 0.92, 1.40)], 0.25, fb('mn4', HT.p(0, 0.15, 0.3), 'hat', 0.8), a0=0.08)
    tongue(m, [HT.p(0.10, -0.16, 0.26), HT.p(0.20, -0.22, 0.52), HT.p(0.06, -0.18, 0.80), HT.p(0.22, -0.10, 1.10)], 0.15, 'mn2', a0=0.10, n=7, st=7)
    LK = []
    for k, (x, y, z) in enumerate(((0.24, 0.3, 1.6), (-0.36, 0.3, 1.4), (0.04, 0.5, 1.9))):      # licks that tear loose and rise
        p = HT.p(x, y, z); b = 'lk%d' % k; m.bone(b, p, 'hat'); LK.append(b); tongue(m, [p + V((0, 0, -0.17)), p + V((0.06, 0, -0.02)), p + V((-0.03, 0, 0.12)), p + V((0.05, 0, 0.3))], 0.12, b, a0=0.18, n=6, st=6)
    # a tongue out of the drum behind each hip, and one at the small of the back
    for k, (a, L_, r) in enumerate(((104, 0.62, 0.19), (246, 0.95, 0.27))):
        dr = V((math.sin(rad(a)), -math.cos(rad(a)), 0)); p = V((0, 0.05, 2.02)) + dr * 0.52; tongue(m, [p, p + dr * 0.24 + Z * L_ * 0.32, p + dr * 0.30 + Z * L_ * 0.68, p + dr * 0.46 + Z * L_], r, fb('rf%d' % k, p, 'body', 0.8), side=dr.cross(Z))

    swell(m, ['head', 'hat', 'core', 'jaw', 'eyes', 'brows', 'tash', 'flare', 'hsL', 'hsR', 'htL', 'htR', 'tmL', 'tmR', 'hnL', 'hnR', 'hnM', 'mn0', 'mn1', 'mn2', 'mn3', 'mn4'] + LK, SW, 1.26)

    # ---- embers for the air
    tipw = B1 + ax * 0.45 + fw * 0.4
    for g_ in range(2):
        b = 'orb%d' % g_; m.bone(b, (0, 0, 2.4), 'body')
        for k in range(5):
            a = math.tau * (k + 0.5 * g_) / 5 + rnd.uniform(-.2, .2); R = 1.6 + 0.5 * rnd.random(); lump(m, (R * math.sin(a), -R * math.cos(a), 2.0 + 2.6 * rnd.random()), rnd.uniform(0.025, 0.05), ORA, b, seed=60 + k, mat='fire', sub=1)

    # ---- motion
    # The arms are posed by where the hand is and how it holds its thing (in the space of the resting chest)
    ARM = {s: Reach(m, 'arm' + L, 'fore' + L, 'hand' + L, pole=(0.8 * s, 0.35, -0.75)) for s, L in ((1, 'L'), (-1, 'R'))}
    hold = lambda ax1, fw1: frame2(V(ax1), V(fw1)) @ frame2(ax, fw).transposed()
    RB = ARM[-1].rest
    WIND = (V((-1.28, 0.06, 4.18)), hold((-0.46, -0.30, 0.84), (-0.55, -0.80, 0.0))); BLOW = (V((-0.42, -1.36, 2.36)), hold((0.16, -0.90, -0.42), (0.0, -0.42, -0.9)))
    nofx = {'hitfx': P(s=0.02)}
    orb = lambda t, k=1, z=0.0: {'orb0': P(loc=(0, 0, 0.12 * sn(t) + z), rot=(0, 0, 72 * k * t)), 'orb1': P(loc=(0, 0, 0.12 * sn(t, 0.5) + z), rot=(0, 0, 72 * k * t))}
    def grow(k):                                                             # the crown is tall already: it swells half as much
        out = {}
        for b in FL:
            if b in ('hsL', 'hsR', 'tmL', 'tmR', 'mn0', 'mn2', 'mn3', 'mn4', 'rf0', 'rf1', 'rf2', 'sfL', 'sfR'):
                q = 1 + (k - 1) * (0.5 if b[:2] == 'mn' else 1); out[b] = P(s=(1 + 0.25 * (q - 1), 1 + 0.25 * (q - 1), q))
        return out

    def idle(t):
        """All his weight on one hip and the bar on his shoulder; he jabs the list at you: read it."""
        jab = bump(t, 0.40, 0.46, 0.56) + 0.8 * bump(t, 0.56, 0.62, 0.76); br = sn(2 * t)
        L_ = ARM[1](V((-0.05, -0.16, 0.07)) * jab + V((0, 0, 0.02 * br)), Euler((rad(-7 * jab), 0, 0)).to_matrix())
        R_ = ARM[-1](V((0, 0, 0.05 * abs(sn(t)))), Euler((rad(-5 * abs(sn(t))), 0, 0)).to_matrix())
        return merge(nofx, orb(t), L_, R_, {'body': P(loc=(-0.13 + 0.02 * sn(t), 0, -0.03 + 0.02 * br), rot=(1.0 * br, -4 + 0.8 * sn(t), -6)), 'chest': P(loc=(0, 0, 0.02 * sn(2 * t, 0.2)), rot=(3 + 1.6 * sn(2 * t, 0.15) + 3 * jab, 8 + 1.0 * sn(t, 0.1), 4 + 2 * sn(t, 0.05))),
                                    'head': P(rot=(-4 + 2 * sn(2 * t, 0.4) + 6 * jab, -7 + 5 * bump(t, 0.38, 0.5, 0.85), 5 * sn(t, 0.2) + 6)), 'hat': P(loc=(0, 0, 0.006 + 0.006 * sn(4 * t)), rot=(0, 1.2 * sn(2 * t), 0)), 'jaw': P(rot=(4 + 3 * sn(3 * t) + 16 * jab, 0, 0)), 'brows': P(loc=(0, 0, -0.025 * jab)), 'tash': P(rot=(0, 3 * sn(2 * t, 0.2), 0))})
    m.clip('idle', 3.0, idle, True)

    MD, MF, MS = 0.64, 0.45, 4.4 * 0.64 * 0.45                               # clip, share of it a foot is down, stride: 4.4 m/s with the planted foot still (js/monanim.js STRIDE)

    def foot(ph):
        def mv(c, t):
            if c == 'turn':                                                  # steps in its own prints, one foot and then the other
                k = max(0.0, math.sin(math.tau * (t + ph))); return V((0, 0, 0.26 * k)), (0, 0, 0)
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < MF:
                return V((0, MS * (u / MF - 0.5), 0)), (0, 0, 0)
            k = (u - MF) / (1 - MF); return V((0, MS * (0.5 - ease(k)), 0.40 * math.sin(math.pi * k))), (26 * math.sin(math.pi * k) * (1 - 1.7 * k), 0, 0)
        return mv
    for _, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):
        b = sn(2 * t, 0.12); R_ = ARM[-1](V((0, 0.02, 0.05 + 0.05 * b)), Euler((rad(-7 - 4 * b), 0, 0)).to_matrix()); L_ = ARM[1](V((0.10, 0.10 * sn(t, 0.3), -0.02 + 0.05 * b)), Euler((rad(-12 + 6 * sn(t, 0.3)), 0, rad(6))).to_matrix())
        return merge(nofx, orb(t), R_, L_, {'body': P(loc=(0.07 * sn(t, 0.05), 0, 0.06 * b - 0.10), rot=(9, 4 * sn(t, 0.05), 8 * sn(t, 0.3))), 'chest': P(rot=(8 + 2 * b, -4 * sn(t, 0.05), -12 * sn(t, 0.3))), 'head': P(rot=(-13 - 3 * b, 0, 5 * sn(t, 0.3))), 'hat': P(loc=(0, 0, 0.02 + 0.02 * sn(2 * t, 0.3)), rot=(-2, 0, 0)),
                                    'jaw': P(rot=(12 + 6 * b, 0, 0)), **{b_: P(rot=(-16, 0, 0)) for b_ in ('mn0', 'mn1', 'mn2', 'mn3', 'mn4', 'hsL', 'hsR', 'tmL', 'tmR', 'sfL', 'sfR')}})
    m.clip('move', MD, move, True)
    m.clip('turn', 0.52, lambda t: merge(idle(0.0), {'body': P(loc=(-0.09 * sn(t), 0, 0.05 * abs(sn(t)) - 0.08), rot=(3, -4 * sn(t), 0)), 'chest': P(rot=(4, 3 * sn(t), 0))}), True)      # js/monanim.js: when it has to face somebody else

    def attack(t):
        w = seg(t, 0.0, 0.18) * (1 - seg(t, 0.36, 0.45)); k = seg(t, 0.36, 0.45) * (1 - seg(t, 0.62, 1.0)); im = bump(t, 0.445, 0.47, 0.59); q = math.sin(t * 80) * bump(t, 0.43, 0.47, 0.62); st_ = bump(t, 0.16, 0.26, 0.36)
        a = ARM[-1].between(RB, WIND, seg(t, 0.0, 0.18)); a = ARM[-1].between(a, BLOW, seg(t, 0.36, 0.45)); a = ARM[-1].between(a, RB, seg(t, 0.62, 1.0))
        return merge(orb(t), grow(1 + 0.35 * w + 0.2 * k), ARM[-1].at(a), {'hitfx': P(s=max(0.02, 1.1 * im), rot=(0, 0, 60 * t)), 'body': P(loc=(0, 0.20 * w - 0.40 * k, 0.03 * w - 0.14 * k + 0.02 * q), rot=(-6 * w + 11 * k, 0, -12 * w + 9 * k)), 'chest': P(rot=(-13 * w - 3 * st_ + 20 * k + q, 0, -15 * w + 14 * k)),
                                                        'head': P(rot=(17 * w - 18 * k, 0, 20 * w - 12 * k)), 'jaw': P(rot=(26 * w + 34 * k, 0, 0)), 'brows': P(loc=(0, 0, -0.03 * k)), 'eyes': P(s=1 + 0.2 * k), 'hat': P(loc=(0, 0, 0.10 * im), rot=(-7 * im, 0, 0)),
                                                        'armL': P(rot=(16 * w - 6 * k, -14 * w - 8 * k, 0)), 'foreL': P(rot=(8 * w, 0, 0))})
    best = None
    for i in range(24):                                                      # the angle of the bar that brings the claw down on the floor, not through it
        BLOW = (BLOW[0], hold((0.06, -0.90, -0.42 + 0.05 * i), (0.0, -0.42, -0.9))); tp = fk(m, attack(0.47))['bar'] @ (tipw - m.bones['bar'][0])
        if best is None or abs(tp.z - 0.42) < best[0]:
            best = (abs(tp.z - 0.42), BLOW, tp)
    BLOW, tp = best[1:]; print('claw lands at', tuple(round(x, 2) for x in tp)); m.clip('attack', 0.74, attack, False); fx = V((tp.x, tp.y, 0.04)); m.bone('hitfx', fx, 'root'); blast(m, fx, 'hitfx', 0.95, seed=3)      # on the floor under the claw

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 42) * (1 - t) * k
        return merge(nofx, orb(t), grow(1 - 0.45 * k), ARM[-1](V((-0.1, -0.12, 0.1)) * k, Euler((rad(-14 * k), 0, 0)).to_matrix()), {'body': P(loc=(0, 0.10 * k, 0), rot=(-5 * k, 3 * j, 5 * k)), 'chest': P(rot=(-10 * k, 3 * j, 8 * k)), 'head': P(rot=(-2 * k, 8 * j, -10 * k)), 'hat': P(loc=(0, 0, 0.13 * k), rot=(-8 * k, 10 * k, 0)), 'jaw': P(rot=(24 * k, 0, 0)), 'eyes': P(s=(1, 1, 1 - 0.6 * k)), 'armL': P(rot=(-10 * k, -10 * k, 0))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t); a = ARM[-1].at((V((-1.75, -1.0, 2.9 + 0.12 * b)), hold((-0.42, -0.12 + 0.1 * b, 0.9), (0.2, -0.95, 0))))
        return merge(nofx, orb(t, 2, 0.2), grow(1.35 + 0.12 * b), a, {'body': P(loc=(0.012 * j, 0, -0.06 + 0.05 * b), rot=(7 + 3 * b, 0, 5 * sn(t))), 'chest': P(rot=(8 + 3 * b, 0, -8 * sn(t))), 'head': P(rot=(-12 + 5 * b, 1.5 * j, 6 * sn(t))), 'hat': P(loc=(0, 0, 0.05 + 0.03 * j), rot=(0, 3 * j, 0)), 'jaw': P(rot=(30 + 6 * j, 0, 0)), 'eyes': P(s=1.12), 'armL': P(rot=(-10 - 12 * abs(b), -6, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Safety meeting: arms wide, everything in him goes up."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        aR = ARM[-1].at((V((-2.0, -0.62, 3.95 + 0.1 * b)), hold((-0.34, -0.10, 0.93), (0.25, -0.95, 0)))); aL = ARM[1].at((V((2.02, -0.74, 3.55 - 0.1 * b)), Euler((rad(-6), rad(12), rad(6))).to_matrix()))
        return merge(nofx, orb(t, 2, 0.35), grow(1.45 + 0.15 * b), aR, aL, {'body': P(loc=(0, 0.06, 0.02 * b), rot=(-5 + 2 * b, 0, 0)), 'chest': P(rot=(-10 + 3 * b, 0, 3 * sn(t))), 'head': P(rot=(9 + 4 * b, 1.5 * j, 5 * sn(t, 0.1))), 'hat': P(loc=(0, 0, 0.07 + 0.03 * b), rot=(-4, 2 * j, 0)), 'jaw': P(rot=(40 + 5 * j, 0, 0)), 'eyes': P(s=1.15 + 0.06 * b), 'tash': P(rot=(-8, 2 * j, 0))})
    m.clip('cast', 1.6, cast, True)
    flicker(m, FL)
    rise(m, LK, 1.0, 1.1)

    # death: he gutters, there is nothing holding the drum up, and the hat comes down last
    tg = {'body': ((0.05, 0.1, 0.27), (4, 0, 14), 0.34, 0.5, dict(hop=0.05)), 'chest': ((0.0, 0.1, 0.62), (14, 0, 20), 0.36, 0.6, dict(hop=0.0)), 'head': ((0.12, -0.28, 1.42), (8, 0, 10), 0.36, 0.6, dict(hop=0.0)),
          'hat': ((0.16, -0.22, 2.02), (-12, 10, 16), 0.42, 0.8, dict(arc=0.75, spin=(0, 0, 360), hop=0.07)), 'armL': ((1.45, 0.15, 0.42), (0, 75, 10), 0.38, 0.62, dict(hop=0.05)), 'armR': ((-1.5, 0.1, 0.42), (0, -80, -12), 0.38, 0.62, dict(hop=0.05)),
          'bar': ((-1.3, -1.9, 0.14), (128, 0, 26), 0.36, 0.64, dict(arc=0.5, spin=(360, 0, 0), hop=0.12)), 'clip': ((1.5, -1.7, 0.16), (-62, 0, 24), 0.4, 0.9, dict(arc=0.9, spin=(0, 0, 360), hop=0.0)),
          'footL': ((0.95, -0.85, 0.42), (0, 0, 26), 0.32, 0.5, dict(hop=0.04)), 'footR': ((-0.8, -1.05, 0.34), (0, -84, -40), 0.32, 0.52, dict(hop=0.05))}

    def last(t):
        r = seg(t, 0.02, 0.16); q = r * (1 - seg(t, 0.3, 0.4)); f = seg(t, 0.32, 0.55); sh = math.sin(t * 75) * q; out = seg(t, 0.24, 0.52); em = max(0.03, 1 - 0.97 * out); hv = 0.75 + 0.1 * math.sin(t * 40) * (1 - t)
        p = merge(nofx, {'orb0': P(s=max(0.02, 1 - f), rot=(0, 0, 90 * t)), 'orb1': P(s=max(0.02, 1 - f), rot=(0, 0, 60 * t))}, {b: P(s=0.02) for b in LK},
                  {'body': P(loc=(0, 0.08 * q, 0.03 * q), rot=(-6 * q, 2 * sh, 0)), 'chest': P(rot=(-12 * q, 3 * sh, 0)), 'head': P(rot=(-16 * q, 6 * sh, 0)), 'jaw': P(rot=(34 * r - 20 * f, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.3 * r - 1.3 * seg(t, 0.5, 0.62))), 'armR': P(rot=(-40 * q, 20 * q, 0)), 'armL': P(rot=(-40 * q, -20 * q, 0)),
                   'core': P(s=1 - 0.45 * f), 'legL': P(s=max(0.05, 1 - f)), 'legR': P(s=max(0.05, 1 - f)), 'shinL': P(s=1), 'shinR': P(s=1)})
        for i, b in enumerate(FL):
            fl = 0.10 * math.sin(t * 60 + i * 2.1); keep = hv * 0.45 if b in ('mn0', 'pf0', 'rf1', 'flare') else 0
            k = (1 + 0.5 * r) * em * (1 + fl); k = max(k, keep * f * (1 + fl)); p[b] = P(rot=(6 * math.sin(t * 30 + i), 0, 0), s=max(0.02, k))
        return p
    scatter2(m, tg, 2.2, last, hop=0.05)


# ------------------------------------------------------------------ boss_pallet_colossus

@model('boss_pallet_colossus', tris=27800, size=5.0)
def boss_pallet_colossus(m):
    PINE, PINE2, PINE3 = C('#d79c5a'), C('#bd8044'), C('#e6b877'); FRSH = C('#f6d49a'); BLU = C('#5486b0'); CH = C('#30231d'); FYEL = C('#eea80e'); BLK = C('#1b1a1e'); STL = C('#a4abb2'); IRN = C('#4a4c55'); RED = C('#cc2a20'); WHT = C('#f1eadb'); STR = C('#ffcf12')
    m.fire_name = 'fire_rich'
    TM, PW, FE, CL = 'srfw_timber', 'srfw_paint_worn', 'srfw_iron', 'srfw_cloth'
    d_style(m, {'matte': TM}, low=0.12, ao=0.34, dirt=C('#2a1a12'))
    rbox = functools.partial(globals()['rbox'], thr=80)                    # hundreds of planks: soft corners share their vertices, which is a third of the file
    rnd = random.Random(11); FL = {}
    jit = lambda k: rnd.uniform(-k, k)

    def fb(name, at, parent, a=1.0):
        m.bone(name, at, parent); FL[name] = a; return name

    PALE = {'head', 'jaw', 'lid', 'footL', 'footR', 'shinL', 'shinR'}; WG = {'wingL', 'wingR'}; ARMS = {'armL', 'armR'}
    BRN = lambda v: 0.95 * _sm(2.35, 3.2, v.z + 0.16 * noise.noise(v * 1.9)) + 0.55 * _sm(0.70, 1.15, abs(v.x)) * _sm(2.0, 2.5, v.z) + 0.10 * _sm(0.9, 1.6, v.z)      # how long this height has been on fire: black shoulders, brown hips, boots nobody has lit yet

    def char(pc, base, seed=0.0, k=0.0, ends=None):
        """Wood burnt in patches; ends: (point, point) of a board, black there."""
        def fn(v):
            q = 0.5 + 0.5 * noise.noise(Vector((v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5 - seed))) + 0.18 * noise.noise(v * 4.1)
            up = 0 if pc['bone'] in PALE else 1.0 + 0.35 * noise.noise(v * 2.3) - 0.45 * _sm(3.3, 2.85, v.z) if pc['bone'] in ARMS else 1.1 * _sm(3.15, 3.75, v.z + 0.25 * noise.noise(v * 2.1)) if pc['bone'] in WG else BRN(v) * (0.2 if base[2] > base[0] * 1.5 else 0.72); c = max(_sm(0.62, 0.80, q + k + up), 0.62 * _sm(0.1, 0.45, up))
            if ends:
                g = min(0.4, 0.24 * (ends[0] - ends[1]).length); c = max(c, _sm(g, g * 0.1, min((v - ends[0]).length, (v - ends[1]).length) + 0.5 * g * noise.noise(v * 3.3 + Vector((seed, 0, 0)))) * 0.95)
            if base[2] > base[0] * 1.5:                                      # blue paint, worn through to the wood
                return mix(mix(base, PINE2, 0.85 * _sm(0.12, 0.34, noise.noise(v * 3.1 + Vector((seed, 0, 4))))), CH, _sm(0.3, 0.9, max(c, up)) * 0.95)
            ash = C('#8d837b') if noise.noise(v * 3.4 + Vector((0, seed, 0))) > 0 else C('#6b3a22')
            return mix(mix(mix(base, C('#7a4020'), _sm(0, 0.5, c)), CH, _sm(0.35, 1.0, c) * 0.92), ash, 0.42 * _sm(0.7, 1.0, c) * _sm(0.12, 0.42, abs(noise.noise(v * 2.3 + Vector((seed, 0, 0))))))      # and where it is all burnt, ash and a little red wood showing through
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

    def plank(f, c, size, bn, base=None, out=(1, -1), cuts=(0, 1), k=0.0, rot=(0, 0, 0), closed=False, bevel=0.012, broke=0.0, ember=0.0):
        """A board that is nailed to something: a face, two worn edges and its sides, no back unless closed. A third of the price of a box.
        out: (axis, sign) it faces; cuts: where along it the paint may change."""
        oa, sg = out; ax = max((i for i in range(3) if i != oa), key=lambda i: size[i]); wa = 3 - oa - ax; h, w, t = size[ax] / 2, size[wa] / 2, size[oa]; b = min(bevel, t * 0.4)
        prof = [(-w, -t / 2), (-w, t / 2 - b), (-w + b, t / 2), (w - b, t / 2), (w, t / 2 - b), (w, -t / 2)]; vs, fs, ed = [], [], []; J = [jit(broke) for _ in range(4)]
        for i, u in enumerate(cuts):
            for p, q in prof:
                v = Vector((0, 0, 0)); v[ax] = h * (2 * u - 1) + (J[(i > 0) * 2 + (p > 0)] if i in (0, len(cuts) - 1) else 0); v[wa] = p; v[oa] = sg * q; vs.append(v)
        for i in range(len(cuts) - 1):
            for j in range(6 if closed else 5):
                j2 = (j + 1) % 6; fs.append([i * 6 + j, i * 6 + j2, (i + 1) * 6 + j2, (i + 1) * 6 + j]); ed.append(j in (1, 3))
        n = (len(cuts) - 1) * 6; fs += [list(range(6)), list(range(n, n + 6))]; ed += [False, False]
        for i, q in enumerate(fs):
            if (vs[q[1]] - vs[q[0]]).cross(vs[q[2]] - vs[q[0]]).dot(sum((vs[x] for x in q), Vector()) / len(q)) < 0:
                fs[i] = q[::-1]
        base = base or (PINE, PINE2, PINE3)[rnd.randrange(3)]; Rm = f.r(rot); o = f.p(*c); d = Rm @ Vector([1.0 if i == ax else 0.0 for i in range(3)]); pc = push(m, [o + Rm @ v for v in vs], fs, base, bn, TM, 60, ed)
        char(pc, base, jit(9), k, (o - d * h, o + d * h) if len(cuts) > 2 else None); pc['shade'] = 0.45
        for q in (1, -1):
            if rnd.random() < ember:
                sz = [x * 0.84 for x in size]; sz[ax] = 0.05; hot(rbox(m, o + d * q * (h - 0.012), sz, ORA, bn, rot=Rm, bevel=0.004, mat='fire'), lambda v, q=jit(5): ramp([DEEP, REDF, ORA, YEL], 0.5 + 0.6 * noise.noise(v * 6 + Vector((q, 0, 0)))))
        return pc
    ENDS = (0, 0.16, 0.84, 1)

    def pallet(f, w, d, bn, top=6, bot=2, broke=0.05, paint=None, k=0.0, miss=(), ember=0.3):
        """Deck boards along x on three runners, centred on f, 0.21 thick: seen from the front it is a pallet at once."""
        bw = d / top
        for i in range(top):
            if i not in miss:
                plank(f, (jit(0.03), -d / 2 + bw * (i + 0.5), 0.085 + jit(0.006)), (w * rnd.uniform(0.95, 1.04), bw * 0.8, 0.045), bn, paint, (2, 1), ENDS, k, (jit(1.5), 0, jit(1.5)), True, broke=broke, ember=ember)
        for x in (-w / 2 + 0.07, 0, w / 2 - 0.07):
            plank(f, (x, 0, 0), (0.12, d * 0.98, 0.13), bn, paint, (2, -1), (0, 0.5, 1), k, closed=True)
        for i in range(bot):
            plank(f, (0, (-d / 2 + bw * 0.45) * (1 - 2 * i / max(1, bot - 1)), -0.085), (w * rnd.uniform(0.96, 1.02), bw * 0.8, 0.04), bn, paint, (2, -1), ENDS, k, closed=True, broke=broke * 0.5)

    def block(f, w, d, bn, k=0.0, paint=None, H=0.36):
        """A pallet of the torso, as thick as it is heavy: deck, great stringers, deck, and in the bays black wood that the fire is still busy with."""
        FC_ = V((0, -0.45, 2.65)); coals(hot(rbox(m, f.o, (w * 0.90, d * 0.88, H - 0.10), ORA, bn, rot=f.R, bevel=0.03, mat='fire', seg=0.42), lambda v: ramp([C('#ffb030'), C('#ff7a18'), REDF, DEEP, C('#3a0d05')], ((v - FC_).length - 0.25) / 1.25)))
        n = 5; bw = d / n; z = H / 2 - 0.035
        for i in range(n):
            plank(f, (jit(0.03), -d / 2 + bw * (i + 0.5), z), (w * rnd.uniform(0.96, 1.05), bw * 0.88, 0.07), bn, paint, (2, 1), ENDS if i in (0, n - 1) else (0, 1), k, (jit(1.0), 0, jit(1.0)), i in (0, n - 1), 0.016, 0.05, 0.25)
        for i in (0, 1, 2):
            plank(f, (jit(0.03), (-d / 2 + bw * 0.5) * (1 - i), -z), (w * rnd.uniform(0.96, 1.03), bw * 0.95, 0.07), bn, paint, (2, -1), ENDS if i != 1 else (0, 1), k, closed=i != 1, bevel=0.016, broke=0.04)
        for x in (-w / 2 + 0.10, 0, w / 2 - 0.10):
            rbox(m, f.p(x, 0, 0), (0.19, d * 0.985, H - 0.14), PINE2, bn, rot=f.R, bevel=0.018, mat=TM); char(m.pieces[-1], paint or PINE, jit(9), k - 0.1); m.pieces[-1]['shade'] = 0.45

    def crate(f, size, bn, base=PINE, k=0.0, brace=True, lid=True, sides='xXyY', lit=False, n=None, mixb=True, rim=0.0):
        """A slatted crate: a dark box, boards on it, battens round the edges, one brace across."""
        x, y, z = (q / 2 for q in size); t = 0.05
        pc = rbox(m, f.o, (2 * x - 0.06, 2 * y - 0.06, 2 * z - 0.05), ORA if lit else CH, bn, rot=f.R, bevel=0.01, mat='fire' if lit else TM)
        if lit:                                                              # its contents are burning: coals behind the slats
            coals(hot(pc, lambda v: C('#ff7a18')))
        n = n or max(2, int(round(2 * z / 0.27))); hgt = 2 * z / n
        for sd in sides:
            r = {'y': 0, 'X': 90, 'Y': 180, 'x': -90}[sd]; q = Fr(f.o, f.r((0, 0, r))); hw, hd = (x, y) if sd in 'yY' else (y, x)
            for i in range(n):
                plank(q, (0, -hd + 0.01, -z + hgt * (i + 0.5)), (2 * hw - 0.05, t, hgt * 0.88), bn, mix(base, PINE2 if mixb else dark(base, 0.8), rnd.uniform(0, 0.5)), k=k, cuts=(0, 0.5, 1))
            for s in (1, -1):
                plank(q, (s * (hw - 0.06), -hd - 0.03, 0), (0.15 if rim else 0.13, 0.06, 2 * z + 0.03), bn, PINE3 if mixb else base, k=k + 0.03, bevel=0.016, cuts=(0, 0.5, 1))
            if brace:
                a = math.degrees(math.atan2(2 * z - 0.1, 2 * hw - 0.2)); plank(q, (0, -hd - 0.03, 0), (math.hypot(2 * z, 2 * hw) - 0.30, 0.045, 0.15 if rim else 0.11), bn, PINE3 if mixb else base, k=k + 0.03, rot=(0, -a if sd in 'yX' else a, 0))
        if lid:
            for i in range(3):
                plank(f, (0, -y + 2 * y * (i + 0.5) / 3, z), (2 * x + 0.05, 2 * y / 3 * 0.9, t), bn, mix(base, PINE3, 0.5 if mixb else 0.1), (2, 1), (0, 0.5, 1), k, broke=0.02, ember=0.15)

        if rim:
            for i in range(3):
                plank(f, (0, -y + 2 * y * (i + 0.5) / 3, -z), (2 * x + 0.02, 2 * y / 3 * 0.80, t), bn, base, (2, -1), (0, 0.5, 1), k)
        if rim:                                                              # its edges are being eaten: bars of cracked char, alight along the corner
            for q0, q1 in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                p0, p1 = f.p(q0[0] * (x + 0.03), q0[1] * (y + 0.03), z + 0.02), f.p(q1[0] * (x + 0.03), q1[1] * (y + 0.03), z + 0.02); d = (p1 - p0).normalized(); mid = f.o + f.d(0, 0, z)
                pc = rbox(m, (p0 + p1) / 2, (0.13, 0.13, (p1 - p0).length + 0.08), ORA, bn, rot=basis(d, f.d(0, 0, 1)), bevel=0.02, mat='fire', seg=0.3)
                coals(hot(pc, lambda v: ramp([C('#ff8a1c'), C('#ff6a12'), REDF], 0.4 + 0.9 * noise.noise(v * 2.7)) if noise.noise(v * 1.6) > -0.15 else REDF))

    def strap(pts, bn, side, w=0.1, col=STR):
        pts = [V(p) for p in pts]; sheet(m, [[p + V(side) * w * q for q in (0.5, 0.34, -0.34, -0.5)] for p in pts], 0.03, col, bn, mat=CL, hem=dark(col, 0.45), thr=50, colf=lambda i, j: col if j == 1 else dark(col, 0.42))      # webbing: a dark woven edge

    def ratchet(f, bn):
        rbox(m, f.o, (0.17, 0.07, 0.2), STL, bn, rot=f.R, bevel=0.018, mat=PW); rbox(m, f.p(0, -0.05, 0.05), (0.2, 0.05, 0.05), BLK, bn, rot=f.r((20, 0, 0)), bevel=0.012, mat=PW)

    # ---- bones
    SH = {1: V((1.50, 0.06, 3.36)), -1: V((-1.50, 0.06, 3.36))}; EL = {1: V((1.98, 0.1, 2.46)), -1: V((-1.98, 0.1, 2.46))}; HA = {1: V((1.86, -0.62, 1.78)), -1: V((-1.86, -0.62, 1.78))}
    HF = Fr((0, -0.90, 4.16), (-21, 0, 0))
    m.bone('body', (0, 0.1, 1.55)); m.bone('chest', (0, 0.1, 2.0), 'body'); m.bone('head', HF.p(0, 0.25, -0.35), 'chest'); m.bone('jaw', HF.p(0, 0.18, -0.2), 'head'); m.bone('eyes', HF.p(0, -0.38, 0.12), 'head'); m.bone('pup', HF.p(0, -0.38, 0.12), 'eyes'); m.bone('lid', HF.p(0, 0.4, 0.38), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
        m.bone('leg' + L, (0.74 * s, 0.1, 1.5), 'body'); m.bone('shin' + L, (1.02 * s, -0.30, 1.0), 'leg' + L); m.bone('foot' + L, (1.06 * s, 0.1, 0.46), 'shin' + L)
        plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)

    # ---- legs: crates for boots, crates for shins, crates for thighs, coal in the joints
    for s, L in ((1, 'L'), (-1, 'R')):
        f = Fr((1.08 * s, -0.05, 0.28), (0, 0, 9 * s)); b = 'foot' + L
        crate(f, (1.04, 1.34, 0.44), b, base=C('#f6d6a4'), k=-0.16, brace=False)
        for x in (-0.32, 0.32):
            rbox(m, f.p(x, 0, -0.24), (0.24, 1.32, 0.08), PINE2, b, rot=f.R, bevel=0.012, mat=TM)
        strap([f.p(-0.57, -0.36, -0.2), f.p(-0.57, -0.36, 0.26), f.p(0.57, -0.36, 0.26), f.p(0.57, -0.36, -0.2)], b, f.d(0, 1, 0), 0.13); ratchet(Fr(f.p(0.12, -0.36, 0.31), f.r((-90, 0, 0))), b)
        K0, A0, H0 = V((1.02 * s, -0.30, 1.0)), V((1.06 * s, 0.06, 0.45)), V((0.74 * s, 0.1, 1.5)); B = basis(K0 - A0)
        crate(Fr((K0 + A0) / 2 + V((0, 0, 0.02)), B), (0.80, 0.98, 0.56), 'shin' + L, base=C('#a9a08e') if s > 0 else PINE3, mixb=s < 0, k=-0.06, brace=False, lid=False, n=2)
        coals(hot(lump(m, K0 + V((0, 0.06, 0.02)), (0.31, 0.30, 0.27), ORA, 'shin' + L, seed=80, sub=2, cut=0.85, mat='fire'), lambda v: ramp([DEEP, REDF, C('#ff6a12')], 0.5 + 0.9 * noise.noise(v * 3))))
        crate(Fr((K0 + H0) / 2 + V((0.03 * s, 0, 0.02)), basis(H0 - K0)), (0.90, 1.18, 0.60), 'leg' + L, base=PINE if s > 0 else C('#a8553a'), mixb=s > 0, k=0.0, brace=True, lid=True, n=2)
        kf = Fr(K0 + V((0, -0.62, 0.02)), (-10, 0, 0)); RK = 0.50                # a guard off the front of a forklift, rolled round the knee

        def wrap(v):
            q = v.x / RK; r = RK - v.y; return Vector((r * math.sin(q), RK - r * math.cos(q) * 1.0, v.z))
        plate(m, kf, [(-0.70, -0.20), (-0.42, -0.31), (0.42, -0.31), (0.70, -0.20), (0.70, 0.10), (0.42, 0.29), (-0.42, 0.29), (-0.70, 0.10)], 0.09, FYEL, 'shin' + L, 0.02, mat=PW, fn=wrap, cells=0.20)
        for z in (-0.20, 0.18):
            for q in (-1, 1):
                p = kf.p(*wrap(Vector((0.56 * q, -0.10, z * 0.55)))); m.ball(p, 0.035, STL, 'shin' + L, mat=FE, sub=1)
        for k in range(5):
            x = -0.42 + 0.21 * k; flat(m, kf, [[(x - 0.09 + 0.09 * j, -0.17 + 0.15 * j), (x + 0.01 + 0.09 * j, -0.17 + 0.15 * j), (x + 0.10 + 0.09 * j, -0.02 + 0.15 * j), (x + 0.09 * j, -0.02 + 0.15 * j)] for j in range(2)], BLK, 'shin' + L, PW, 0.012, fn=lambda v: wrap(Vector((v.x, v.y - 0.09, v.z))))

    # ---- hips
    pallet(Fr((0, 0.1, 1.78), (0, 0, -3)), 2.46, 1.80, 'body', top=6, k=0.0, ember=0.12, paint=PINE2); crate(Fr((0, 0.1, 1.42)), (1.06, 1.36, 0.52), 'body', base=PINE2, k=0.05, brace=False, lid=False, n=2)
    strap([(-0.30, 0.86, 1.70), (-0.30, 0.90, 1.6), (-0.30, 0.86, 1.14)], 'body', X, 0.15); strap([(0.30, 0.86, 1.70), (0.30, 0.90, 1.6), (0.30, 0.86, 1.14)], 'body', X, 0.15)
    sf = Fr((0, -0.90, 1.44), (-8, 2, 0)); m.bone('sign', sf.p(0, 0, 0.22), 'body')                                  # nobody read it
    plate(m, sf, [(-0.42, -0.24), (0.42, -0.24), (0.42, 0.22), (-0.42, 0.22)], 0.035, RED, 'sign', 0.012, mat=PW); plate(m, Fr(sf.p(0, -0.03, 0), sf.R), [(-0.38, -0.2), (0.38, -0.2), (0.38, 0.18), (-0.38, 0.18)], 0.015, WHT, 'sign', 0.004, mat=CL)
    txt(m, Fr(sf.p(0, 0, 0.03), sf.R), 'DO NOT', 0.12, RED, 'sign', mat=CL, lift=0.052, w=0.6, th=0.028); txt(m, Fr(sf.p(0, 0, -0.15), sf.R), 'STACK', 0.135, BLK, 'sign', mat=CL, lift=0.052, w=0.6, th=0.03)
    dangle(m, ['sign'], sf.p(0, 0, -0.24), freq=1.5, damp=0.14, hang=0.9, lim=24)

    # ---- the stack: four great pallets that never quite agree, fire in the cracks between them
    ST = [(2.10, 1.80, 1.52, 7, 0.03), (2.46, 2.02, 1.62, -7, -0.05), (2.82, 2.16, 1.66, 5, 0.05), (3.18, 2.24, 1.76, -3, 0.0)]; CY = 0.26
    for i, (z, w, d, a, x) in enumerate(ST):
        b = 'pl%d' % i; m.bone(b, (x, CY, z), 'chest'); block(Fr((x, CY, z), (0, jit(1.2), a)), w, d, b, k=(-0.05, 0.02, -0.02, -0.06)[i])
    for s in (1, -1):                                                        # two broad straps, drawn tight over the lot
        x = 0.84 * s; strap([(x * 0.95, 0.10, 1.90), (x * 0.96, -0.42, 1.90), (x * 0.97, -0.60, 1.98), (x, -0.70, 2.2), (x * 1.02, -0.74, 2.65), (x * 1.04, -0.76, 3.1), (x * 1.04, -0.72, 3.37), (x * 1.04, 0.24, 3.40), (x * 1.04, 1.24, 3.37), (x, 1.22, 2.7), (x * 0.97, 1.10, 2.0), (x * 0.96, 0.90, 1.90), (x * 0.95, 0.45, 1.90)], 'chest', X, 0.21); ratchet(Fr((x * 1.03, -0.79, 2.95), (0, 0, 0)), 'chest')
    strap([(-1.10, -0.55, 2.10), (-0.62, -0.72, 2.07), (0, -0.74, 2.05), (0.62, -0.72, 2.07), (1.10, -0.55, 2.10)], 'chest', Z, 0.19)

    # ---- the furnace in its chest
    W = Fr((0, -0.66, 2.68), (-7, 0, 0))
    arch = lambda w, h0, h1, n=7: [(-w, h0), (w, h0)] + [(w * math.cos(math.pi * k / n), h1 + w * 0.72 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    pc = plate(m, W, arch(0.62, -0.56, 0.12), 0.2, IRN, 'chest', 0.035, mat=FE)
    plate(m, Fr(W.p(0, -0.19, 0), W.R), arch(0.51, -0.45, 0.10), 0.03, BLK, 'chest', 0.01, mat=FE)
    m.bone('core', W.p(0, -0.22, -0.4), 'chest'); hot(plate(m, Fr(W.p(0, -0.21, 0), W.R), arch(0.46, -0.41, 0.09), 0.02, YEL, 'core', 0.006, mat='fire', cells=0.2), lambda v: ramp([C('#ff7a18'), C('#ee4a0c'), C('#8e1c08'), C('#2a0a06'), C('#140705')], (v.z - 2.24) / 0.70))      # banked: red at the bottom, soot above
    m.bone('blz', W.p(0, -0.235, -0.42), 'chest'); hot(plate(m, Fr(W.p(0, -0.24, 0), W.R), arch(0.455, -0.41, 0.09), 0.015, YEL, 'blz', 0.004, mat='fire', cells=0.2), lambda v: ramp([WHITEHOT, WHITEHOT, YEL, ORA], (v.z - 2.24) / 0.85))      # and what it does when it is fed: this comes up from the floor of it
    for k in range(3):
        x = -0.27 + 0.27 * k; tongue(m, [W.p(x, -0.27, -0.42), W.p(x + 0.04, -0.28, -0.26), W.p(x - 0.04, -0.28, -0.10), W.p(x + 0.03, -0.28, (0.06, 0.16, 0.02)[k])], 0.15, fb('gf%d' % k, W.p(x, -0.25, -0.4), 'chest', 0.8), cols=[ORA, C('#ff6a12'), REDF, DEEP], a0=0.22, flat=0.35)
    for k in range(3):                                                       # the grate: three bars as thick as an arm
        x = -0.25 + 0.25 * k; m.cyl(W.p(x, -0.34, -0.46), W.p(x, -0.34, 0.12 + 0.32 * math.sqrt(max(0, 1 - (x / 0.5) ** 2))), 0.052, IRN, 'chest', n=7, mat=FE)
    rbox(m, W.p(0, -0.34, -0.46), (1.08, 0.09, 0.09), IRN, 'chest', rot=W.R, bevel=0.015, mat=FE); rbox(m, W.p(0, -0.36, 0.02), (1.02, 0.07, 0.09), IRN, 'chest', rot=W.R, bevel=0.015, mat=FE)
    m.bone('door', W.p(0.6, -0.2, 0), 'chest'); df = Fr(W.p(0.6, -0.22, 0), W.r((0, 0, -36)))                          # its door, long since off the latch
    plate(m, df, [(-x if False else x + 0.0, z) for x, z in [(0.02, -0.44), (0.9, -0.44), (0.9, 0.1), (0.8, 0.34), (0.6, 0.46), (0.32, 0.46), (0.1, 0.34), (0.02, 0.1)]], 0.07, IRN, 'door', 0.02, mat=FE)
    for z in (-0.3, 0.1):
        rbox(m, df.p(0.42, -0.08, z), (0.8, 0.03, 0.08), STL, 'door', rot=df.R, bevel=0.01, mat=FE)
    m.torus(df.p(0.74, -0.12, -0.1), 0.09, 0.024, STL, 'door', rot=df.r((90, 0, 0)), n=10, m=5, mat=FE)
    for a in range(8):                                                       # rivets round the arch
        q = math.pi * a / 7; m.ball(W.p(0.565 * math.cos(q), -0.2, 0.12 + 0.41 * math.sin(q)), 0.035, STL, 'chest', mat=FE, sub=1)

    # ---- arms: a crate of coal above, forklift below, tines for hands
    for s, L in ((1, 'L'), (-1, 'R')):
        S0, E0, H0 = SH[s], EL[s], HA[s]; d1 = (E0 - S0).normalized(); d2 = (H0 - E0).normalized(); a, fo, h = 'arm' + L, 'fore' + L, 'hand' + L
        af = Fr((S0 + E0) / 2, basis(-d1, (0, -1, 0))); Ln = (E0 - S0).length
        coals(hot(lump(m, E0 + V((0, 0, 0.12)), 0.33, ORA, a, seed=60, sub=2, cut=0.88, mat='fire'), lambda v, S0=S0: ramp([C('#ff7a18'), REDF, DEEP], (v - S0).length / 0.9 + 0.5 * noise.noise(v * 3))))
        sg = -s; cf_ = Fr(S0 + V((0.10 * s, 0, 0.16)), (3 * s, -7 * s, 8 * s)); SZ = (1.16, 1.22, 1.10) if s > 0 else (1.12, 1.18, 1.02)      # a shoulder is one thing, seen from anywhere: a goods crate as big as a man, burning from the top
        crate(cf_, SZ, a, base=PINE if s > 0 else C('#b4785a'), k=0.0, lid=True, n=4, lit=True, rim=1.0)
        if s > 0:
            lb = Fr(cf_.p(0.0, -0.70, -0.08), cf_.r((0, 9, 0))); plate(m, lb, [(-0.38, -0.16), (0.38, -0.16), (0.38, 0.16), (-0.38, 0.16)], 0.02, RED, a, 0.006, mat=CL); txt(m, Fr(lb.p(0, 0, -0.08), lb.R), 'FRAGILE', 0.165, WHT, a, mat=CL, lift=0.026, w=0.68, th=0.033)
        for k in range(3):                                                   # what the crate has lost sticks out at the elbow
            plank(af, (-0.22 + 0.22 * k, 0.40 * sg, -0.44), (0.17, 0.05, 0.36 + jit(0.08)), a, None, (1, sg), rot=(0, jit(7), 0), closed=True, broke=0.05, ember=0.9)
        m.cyl(E0 - V((0.34, 0, 0)), E0 + V((0.34, 0, 0)), 0.2, IRN, fo, n=14, mat=FE, bevel=0.03); m.cyl(E0 - V((0.38, 0, 0)), E0 + V((0.38, 0, 0)), 0.09, STL, fo, n=8, mat=FE, bevel=0.02)
        # the mast
        up = d2.cross(X).normalized(); up = up if up.y < 0 else -up; B = basis(d2, X); mf = Fr(E0, B); LL = (H0 - E0).length
        for x in (-0.27, 0.27):
            rbox(m, mf.p(x, 0, LL * 0.5 + 0.02), (0.13, 0.40, LL + 0.24), FYEL, fo, rot=B, bevel=0.022, mat=PW, seg=0.6); rbox(m, mf.p(x * 0.72, 0, LL * 0.5), (0.05, 0.13, LL + 0.1), BLK, fo, rot=B, bevel=0.01, mat=FE)
        for z in (0.16, LL * 0.62):
            rbox(m, mf.p(0, 0, z), (0.56, 0.34, 0.12), FYEL, fo, rot=B, bevel=0.02, mat=PW)
        m.cyl(mf.p(0, 0, 0.05), mf.p(0, 0, LL * 0.6), 0.10, IRN, fo, n=10, mat=FE); m.cyl(mf.p(0, 0, LL * 0.55), mf.p(0, 0, LL), 0.06, STL, fo, n=8, mat=FE)
        bk_ = 1 if mf.d(0, 1, 0).y > 0 else -1; o0 = mf.p(0, 0.30 * bk_, -0.12); o1 = mf.p(0, 0.26 * bk_, LL * 0.92); md = o0.lerp(o1, 0.55); m.cyl(o0, md, 0.105, RED, fo, n=10, mat=PW, bevel=0.02); m.cyl(md - (o1 - o0).normalized() * 0.05, o1, 0.055, STL, fo, n=8, mat=FE); m.ball(o0, 0.12, IRN, fo, mat=FE, sub=1)      # the lift ram behind the mast
        for sx in (-1, 1):                                                   # and the lift chains, a plate a link
            for q in range(5):
                rbox(m, mf.p(0.15 * sx, -0.17 * bk_, 0.10 + q * LL * 0.19), (0.055 if q % 2 else 0.03, 0.05, LL * 0.17), STL if q % 2 else IRN, fo, rot=B, bevel=0.012, mat=FE)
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

    # ---- two whole pallets strapped upright on its back, like wings nobody asked for
    for s, L in ((1, 'L'), (-1, 'R')):
        b = 'wing' + L; o = V((0.86 * s, 1.42, 3.02)); m.bone(b, (0.55 * s, 1.25, 2.3), 'chest')
        f = Fr(o, Matrix.Rotation(rad(13 * s), 3, 'Y') @ Matrix.Rotation(rad(-13 * s), 3, 'Z') @ Euler((rad(-84), 0, 0), 'XYZ').to_matrix())      # its deck faces away from him, boards level
        pallet(f, 1.30, 1.86, b, top=7, bot=2, broke=0.05, k=0.03, ember=0.45, paint=None if s > 0 else BLU, miss=(4,) if s > 0 else ())
        curtain(m, f.p(-0.62, 0.86 * (1 if f.d(0, 1, 0).z > 0 else -1), 0.0), f.p(0.62, 0.90 * (1 if f.d(0, 1, 0).z > 0 else -1), 0.0), 0.50, b, nx=7, seed=12 + s, lean=(0.08 * s, 0.1, 0))
        Nn = f.d(0, 0, 1); Uu = f.d(0, 1, 0) * (1 if f.d(0, 1, 0).z > 0 else -1); TF = Matrix((((-Nn).cross(Uu)), -Nn, Uu)).transposed(); up_ = 1 if f.d(0, 1, 0).z > 0 else -1; bw = 1.86 / 7
        for i in range(7):                                                   # a nail wherever a board crosses a runner
            y = (-0.93 + bw * (i + 0.5)) * up_
            if s < 0 or i != 4:
                flat(m, Fr(f.p(0, y, 0.108), TF), [[(x + math.cos(q) * 0.024, math.sin(q) * 0.024) for q in (0, 1.05, 2.1, 3.14, 4.19, 5.24)] for x in (-0.57, 0.01, 0.58)], C('#2a2628') if i > 4 else C('#c9ced2'), b, FE, 0.006)
        if s < 0:                                                            # hire stock. nobody did
            for i, w_ in ((3, 'RETURN'), (2, 'TO DEPOT')):
                txt(m, Fr(f.p(0, (-0.93 + bw * (i + 0.5)) * up_, 0.108) - Uu * 0.075, TF), w_, 0.15, WHT, b, mat=CL, lift=0.008, w=0.92, th=0.032)
        q = [f.p(-0.68, 0.30 * (1 if f.d(0, 1, 0).z > 0 else -1), 0.13), f.p(0.68, 0.30 * (1 if f.d(0, 1, 0).z > 0 else -1), 0.13)]; strap(q, b, f.d(0, 1, 0), 0.17)
    m.cyl((0, 1.28, 2.1), (0, 1.32, 3.95), 0.15, IRN, 'chest', n=12, mat=FE, bevel=0.02); rings(m, (0, 1.32, 2.9), Z, [(0.15, 0), (0.2, 0.02), (0.2, 0.12), (0.15, 0.14)], None, STL, 'chest', n=12, mat=FE); rings(m, (0, 1.32, 3.90), V((0, 0.35, 1)), [(0.15, 0), (0.20, 0.02), (0.20, 0.34), (0.15, 0.35), (0, 0.1)], None, IRN, 'chest', n=10, mat=FE)         # exhaust stack
    # one fire, and it is on top: out of the stack and off the pallets on its back, half as tall again as he is, streaming away behind; two lesser ones off the shoulders
    n0 = fb('bz0', (0, 1.25, 3.75), 'chest', 0.45); n1 = fb('bz1', (0.05, 1.75, 4.75), n0, 0.8)
    tongue(m, [(0, 1.18, 3.55), (-0.32, 1.36, 4.30), (0.28, 1.62, 5.10), (-0.16, 1.98, 5.95), (0.30, 2.40, 6.85)], 0.70, n0, tip=n1, n=10, st=12, a0=0.04, flat=0.75, forks=((0.28, (0.75, 0.25, 0.55), 1.05, 0.62), (0.44, (-0.72, 0.3, 0.55), 1.0, 0.60), (0.66, (0.5, 0.4, 0.55), 0.62, 0.5)))
    for s, L in ((1, 'L'), (-1, 'R')):
        tongue(m, [(0.42 * s, 1.24, 3.60), (0.92 * s, 1.38, 4.22), (0.80 * s, 1.56, 4.94), (1.28 * s, 1.86, 5.85 - 0.30 * (s < 0))], 0.48, fb('bs' + L, (0.42 * s, 1.3, 3.7), 'chest', 0.6), n=8, st=9, a0=0.08, forks=((0.42, (0.7 * s, 0.2, 0.45), 0.55, 0.65),))
        h_ = 1.0 if s > 0 else 0.88; o = V((1.56 * s, 0.22, 3.86)); n0 = fb('kf0' if s > 0 else 'kf1', o + Z * 0.1, 'pl3', 0.55)
        tongue(m, [o, o + V((0.18 * s, 0.24, 0.56)) * h_, o + V((-0.02 * s, 0.58, 1.06)) * h_, o + V((0.36 * s, 1.02, 1.68)) * h_], 0.50, n0, n=9, st=9, loose=True, flat=0.85, forks=((0.26, (0.7 * s, -0.1, 0.6), 0.70, 0.6), (0.46, (-0.55 * s, 0.35, 0.6), 0.62, 0.55)))
    LK = []
    for k, (x, y, z) in enumerate(((0.55, 2.1, 5.7), (-0.65, 1.9, 5.3), (0.05, 2.3, 6.5), (1.7, 1.2, 5.0), (-1.7, 1.1, 4.8))):      # and what it sends up
        p = V((x, y, z)); b = 'lk%d' % k; m.bone(b, p, 'chest'); LK.append(b); tongue(m, [p - Z * 0.15, p + V((0.05, 0, 0)), p + V((-0.03, 0.03, 0.13)), p + V((0.05, 0.06, 0.28))], 0.11, b, a0=0.18, n=5, st=5)
        lump(m, p + V((0.22, 0.05, 0.1)), 0.04, YEL, b, seed=k, mat='fire', sub=1)
    m.bone('pyre', (0, CY, 3.40), 'pl3')                                     # what is left burning when he has come down
    tongue(m, [(0, CY, 3.36), (0.12, CY, 3.72), (-0.10, CY, 4.05), (0.10, CY, 4.5)], 0.34, 'pyre', n=8, st=7, loose=True, forks=((0.3, (0.7, 0, 0.6), 0.5, 0.6), (0.4, (-0.7, 0, 0.6), 0.45, 0.6)))

    # ---- a neck: black, set back, so that the chin has a shadow under it and the shoulders a gap on either side
    rbox(m, (0, -0.34, 3.56), (0.62, 0.62, 0.66), CH, 'chest', bevel=0.03, mat=TM); rbox(m, (0, -0.40, 3.42), (0.92, 0.80, 0.14), BLK, 'chest', bevel=0.03, mat=FE)

    # ---- the head: a crate, the wrong way up
    fx = lambda *c: HF.p(*c)
    rbox(m, fx(0, 0.06, 0.08), (0.86, 0.66, 0.62), CH, 'head', rot=HF.R, bevel=0.02, mat=TM)
    hot(rbox(m, fx(0, 0.02, 0.0), (0.8, 0.62, 0.7), ORA, 'head', rot=HF.R, bevel=0.05, mat='fire', seg=0.4), lambda v: ramp([ORA, C('#ffa826'), YEL], 0.5 + noise.noise(v * 4)))
    for sd, r in (('X', 90), ('x', -90), ('Y', 180)):                       # sides and back
        q = Fr(HF.p(0, 0.06, 0.08), HF.r((0, 0, r))); hw, hd = (0.33, 0.43) if sd != 'Y' else (0.43, 0.33)
        for i in range(3):
            board(q, (0, -hd - 0.01, -0.22 + 0.22 * i), (2 * hw, 0.05, 0.185), 'head', FRSH, seg=0.7, ember=0)
        for s in (1, -1):
            board(q, (s * (hw - 0.02), -hd - 0.05, 0), (0.12, 0.05, 0.74), 'head', PINE3, seg=0.8, ember=0)
    Fz = Fr(HF.p(0, -0.29, 0.08), HF.R)
    board(Fz, (0, -0.05, 0.27), (0.96, 0.17, 0.17), 'head', FRSH, seg=0.48, k=-0.1, ember=0); board(Fz, (0, -0.05, -0.135), (0.92, 0.16, 0.15), 'head', FRSH, seg=0.46, k=-0.12, ember=0)      # boards as thick as a fist: the eyes lie deep behind them
    for x, w in ((0, 0.15), (0.41, 0.14), (-0.41, 0.14)):
        board(Fz, (x, -0.085 if x else -0.045, 0.06), (w, 0.17, 0.5 if x else 0.3), 'head', PINE3, seg=0.3, k=-0.1, ember=0)
    rbox(m, Fz.p(0, 0.04, 0.06), (0.8, 0.03, 0.3), BLK, 'head', rot=HF.R, bevel=0.005, mat=FE)
    for s in (1, -1):                                                        # eyes: what shows through the gap, white in the middle and going out at the boards
        ec = Fz.p(0.205 * s, 0, 0.045)
        hot(plate(m, Fr(Fz.p(0.215 * s, -0.035, 0.045), HF.R), [(-0.14, 0.07 - 0.07 * s), (-0.13, -0.10), (0.13, -0.10), (0.14, 0.07 + 0.07 * s)], 0.03, WHITEHOT, 'eyes', 0.008, mat='fire', cells=0.055), lambda v, ec=ec: ramp([C('#fffbe6'), C('#fff2c0'), C('#ffc83a'), C('#ff8a1c'), C('#f2560e')], (((v - ec).dot(X) / 0.17) ** 2 + ((v - ec).z / 0.125) ** 2) ** 0.5 * 0.80))
        hot(plate(m, Fr(Fz.p(0.195 * s, -0.075, 0.015), HF.R), [(-0.026, 0), (0, -0.075), (0.026, 0), (0, 0.075)], 0.012, DEEP, 'pup', 0.003, mat='fire'), lambda v: C('#7a1204'))
        board(Fz, (0.24 * s, -0.155, 0.235), (0.48, 0.09, 0.12), 'head', PINE3, rot=(0, -20 * s, 0), broke=0.05, seg=0.25, k=0.55, ember=0.6)
        for x, z in ((0.41 * s, 0.26), (0.41 * s, -0.13)):
            m.ball(Fz.p(x, -0.175, z), 0.025, STL, 'head', mat=FE, sub=1)
    # the jaw: the crate's other half, nails up
    J = Fr(HF.p(0, -0.02, -0.36), HF.r((9, 0, 0)))
    board(J, (0, -0.42, -0.01), (0.94, 0.09, 0.23), 'jaw', FRSH, seg=0.47, k=-0.06, ember=0); board(J, (0, -0.05, -0.1), (0.9, 0.78, 0.05), 'jaw', PINE3, seg=0.45, ember=0)
    for s in (1, -1):
        board(J, (0.44 * s, -0.04, 0.0), (0.06, 0.76, 0.2), 'jaw', PINE3, seg=0.4, ember=0); board(J, (0.42 * s, -0.48, 0.0), (0.13, 0.06, 0.28), 'jaw', PINE3, seg=0.3, k=-0.05, ember=0)
    for k in range(7):                                                       # teeth
        x = -0.33 + 0.11 * k; q = J.p(x, -0.40, 0.09); d_ = HF.d(0.12 * jit(1), -0.08, 1).normalized(); L_ = 0.15 + 0.05 * (k % 2); m.cone(q, q + d_ * L_, 0.026, 0.006, STL, 'jaw', n=5, mat=FE)
        if k < 6:
            q = Fz.p(x + 0.055, -0.07, -0.2); m.cone(q, q - HF.d(0.1 * jit(1), 0.05, 1).normalized() * (0.13 + 0.05 * ((k + 1) % 2)), 0.026, 0.006, STL, 'head', n=5, mat=FE)
    hot(rbox(m, J.p(0, -0.05, 0.02), (0.78, 0.64, 0.14), YEL, 'jaw', rot=J.R, bevel=0.04, mat='fire'), lambda v: YEL)
    lb = Fr(J.p(0.17, -0.465, -0.015), J.r((0, -5, 0))); plate(m, lb, [(-0.17, -0.07), (0.17, -0.07), (0.17, 0.07), (-0.17, 0.07)], 0.015, WHT, 'jaw', 0.004, mat=CL)                       # an address label for a plaster
    flat(m, lb, [[(-0.14, -0.05), (-0.13, -0.05), (-0.13, 0.05), (-0.14, 0.05)]] + [[(-0.1 + 0.035 * k, -0.05), (-0.1 + 0.035 * k + 0.012 + 0.008 * (k % 3), -0.05), (-0.1 + 0.035 * k + 0.012 + 0.008 * (k % 3), 0.05), (-0.1 + 0.035 * k, 0.05)] for k in range(7)], BLK, 'jaw', CL, 0.019)
    ar = Fr(HF.p(0, 0.4, 0.42), HF.r((-90, 0, 0)))
    for i in range(3):                                                       # lid, ajar
        board(Fr(HF.p(0, 0.4, 0.42), HF.r((9, 0, 0))), (0, -0.62 + 0.27 * i, 0.03), (0.98, 0.24, 0.05), 'lid', FRSH, seg=0.3, k=-0.12, ember=0.2, broke=0.03)
    lf = Fr(HF.p(0, 0.06, 0.535), HF.r((-81, 0, 180))); flat(m, lf, [[(-0.06, -0.16), (0.06, -0.16), (0.06, 0.04), (-0.06, 0.04)], [(-0.16, 0.04), (0.16, 0.04), (0.0, 0.22)]], RED, 'lid', CL, 0.012); flat(m, lf, [[(-0.2, -0.22), (0.2, -0.22), (0.2, -0.185), (-0.2, -0.185)]], RED, 'lid', CL, 0.012)
    # reversing beacon
    bc = Fr(HF.p(-0.3, 0.02, 0.5), HF.R); m.bone('beac', bc.o, 'lid'); rings(m, bc.o, bc.d(0, 0, 1), [(0.13, 0), (0.13, 0.05), (0.1, 0.06)], None, BLK, 'lid', n=12, mat=PW); hot(rings(m, bc.p(0, 0, 0.05), bc.d(0, 0, 1), [(0.1, 0), (0.105, 0.1), (0.08, 0.17), (0, 0.2)], None, ORA, 'beac', n=10, mat='fire', thr=60), lambda v: C('#ff9a14'))
    rbox(m, bc.p(0, -0.075, 0.13), (0.1, 0.09, 0.14), BLK, 'beac', rot=bc.R, bevel=0.015, mat=PW)

    swell(m, ['head', 'jaw', 'eyes', 'pup', 'lid', 'beac'], HF.p(0, 0.1, 0), 1.20)

    # ---- splinters and sparks for the slam
    hc = V((0, -2.35, 0.04)); m.bone('hitfx', hc, 'root'); blast(m, hc, 'hitfx', 1.25, seed=5, n=9)

    # ---- up on its legs: everything above the ankles is stretched or lifted, so that it towers and the thighs carry
    UP = 0.30; dz = lambda z: UP * max(0, min(1, (z - 0.5) / 1.0)); LEG = {q + L for q in ('leg', 'shin', 'foot') for L in 'LR'}
    for pc in m.pieces:
        if pc['bone'] in LEG:
            pc['v'] = [Vector((v.x, v.y, v.z + dz(v.z))) for v in pc['v']]
        elif pc['bone'] != 'hitfx':
            pc['v'] = [v + Z * UP for v in pc['v']]
    for b, (hd, par) in list(m.bones.items()):
        if b not in ('root', 'hitfx'):
            m.bones[b] = (hd + Z * (dz(hd.z) if b in LEG else UP), par)

    # ---- motion
    nofx = {'hitfx': P(s=0.02), 'pyre': P(s=0.02)}
    beac = lambda t, k=2: {'beac': P(rot=(0, 0, 360 * k * t))}
    grow = lambda k: {b: P(s=(1 + 0.3 * (k - 1), 1 + 0.3 * (k - 1), k)) for b in FL if b[:2] != 'gf' and b != 'bz1'}
    feed = lambda k: {'blz': P(s=(1, 1, max(0.02, k))), **{'gf%d' % i: P(s=(1 + 0.15 * k, 1, 1 + 0.5 * k)) for i in range(3)}}      # 0: banked, 1: roaring

    def stack(t, k=1.0, n=1, sq=0.0):                                        # the pile shuffles, one pallet after the other
        o = {'pl%d' % i: P(loc=(0.025 * k * sn(n * t, 0.13 * i), 0.012 * k * sn(n * t, 0.13 * i + 0.3), 0.012 * k * sn(2 * n * t, 0.1 * i) - sq * 0.035 * (i - 1)), rot=(0, 0.8 * k * sn(n * t, 0.17 * i), 2.2 * k * sn(n * t, 0.15 * i))) for i in range(4)}
        return o

    def idle(t):
        ck = bump(t, 0.5, 0.58, 0.8)                                         # opens and shuts one hand, tilts its head at you
        return merge(nofx, feed(0), beac(t), stack(t), {'body': P(loc=(0.04 * sn(t), 0, 0.03 * sn(2 * t)), rot=(1.2 * sn(2 * t, 0.1), 1.5 * sn(t), 0)), 'chest': P(rot=(2 + 1.6 * sn(2 * t, 0.15), 1.2 * sn(t, 0.1), 3 * sn(t, 0.05))), 'head': P(rot=(2 * sn(2 * t, 0.4), 13 * ck, 11 * sn(t, 0.2))), 'jaw': P(rot=(8 + 5 * sn(2 * t, 0.3), 0, 0)), 'lid': P(rot=(-5 - 4 * sn(2 * t, 0.3), 0, 0)), 'door': P(rot=(0, 0, 9 * sn(t, 0.3))), 'core': P(s=(1, 1, 1)), 'pup': P(loc=(0.035 * sn(t, 0.2) + 0.02 * ck, 0, 0.012 * sn(2 * t))),
                                                'wingL': P(rot=(1.5 * sn(2 * t, 0.2), 2 * sn(t, 0.3), 0)), 'wingR': P(rot=(1.5 * sn(2 * t, 0.3), 2 * sn(t, 0.1), 0)), 'armL': P(rot=(3 * sn(2 * t, 0.2), -2 * sn(t), 0)), 'armR': P(rot=(3 * sn(2 * t, 0.35), -2 * sn(t), 0)), 'foreR': P(rot=(-12 * ck, 0, 0)), 'handL': P(rot=(3 * sn(2 * t, 0.5), 0, 0)), 'handR': P(rot=(3 * sn(2 * t, 0.6) - 16 * ck, 0, 0))})
    m.clip('idle', 3.2, idle, True)

    MD, MF, MS = 0.76, 0.45, 4.4 * 0.76 * 0.45                               # clip, share a foot is down, stride: still on the floor at 4.4 m/s (js/monanim.js STRIDE)

    def foot(ph):
        def mv(c, t):
            if c == 'turn':                                                  # steps in its own prints, one foot and then the other
                k = max(0.0, math.sin(math.tau * (t + ph))); return V((0, 0, 0.26 * k)), (0, 0, 0)
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < MF:
                return V((0, MS * (u / MF - 0.5), 0)), (0, 0, 0)
            k = (u - MF) / (1 - MF); return V((0, MS * (0.5 - ease(k)), 0.42 * math.sin(math.pi * k))), (16 * math.sin(math.pi * k) * (1 - 1.7 * k), 0, 0)
        return mv
    for _, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):
        b = sn(2 * t, 0.1)
        return merge(nofx, feed(0), beac(t, 1), stack(t, 1.8), {'body': P(loc=(0.1 * sn(t, 0.05), 0, 0.07 * b - 0.17), rot=(7, 5 * sn(t, 0.05), 5 * sn(t, 0.3))), 'chest': P(rot=(7 + 2 * b, -3 * sn(t, 0.05), -9 * sn(t, 0.3))), 'head': P(rot=(-8 - 3 * b, 0, 5 * sn(t, 0.3))), 'jaw': P(rot=(12 + 8 * b, 0, 0)), 'lid': P(rot=(-8 - 8 * b, 0, 0)), 'door': P(rot=(0, 0, 14 * sn(t, 0.2))),
                                                     'wingL': P(rot=(3 * b, 0, 0)), 'wingR': P(rot=(-3 * b, 0, 0)), 'armR': P(rot=(14 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(6 * sn(t, 0.35), 0, 0)), 'armL': P(rot=(-14 * sn(t, 0.3), 0, 0)), 'foreL': P(rot=(-6 * sn(t, 0.35), 0, 0)), **{b_: P(rot=(-12, 0, 0)) for b_ in FL if b_[:2] in ('bz', 'bs', 'kf')}})
    m.clip('move', MD, move, True)
    m.clip('turn', 0.52, lambda t: merge(idle(0.0), {'body': P(loc=(-0.09 * sn(t), 0, 0.05 * abs(sn(t)) - 0.08), rot=(3, -4 * sn(t), 0)), 'chest': P(rot=(4, 3 * sn(t), 0))}), True)      # js/monanim.js: when it has to face somebody else

    def attack(t):
        w = seg(t, 0.0, 0.3) * (1 - seg(t, 0.31, 0.42)); k = seg(t, 0.31, 0.42) * (1 - seg(t, 0.6, 1.0)); im = bump(t, 0.4, 0.46, 0.7); fx = bump(t, 0.41, 0.44, 0.57); q = math.sin(t * 75) * bump(t, 0.41, 0.45, 0.62)
        return merge(beac(t, 1), stack(t, 1.0 + 3 * im, sq=im), grow(1 + 0.45 * w + 0.15 * k), feed(max(w, 0.8 * k)), {'pyre': P(s=0.02), 'hitfx': P(s=max(0.02, 1.1 * fx), rot=(0, 0, 60 * t)), 'body': P(loc=(0, 0.25 * w - 0.42 * k, 0.05 * w - 0.44 * k + 0.02 * q), rot=(-6 * w + 10 * k, 0, 0)), 'chest': P(rot=(-13 * w + 20 * k + q, 0, 0)), 'head': P(rot=(4 * w - 18 * k, 0, 0)), 'jaw': P(rot=(18 * w + 26 * k, 0, 0)), 'lid': P(rot=(-10 * w - 34 * im, 0, 0)), 'eyes': P(s=1 + 0.15 * k), 'door': P(rot=(0, 0, 30 * im)),
                                                                                'armR': P(rot=(-112 * w - 12 * k, 0, 6 * w + 16 * k)), 'foreR': P(rot=(-26 * w + 10 * k, 0, 12 * k)), 'handR': P(rot=(-34 * w + 14 * k, 0, 0)), 'armL': P(rot=(-112 * w - 12 * k, 0, -6 * w - 16 * k)), 'foreL': P(rot=(-26 * w + 10 * k, 0, -12 * k)), 'handL': P(rot=(-34 * w + 14 * k, 0, 0)), 'wingL': P(rot=(-6 * k, 0, 0)), 'wingR': P(rot=(-6 * k, 0, 0))})
    m.clip('attack', 0.78, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 42) * (1 - t) * k
        return merge(nofx, beac(t, 1), stack(t, 3.0 * k, n=2), feed(0.5 * k), grow(1 - 0.35 * k), {'body': P(loc=(0, 0.08 * k, 0), rot=(-4 * k, 0, 4 * k)), 'chest': P(rot=(-7 * k, 2 * j, 6 * k)), 'head': P(rot=(-10 * k, 8 * j, -9 * k)), 'jaw': P(rot=(22 * k, 0, 0)), 'lid': P(rot=(-26 * k, 0, 0)), 'eyes': P(s=(1, 1, 1 - 0.7 * k)), 'armR': P(rot=(-8 * k, 6 * k, 0)), 'armL': P(rot=(-8 * k, -6 * k, 0))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return merge(nofx, beac(t, 3), stack(t, 1.6, n=3), grow(1.35 + 0.1 * b), feed(0.85 + 0.15 * b), {'body': P(loc=(0.012 * j, 0, -0.06 + 0.05 * b), rot=(6 + 2 * b, 0, 4 * sn(t))), 'chest': P(rot=(6 + 3 * b, 0, -7 * sn(t))), 'head': P(rot=(-10 + 5 * b, 1.5 * j, 6 * sn(t))), 'jaw': P(rot=(24 + 7 * j, 0, 0)), 'lid': P(rot=(-20 - 9 * j, 0, 0)), 'eyes': P(s=1.12), 'door': P(rot=(0, 0, 24 + 8 * j)),
                                                                               'armR': P(rot=(-18 + 12 * b, 4, 0)), 'armL': P(rot=(-18 - 12 * b, -4, 0)), 'handR': P(rot=(-8 * b, 0, 0)), 'handL': P(rot=(8 * b, 0, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Opens the furnace on you: chest out, forks thrown wide and up beside the head, everything in it roaring."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t); fl = 0.5 + 0.5 * b
        return merge(nofx, beac(t, 2), stack(t, 0.5, n=2, sq=0.6), grow(1.25 + 0.15 * b), feed(0.9 + 0.1 * b), {'body': P(loc=(0, 0.08, -0.12 + 0.03 * b), rot=(-3, 0, 0)), 'chest': P(rot=(-8 + 2.5 * b, 0, 0)), 'head': P(loc=(0, 0, 0.02), rot=(4 + 3 * b, j, 0)), 'jaw': P(rot=(26 + 6 * j, 0, 0)), 'lid': P(rot=(-16 - 8 * j, 0, 0)), 'eyes': P(s=1.12 + 0.06 * b), 'core': P(s=(1.04, 1.3, 1.08 + 0.05 * b)), 'door': P(rot=(0, 0, 34 + 8 * j)),
                                                                                        'armR': P(rot=(-18 + 4 * b, 50, 0)), 'foreR': P(rot=(-100 - 4 * b, -62, 0)), 'handR': P(rot=(-10, 0, 0)), 'armL': P(rot=(-18 - 4 * b, -50, 0)), 'foreL': P(rot=(-100 + 4 * b, 62, 0)), 'handL': P(rot=(-10, 0, 0)), 'wingL': P(rot=(-4, 5, 0)), 'wingR': P(rot=(-4, -5, 0))})
    m.clip('cast', 1.6, cast, True)
    flicker(m, FL, rate=2.0)
    rise(m, LK, 1.1, 1.0)

    # death: the straps let go. It ends the way it should have been stored: flat, and out of the walkway, mostly
    A_ = 0.3
    tg = {'body': ((0, 0.25, 0.26), (0, 0, 16), A_, A_ + 0.16, dict(hop=0.03)), 'chest': ((0.0, 0.2, 0.55), (-62, 0, 8), A_ + 0.04, A_ + 0.26, dict(hop=0.0))}
    pos = [((0.1, 0.1, 0.66), (2, 3, 12)), ((-0.45, -0.40, 0.74), (-12, 6, -22)), ((0.32, 0.05, 1.08), (3, -4, 38)), ((0.05, 0.05, 1.44), (3, -5, 16))]
    for i, (p, r) in enumerate(pos):
        tg['pl%d' % i] = (p, r, A_ + 0.03 * i, A_ + 0.22 + 0.04 * i, dict(hop=0.04))
    tg.update({'head': ((-0.35, -1.75, 0.42), (0, 0, 24), A_ + 0.05, 0.72, dict(arc=0.5, spin=(360, 0, 0), hop=0.14)),
               'armL': ((1.95, 0.1, 0.62), (0, 84, 24), A_, A_ + 0.26, dict(hop=0.05)), 'armR': ((-1.95, 0.75, 0.60), (0, -84, -16), A_, A_ + 0.26, dict(hop=0.05)), 'wingL': ((0.95, 1.7, 0.55), (-70, 0, 20), A_ + 0.04, A_ + 0.34, dict(hop=0.05)), 'wingR': ((-1.0, 1.75, 0.5), (-74, 0, -24), A_ + 0.02, A_ + 0.3, dict(hop=0.05)),
               'door': ((1.05, -1.7, 0.08), (88, 0, 50), A_, 0.62, dict(arc=0.3, spin=(0, 360, 0), hop=0.06)), 'footL': ((1.05, -0.35, 0.46), (0, 0, 30), A_, A_ + 0.14, dict(hop=0.03)), 'footR': ((-0.95, -0.2, 0.46), (0, 0, -24), A_, A_ + 0.14, dict(hop=0.03))})

    def last(t):
        r = seg(t, 0.02, 0.18); q = r * (1 - seg(t, 0.28, 0.36)); f = seg(t, 0.3, 0.55); sh = math.sin(t * 70) * q; em = 1 - 0.95 * seg(t, 0.45, 0.8)
        p = merge({'hitfx': P(s=0.02), 'pyre': P(s=max(0.02, 0.95 * seg(t, 0.5, 0.75) * (1 + 0.08 * math.sin(t * 50))))}, feed(1 - seg(t, 0.3, 0.6)), {b: P(s=0.02) for b in LK}, {'beac': P(rot=(0, 0, 720 * seg(t, 0, 0.9)))}, {'body': P(rot=(-4 * q, 2 * sh, 0)), 'chest': P(rot=(-9 * q, 3 * sh, 0)), 'head': P(rot=(-14 * q, 7 * sh, 0)), 'jaw': P(rot=(30 * r - 10 * f, 0, 0)), 'lid': P(rot=(-30 * q, 0, 0)), 'eyes': P(s=max(0.03, 1 + 0.2 * r - 1.3 * seg(t, 0.74, 0.88))), 'armR': P(rot=(-30 * q, 16 * q, 0)), 'armL': P(rot=(-30 * q, -16 * q, 0)), 'core': P(s=max(0.3, 1 - 0.7 * f)),
                                                                     'legL': P(s=max(0.3, 1 - 0.7 * f)), 'legR': P(s=max(0.3, 1 - 0.7 * f)), **{'pl%d' % i: P(rot=(0, 2 * sh * (-1) ** i, 0)) for i in range(4)}})
        for i, b in enumerate(FL):
            fl = 0.1 * math.sin(t * 55 + i * 2.1); k = (1 + 0.4 * r) * em * (1 - 0.97 * seg(t, 0.24, 0.46) if b[:2] != 'gf' else 1) * (1 + fl); p[b] = P(rot=(6 * math.sin(t * 28 + i), 0, 0), s=max(0.02, k))
        return p
    scatter2(m, tg, 2.4, last, hop=0.05)
