"""The two room bosses of The Fungal Deeps (see monsters.py): Gillmaster Fenn and The Puffball Choir.
Both face -Y and are built a little under their size in the game: js/world.js scales Fenn by 1.15 and the choir by 1.4."""
import math, random
from monlib import *
from monlib import _rotm, _align
from monlib_c import boss, chain, smooth, nz, follow
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
from mon_folk import basis
from monlib_c import world_of
from mon_bosses_a import Blob, lift, shroomlet, plus
import json, struct
import monlib as ML
import monlib_c as MLC

# 'flare': light with a gradient in it. The other glows are one flat emissive colour; this one is an unlit material that shows the
# vertex colours as they are (times FLARE_K), so a flame can be white inside and dark red at its edge. One material a model;
# js/monanim.js turns it up when the boss sings or strikes and down when it dies.
FLK = (1.0, 0.8, 0.4); FLARE_K = 1.35
ML.GLOW_PEAK['flare'] = 1.0; ML.GLOW_BASE['flare'] = 1.0


def flare(pc, fn):
    """Per-vertex light for a piece built with mat='flare', col=FLK."""
    pc['cf'] = fn; return pc


def unlit(path):
    """Rewrites the flare material of a finished GLB as KHR_materials_unlit."""
    d = open(path, 'rb').read(); n = struct.unpack_from('<I', d, 12)[0]; js = json.loads(d[20:20 + n]); rest = d[20 + n:]
    for mt in js['materials']:
        if mt['name'].endswith('_flare'):
            mt.pop('emissiveFactor', None); mt['pbrMetallicRoughness'] = dict(baseColorFactor=[FLARE_K, FLARE_K, FLARE_K, 1], roughnessFactor=1, metallicFactor=0); mt['extensions'] = {'KHR_materials_unlit': {}}
    js['extensionsUsed'] = [x for x in js.get('extensionsUsed', []) if x not in ('KHR_materials_emissive_strength', 'KHR_materials_unlit')] + ['KHR_materials_unlit'] + (['KHR_materials_emissive_strength'] if any('KHR_materials_emissive_strength' in mt.get('extensions', {}) for mt in js['materials']) else [])
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(jb) + len(rest)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + rest)


# ---- a real hole in the fused skin: m.cuts[group] = (inside(p) -> 0 in the middle .. 1 at the edge, onto(p) -> the nearest point of the edge)
_fuse0 = MLC._fuse_c


def _fuse_cut(m, grp, pieces, target):
    vs, fs, *rest = _fuse0(m, grp, pieces, target); cut = getattr(m, 'cuts', {}).get(grp)
    if cut:
        d = [cut[0](v) for v in vs]; fs = [f for f in fs if max(d[i] for i in f) >= 1.08]; used = sorted({i for f in fs for i in f}); at = {i: k for k, i in enumerate(used)}
        vs = [cut[1](vs[i]) if d[i] < 1.0 else vs[i] for i in used]; fs = [[at[i] for i in f] for f in fs]; rest = [[q[i] for i in used] for q in rest]
    return (vs, fs, *rest)


MLC._fuse_c = _fuse_cut


# ---- posing by where things should be, instead of by angles
def _loc(p, b):
    v = p.get(b) or P(); return v, _rotm(tuple(v[3:6])).to_quaternion()


def _set(p, b, q1, k):
    v, q0 = _loc(p, b); q1 = q1.copy()
    if q0.dot(q1) < 0:
        q1.negate()
    e = q0.slerp(q1, k).to_euler('XYZ'); p[b] = list(v[:3]) + [math.degrees(x) for x in e] + list(v[6:])


def orient(m, p, b, R, k=1.0):
    """Turns bone b k of the way to the world rotation R (identity = as built)."""
    if k > 0:
        _set(p, b, (world_of(m, p, m.bones[b][1])[1].normalized().inverted() @ _rotm(R)).to_quaternion(), k)


def place(m, p, b, T, k=1.0):
    """Moves bone b k of the way to the world point T."""
    pp, pr = world_of(m, p, m.bones[b][1]); v = list(p.get(b) or P()); d = pr.inverted() @ (V(T) - pp) - (m.bones[b][0] - m.bones[m.bones[b][1]][0])
    p[b] = [v[i] + (d[i] - v[i]) * k for i in range(3)] + v[3:]


def reach(m, p, nm, T, k=1.0, pole=(0, 0.3, -1)):
    """Two-bone arm: brings hand+nm k of the way to the world point T, the elbow toward pole."""
    if k <= 0:
        return
    A, F, H = 'arm' + nm, 'fore' + nm, 'hand' + nm; sh, el, wr = (m.bones[b][0] for b in (A, F, H)); S, _ = world_of(m, p, A); Rc = world_of(m, p, m.bones[A][1])[1].normalized()
    a, b = (el - sh).length, (wr - el).length; d = V(T) - S; L = max(abs(a - b) + 0.01, min((a + b) * 0.995, d.length)); d.normalize(); x = (a * a - b * b + L * L) / (2 * L); q = V(pole) - d * V(pole).dot(d); q.normalize()
    E = S + d * x + q * math.sqrt(max(0, a * a - x * x)); W = S + d * L
    Ra = (Rc @ (el - sh)).rotation_difference(E - S).to_matrix() @ Rc; Rf = (Ra @ (wr - el)).rotation_difference(W - E).to_matrix() @ Ra
    _set(p, A, (Rc.inverted() @ Ra).to_quaternion(), k); _set(p, F, (Ra.inverted() @ Rf).to_quaternion(), k)

MLC.SURF['skin9'] = (0.72, 0)                                                   # a puffball's skin: the library's skin, cracked into cells by js/mon-glow.js
MLC.SURF['cloth9'] = MLC.SURF.get('cloth', (0.9, 0))                              # the choir's starched linen: the library's cloth, half as coarse and warm in the dark, js/mon-glow.js
MLC.SURF['skin8'] = MLC.SURF.get('skin', (0.72, 0)); MLC.SURF['mushroom_cap9'] = MLC.SURF.get('mushroom_cap', (0.6, 0))      # Gillmaster Fenn's, see there


class Crowned(Blob):
    """A Blob with a second ball grown into the top of it: at() finds the outer of the two."""
    def __init__(self, c, r, rot, c2, r2):
        super().__init__(c, r, rot); self.c2 = V(c2); self.r2 = V(r2)

    def at(self, az, el, out=0.0):
        p, n = Blob.at(self, az, el); d = p - self.c; q = lambda v: V((v.x / self.r2.x, v.y / self.r2.y, v.z / self.r2.z)); o, e = q(self.c - self.c2), q(d); A_, B_, C_ = e.dot(e), o.dot(e), o.dot(o) - 1; D_ = B_ * B_ - A_ * C_
        if D_ > 0:
            t = (-B_ + math.sqrt(D_)) / A_
            if t > 1:
                p = self.c + d * t; k = q(p - self.c2); n = V((k.x / self.r2.x, k.y / self.r2.y, k.z / self.r2.z)).normalized()
        return p + n * out, n


def toward(H, d):
    """The az and el (for H.at) that lie in the world direction d from the middle of the head."""
    q = H.R.transposed() @ V(d); u = V((q.x / H.r.x, q.y / H.r.y, q.z / H.r.z)).normalized(); return math.degrees(math.atan2(u.x, -u.y)), math.degrees(math.asin(max(-1, min(1, u.z))))


rad = math.radians
BR = (('F', 0), ('L', 90), ('B', 180), ('R', -90))


def quad(p, names, r0, r1, base, c=(0, 0, 0)):
    """Weights of a brim or a skirt: the middle rides on base, the rim on the four bones names+F/L/B/R."""
    q = V(p) - V(c); k = smooth(r0, r1, math.hypot(q.x, q.y)) * 0.92; a = math.atan2(q.x, -q.y); w = {base: 1 - k}
    for nm, az in BR:
        x = max(0.0, math.cos(a - rad(az))) ** 2
        if x * k > 0.01:
            w[names + nm] = x * k
    return w


def lerps(tab, x):
    """Smooth table lookup: tab = [(x, value), ...], x descending or ascending."""
    t = sorted(tab)
    if x <= t[0][0]:
        return t[0][1]
    for (a, u), (b, v) in zip(t, t[1:]):
        if x <= b:
            k = (x - a) / (b - a)
            return u + (v - u) * (k * k * (3 - 2 * k) * 0.5 + k * 0.5)
    return t[-1][1]


def dirz(az):
    return V((math.sin(rad(az)), -math.cos(rad(az)), 0))


def oneside(pc, seen):
    """Drops the faces of a closed sheet that nobody can see. seen(face centre, face normal) -> True for a face to keep; the narrow rim faces always stay."""
    vs = pc['v']; out = []
    for f in pc['f']:
        a, b, c, d = (vs[i] for i in f); n = (c - a).cross(d - b); thin = min((b - a).length, (d - a).length, (c - b).length, (d - c).length)
        if thin < 0.03 and n.length < 0.02 or seen((a + b + c + d) / 4, n):
            out.append(f)
    pc['f'] = out; return pc


def drops(m, names, col, n, c, r0, r1, z0, z1, s=0.03, seed=1, seg_=9):
    """Rings of drifting lit spores, one bone each."""
    rnd = random.Random(seed)
    for k, nm in enumerate(names):
        for i in range(n):
            a = math.tau * (i + k / len(names)) / n + k; r = rnd.uniform(r0, r1); z = z0 + (z1 - z0) * ((i * 5 + k * 2) % n) / (n - 1)
            q = s * rnd.uniform(0.75, 1.3); m.lathe([(0, -1.0 * q), (0.72 * q, -0.70 * q), (1.0 * q, 0.0), (0.72 * q, 0.70 * q), (0, 1.0 * q)], col, nm, base=V(c) + V((r * math.sin(a), -r * math.cos(a), z)), n=seg_, thr=180, mat='glow')


def unwring(m, p, nm, part=0.55):
    """Takes part of the hand's roll into the forearm, so the wrist does not wring like a cloth."""
    F, H = 'fore' + nm, 'hand' + nm; ax = (m.bones[H][0] - m.bones[F][0]).normalized(); _, h = _loc(p, H); _, f = _loc(p, F)
    if h.w < 0:
        h.negate()
    half = Quaternion(ax, part * 2 * math.atan2(V((h.x, h.y, h.z)).dot(ax), h.w)); _set(p, F, f @ half, 1); _set(p, H, half.inverted() @ h, 1)


# ------------------------------------------------------------------ boss_gillmaster_fenn
@boss('boss_gillmaster_fenn', tris=26500, size=3.2)
def boss_gillmaster_fenn(m):
    """Returns clerk, grade two, since before the shop closed. Nothing has been handed in for a year, so he has stamped everything else VOID.
    The damp got into him: he has swollen out of his waistcoat (red tape holds it) and his hat was not a hat to begin with."""
    CAP = C('#7a3cc0'); CAPD = C('#3c1a72'); CAPL = C('#b888f0'); RIM = C('#e6d2f4'); WART = C('#f2e4c4'); GILL = C('#d8d098'); GILLD = C('#7c6a58')
    UG = C('#5c3850'); UGD = C('#26122a'); FL = C('#f2cda2'); FLP = C('#e2867a'); FLD = C('#8c5648'); DARK = C('#1d0f1c'); TOOTH_ = C('#e8d48e')
    VEST = C('#e0a01c'); VESTL = C('#f8cc50'); VESTD = C('#a0600e'); SHIRT = C('#fbf2dc'); SHIRTD = C('#a88a70'); TROU = C('#30475e'); SHOE = C('#5e3220'); TIE = C('#b81c34')
    TAPE = C('#d8202c'); PAPER = C('#f6eed8'); INK = C('#3a1a5e'); BRASS = C('#e8ac34'); WOOD = C('#8e4a24'); WOODL = C('#d08a4c'); RUB = C('#c4183c'); GLOW = C('#b6ff2e'); MOSS = C('#6d8a3a')
    m.dirt = C('#33402a'); m.dirt_h = 0.4; m.hue = 0.08; m.edge = 0.4; m.ao = 0.46; m.cool = (0.76, 0.74, 0.90)
    HC = V((0, -0.21, 1.80)); H = Blob(HC, (0.36, 0.34, 0.38), (-18, 0, 0))
    CC = V((0, 0.09, 2.04)); CR = _rotm((-29, 0, 0))
    SH = {1: V((0.46, 0.0, 1.40)), -1: V((-0.46, 0.0, 1.40))}; EL = {1: V((0.90, -0.02, 1.20)), -1: V((-0.94, -0.06, 1.10))}; WR = {1: V((1.26, -0.24, 1.40)), -1: V((-1.08, -0.48, 1.22))}
    # ---- skeleton
    m.bone('hips', (0, 0.02, 0.52)); m.bone('body', (0, 0.02, 0.60), 'hips'); m.bone('belly', (0, -0.05, 0.92), 'body'); m.bone('chest', (0, 0.02, 1.18), 'body')
    m.bone('head', (0, 0.0, 1.50), 'chest'); m.bone('jaw', H.at(0, -10, -0.2)[0], 'head'); m.bone('tash', H.at(0, -14, 0.0)[0], 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('eye' + nm, H.at(sx * 27, 12)[0], 'head'); m.bone('lid' + nm, H.at(sx * 27, 18)[0], 'head')
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm)
        m.bone('leg' + nm, (sx * 0.24, 0.03, 0.50), 'hips'); m.bone('foot' + nm, (sx * 0.29, 0.03, 0.12), 'leg' + nm)
    m.bone('cap', CC, 'head')
    SPINE = [V((0, 0, 0.0)), V((0, -0.09, 0.36)), V((0.02, -0.13, 0.78)), V((0.08, 0.02, 1.16)), V((0.17, 0.32, 1.30)), V((0.25, 0.58, 1.12))]
    m.bone('tip1', CC + CR @ SPINE[2], 'cap'); m.bone('tip2', CC + CR @ SPINE[4], 'tip1'); m.bone('ptag', CC + CR @ SPINE[5], 'tip2')
    for nm, az in BR:
        m.bone('br' + nm, CC + CR @ (dirz(az) * 0.50), 'cap')
    HD = {1: V((0.87, -0.49, 0.0)).normalized(), -1: V((0, -1, 0))}; HL = WR[1] + HD[1] * 0.09; LC = HL + V((0, 0, -0.60)); HRr = WR[-1] + V((0, -0.09, 0.0))
    m.bone('lantern', HL + V((0, 0, -0.04)), 'handL'); m.bone('flame', LC, 'lantern'); m.bone('lsp', LC, 'lantern'); m.bone('stamp', HRr, 'handR')
    for nm in ('spA', 'spB', 'spC'):
        m.bone(nm, (0, 0.05, 1.3))
    m.bone('mark', (-0.30, -1.10, 0.0)); m.patch = unlit
    GL0 = (0.80, 1.0, 0.22); GL1 = (0.42, 0.86, 0.05); GL2 = (0.10, 0.26, 0.02); BOUNCE = C('#a8d03c')      # the light in him: at its source, further out, dying; and what it does to what it falls on
    DRIP = [(70, 0.24), (-74, 0.20), (92, 0.42), (-100, 0.34), (122, 0.26), (-128, 0.40), (142, 0.20)]

    # ---- the hat: a wizard's, grown rather than bought
    def spine(t):
        x = t * (len(SPINE) - 1); i = min(int(x), len(SPINE) - 2); f = x - i
        p0, p1, p2, p3 = SPINE[max(0, i - 1)], SPINE[i], SPINE[i + 1], SPINE[min(len(SPINE) - 1, i + 2)]
        return 0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
    VB = 0.60
    def capl(a, v):
        if v < VB:                                                            # the crown, tip first
            t = 1 - v / VB; c = spine(t); tan = (spine(min(1, t + 0.02)) - spine(max(0, t - 0.02))).normalized(); y = tan.cross(V((1, 0, 0))).normalized(); x = y.cross(tan)
            r = lerps([(0, 0.50), (0.12, 0.43), (0.3, 0.335), (0.5, 0.25), (0.72, 0.15), (0.9, 0.095), (0.97, 0.075), (1.0, 0.012)], t)
            r *= 1 + 0.07 * math.sin(t * 34 + 1.4 * math.sin(a)) * smooth(0.05, 0.25, t) * (1 - t * 0.6)                       # it has been sat on: creases
            r *= 1 + 0.05 * math.sin(3 * a + 5 * t)
            return c + x * math.sin(a) * r - y * math.cos(a) * r
        k = (v - VB) / (1 - VB); f = smooth(-0.1, 0.85, math.cos(a)); r = 0.50 + 0.62 * k ** 0.92 - 0.45 * f * k * k
        r *= 1 + 0.045 * math.sin(5 * a + 0.8) * k + 0.03 * math.sin(11 * a) * k
        z = -0.02 * k + 0.10 * math.sin(k * math.pi) * 0.5 - 0.26 * k * k * (1 - f) * (1 - 0.80 * smooth(0.1, -0.9, math.cos(a))) + 0.32 * k ** 1.8 * f + 0.075 * math.sin(4 * a + 1.1) * k * k + 0.03 * math.sin(9 * a) * k * k
        return V((r * math.sin(a), -r * math.cos(a), z))
    cp = lambda a, v: CC + CR @ capl(a, v)
    def capw(p):
        q = CR.inverted() @ (V(p) - CC)
        if q.z > 0.40:
            return chain([(SPINE[1], 'cap'), (SPINE[2], 'tip1'), (SPINE[3], 'tip1'), (SPINE[4], 'tip2'), (SPINE[5], 'tip2')])(q)
        return quad(q, 'br', 0.50, 0.98, 'cap')
    def capcol(u, v):
        if v < VB:
            c = mix(CAPL, CAP, smooth(0.0, 0.32, v)); return mix(c, CAPD, 0.55 * smooth(0.42, 0.60, v) + 0.16 * math.sin(v * 58 + 1.4 * math.sin(u * math.tau)))
        k = (v - VB) / (1 - VB); s = math.sin(u * math.tau * 26 + 2 * math.sin(k * 5))
        c = mix(CAPD, CAP, smooth(0.0, 0.35, k)); c = mix(c, CAPL, 0.45 * smooth(0.40, 0.75, k) * smooth(1.05, 0.80, k) * (0.6 + 0.4 * s)); return mix(CAP, CAPD, 0.35) if v > 0.975 else c
    AXW = [CC + CR @ spine(i / 12) for i in range(13)]
    m.skin(oneside(m.sheet(lambda u, v: cp(u * math.tau, 0.004 + 0.996 * v), 38, 19, 0.045, capcol, mat='mushroom_cap', bone='cap', closed=True), lambda c, n: n.dot(c - min(AXW, key=lambda q: (q - c).length)) > 0 if (CR.transposed() @ (c - CC)).z > 0.12 else (CR.transposed() @ n).z > 0.35 * n.length), capw)
    rv, rc = [], []; NE = 38                                                  # the edge of it is flesh, two fingers thick and rolled under, with a pale line where the skin ends
    for q in range(NE):
        a = math.tau * q / NE; e_ = cp(a, 1.0); i_ = cp(a, 0.965); o_ = (e_ - i_).normalized(); t_ = cp(a + 0.05, 1.0) - cp(a - 0.05, 1.0); n_ = o_.cross(t_).normalized(); n_ = n_ if n_.dot(CR @ V((0, 0, 1))) > 0 else -n_; f_ = 1 + 0.25 * math.sin(7 * a + 1)
        rv += [i_ + n_ * 0.0245, e_ + n_ * 0.020 + o_ * 0.008, e_ + o_ * 0.026 * f_ - n_ * 0.004, e_ + o_ * 0.014 - n_ * 0.030 * f_, i_ - n_ * 0.040]; rc += [mix(CAP, CAPD, 0.30), mix(CAP, CAPD, 0.10), C('#c8b496'), C('#5a3a62'), UGD]
    rf = [[a * 5 + b, a * 5 + b + 1, ((a + 1) % NE) * 5 + b + 1, ((a + 1) % NE) * 5 + b] for a in range(NE) for b in range(4)]; rf = rf if (rv[1] - rv[0]).cross(rv[6] - rv[1]).dot(CR @ V((0, 0, 1))) > 0 else [f[::-1] for f in rf]
    m.pieces.append(dict(v=rv, f=rf, col=CAP, bone='cap', mat='skin', fuse=None, thr=180, tint=0.0, vc=rc, wf=capw))
    def unn(a, v):                                                           # straight out of the underside
        e = 0.012; n = (capl(a + 0.03, v) - capl(a - 0.03, v)).cross(capl(a, min(1, v + e)) - capl(a, max(VB, v - e))).normalized(); return n if n.z < 0 else -n
    def under(a, w):                                                         # w 0 at the head, 1 at the rim
        v = VB + 0.02 + (0.968 - VB) * w; q = capl(a, v) + unn(a, v) * 0.04; q.z -= 0.07 * (1 - w); s = 1 - 0.42 * (1 - w) ** 2; return CC + CR @ V((q.x * s, q.y * s, q.z))
    m.skin(oneside(m.sheet(lambda u, v: under(-u * math.tau, v), 44, 5, 0.02, lambda u, v: mix(mix(UGD, UG, 0.10 + 0.55 * v), BOUNCE, 0.28 * smooth(0.45, 0.0, v)), mat='mushroom_cap', bone='cap', closed=True), lambda c, n: (CR.transposed() @ n).z < 0), capw)
    for i in range(42):                                                       # gills, one in three lit, brightest where it leaves the head and out before the rim
        a = math.tau * (i + 0.5) / 42; lit = i % 3 == 1
        if not lit and math.cos(a) < -0.35 and i % 3 == 0:
            continue                                                          # nobody sees all of them at the back
        w0 = 0.02 if i % 2 else 0.10; vs, fs, cs = [], [], []; sd = CR @ V((math.cos(a), math.sin(a), 0)) * 0.020
        for j, h in enumerate((0.0, 0.095, 0.12, 0.09, 0.0)):
            w = w0 + (0.97 - w0) * j / 4; q = under(a, w); dn = CR @ unn(a, VB + 0.02 + (0.968 - VB) * w); sw = sd * ((1.0, 0.95, 0.72, 0.42, 0.2)[j] if lit else 1.0); vs += [q + sw, q + dn * h, q - sw]
            if lit:
                b_ = (0.92, 0.70, 1.0, 0.62, 0.82, 0.97, 0.66)[(i // 3) % 7]; c = tuple(x * b_ for x in ((1.0, 0.96, 0.52), (0.80, 0.93, 0.20), (0.33, 0.66, 0.055), (0.085, 0.27, 0.025), (0.02, 0.085, 0.015))[j]); cs += [mix(c, (0.03, 0.13, 0.015), 0.70), c, mix(c, (0.03, 0.13, 0.015), 0.70)]      # no two burn alike
            else:
                e = (1.0, 0.72, 0.38, 0.14, 0.04)[j]; b_ = (0.92, 0.70, 1.0, 0.62, 0.82, 0.97, 0.66)[((i + 1) // 3) % 7]; sh_ = mix((0.020, 0.011, 0.028), (0.045, 0.022, 0.050), j / 4); lo_ = tuple(a_ + b__ * e * b_ for a_, b__ in zip(sh_, (0.115, 0.215, 0.018))); mi_ = tuple(a_ + b__ * e * b_ for a_, b__ in zip(sh_, (0.050, 0.095, 0.010))); cs += [lo_, mi_, sh_] if i % 3 == 0 else [sh_, mi_, lo_]      # the side that looks at a lit one has its light on it
        for j in range(4):
            b = j * 3; fs += [[b, b + 3, b + 4, b + 1], [b + 1, b + 4, b + 5, b + 2]]
        m.pieces.append(dict(v=vs, f=fs, col=FLK, bone='cap', mat='flare', fuse=None, thr=180, tint=0.0, wf=capw, vc=cs))
    def onc(az, v):
        a = rad(az); p = cp(a, v); e = 0.02; n = (cp(a, min(1, v + e)) - cp(a, max(0, v - e))).cross(cp(a + e, v) - cp(a - e, v)).normalized(); return p, (n if n.dot(CR @ V((math.sin(a) * 0.5, -math.cos(a) * 0.5, 1))) > 0 else -n)
    rnd = random.Random(5)
    for az, v, r in ((20, .80, .10), (56, .73, .085), (78, .87, .135), (118, .80, .10), (152, .88, .13), (-168, .76, .12), (-124, .87, .14), (-86, .75, .10), (-40, .84, .11),
                     (22, .40, .095), (-52, .33, .09), (84, .28, .075), (-112, .42, .10), (142, .36, .085), (34, .19, .05)):      # soft scales of the old veil, each in the dark ring it has pressed into the cap
        p, n = onc(az, v); M = basis(n, V((1, 0.2, 0))); k = 12 if r >= 0.1 else 9; ph = rnd.random() * 6; e = rnd.uniform(0.70, 0.86); u0 = rnd.random() * 6; vs = [p + n * (0.012 + 0.34 * r)]; fs = []
        for hg, sc in ((0.012 + 0.30 * r, 0.50), (0.008 + 0.15 * r, 0.92), (-0.004, 1.06), (-0.010 - 0.10 * r, 1.42)):
            for q in range(k):
                t = math.tau * q / k; w_ = sc * r * (1 + 0.10 * math.sin(3 * t + u0) * (sc > 0.6)); d = V((math.cos(t) * w_, math.sin(t) * w_ * e, 0)); vs.append(p + M @ (_rotm((0, 0, math.degrees(ph))) @ d + V((0, 0, hg))))
        for q in range(k):
            q2 = (q + 1) % k; fs += [[0, 1 + q, 1 + q2]] + [[1 + k * a + q, 1 + k * (a + 1) + q, 1 + k * (a + 1) + q2, 1 + k * a + q2] for a in range(3)]
        CE = mix(CAPD, CAP, 0.35); m.pieces.append(dict(v=vs, f=fs, col=WART, bone='cap', mat='mushroom_cap', fuse=None, thr=180, tint=0.0, wf=capw, vc=[light(WART, 0.4)] + [WART] * k + [mix(WART, C('#b89a88'), 0.6)] * k + [dark(CAPD, 0.45)] * k + [CE] * k))
    # the hat band is till roll and still says what the desk was for
    BR_ = {}
    def bandr(a, c):                                                           # how far out the hat is at this height on this side, brim and all
        k = (round(a, 3), round(c.z, 3))
        if k not in BR_:
            BR_[k] = max((V((q.x, q.y, 0)) - V((c.x, c.y, 0))).length for q in (capl(a, i / 60) for i in range(8, 47)) if abs(q.z - c.z) < 0.045)
        return BR_[k]
    def bandp(u, v, o=0.0):
        a = u * math.tau; t = 0.100 + 0.115 * v; c = spine(t); r = bandr(a, c) + 0.022 + o; return CC + CR @ (c + V((r * math.sin(a), -r * math.cos(a), 0)))
    oneside(m.sheet(bandp, 36, 1, 0.022, PAPER, mat='paper', bone='cap', closed=True), lambda c, n: n.dot(c - CC - CR @ spine(0.12)) > 0)
    for ln in (0.0, 1.0):
        m.rope([bandp(i / 19, ln, 0.012) for i in range(20)], 0.014, TAPE, w='cap', mat='paper', n=4, sub=1)
    for g in (0, 1, 2):
        for i, ch in enumerate('RETURNS'):
            u = g / 3 + (i - 3) * 0.040; p = bandp(u, 0.5, 0.030); p = p + (p - bandp(u, 0.5, 0.0)).normalized() * max(0, max((bandp(u, w_, 0.030) - bandp(u, 0.5, 0.0)).dot((p - bandp(u, 0.5, 0.0)).normalized()) for w_ in (0.1, 0.9)) - 0.020); dx = (bandp(u + 0.01, 0.5) - bandp(u - 0.01, 0.5)).normalized(); up = (bandp(u, 1) - bandp(u, 0)).normalized()
            m.text(ch, p, Matrix((dx, up, dx.cross(up))).transposed(), 0.125, INK, 'cap', mat='paper', font_w=2.6)
    p, n = onc(-58, 0.52); M = basis(n, CR @ V((0, 0, 1)))                    # a pencil through the band
    m.cyl(p + n * 0.05 - M @ V((0.10, 0, 0)), p + n * 0.09 + M @ V((0.42, 0, 0)), 0.028, VESTL, 'cap', n=6, mat='paper'); m.cone(p + n * 0.05 - M @ V((0.10, 0, 0)), p + n * 0.043 - M @ V((0.19, 0, 0)), 0.028, 0.0, WOODL, 'cap', n=6, mat='paper'); m.ball(p + n * 0.09 + M @ V((0.43, 0, 0)), 0.036, FLP, 'cap', mat='paper', sub=1)
    TP = m.bones['ptag'][0]                                                   # what is left of a price tag swings from the point
    m.rope([TP + V((0, 0, 0.02)), TP + V((0.0, 0.02, -0.15))], 0.012, TIE, w='ptag', mat='paper', n=4, sub=1)
    TM = basis(V((0.62, 0.45, 0.25)), V((-0.6, 0.8, 0))); tc = TP + V((0.0, 0.02, -0.29)); m.slab(tc, (0.32, 0.26, 0.02), PAPER, 'ptag', rot=TM, bevel=0.01, sub=0.12, wear=VESTL, mat='paper')
    m.text('0.00', tc + TM @ V((0, 0, 0.014)), TM, 0.12, TAPE, 'ptag', mat='paper', font_w=2.4); m.text('0.00', tc - TM @ V((0, 0, 0.014)), TM @ _rotm((0, 180, 0)), 0.12, TAPE, 'ptag', mat='paper', font_w=2.4)
    for i, (az, L) in enumerate(DRIP):                                        # what drips from the rim is alive
        a = rad(az); p = cp(a, 0.985); q = p + V((0, 0, -L)); m.skin(m.rope([p + V((0, 0, 0.015)), p.lerp(q, 0.45) + V((0.01, 0, 0)), q], [0.034, 0.012, 0.016], FLK, bone='cap', mat='flare', n=6, sub=1), lambda x, p=p: capw(p)); flare(m.pieces[-1], lambda x, z0=p.z, L=L: mix((0.07, 0.13, 0.02), GL1, smooth(0.25, 1.0, (z0 - x.z) / L)))
        m.skin(flare(m.lathe([(0, -0.052), (0.022, -0.045), (0.038, -0.022), (0.038, 0.002), (0.024, 0.035), (0.011, 0.075)], FLK, 'cap', base=q, n=8, thr=180, mat='flare'), lambda x, q=q: mix(GL0, (0.22, 0.50, 0.03), smooth(-0.03, 0.05, x.z - q.z))), lambda x, p=p: capw(p))
    for az, v, r in ((36, .47, .030), (4, .39, .024), (60, .35, .028), (-20, .16, .02), (100, .48, .03), (-62, .44, .026), (150, .46, .03), (30, .27, .022), (44, .90, .026), (92, .83, .034), (132, .92, .028), (172, .84, .03), (-108, .82, .03), (-148, .93, .026), (-50, .78, .024), (118, .68, .026), (10, .92, .02), (62, .76, .022)):
        p, n = onc(az, v); m.skin(flare(m.lathe([(r * 1.15, -0.012), (r * 0.8, 0.012), (0, 0.022)], FLK, 'cap', base=p + n * 0.022, axis=n, n=6, thr=180, mat='flare'), lambda x, o=p + n * 0.03, r=r: mix((0.50, 0.80, 0.12), (0.07, 0.12, 0.10), smooth(0.2 * r, 1.0 * r, (x - o).length))), lambda x, p=p: capw(p))      # lit freckles
    for az, v, h, s in ((158, 0.80, 0.24, 0.085), (166, 0.90, 0.16, 0.06), (118, 0.92, 0.15, 0.055), (-150, 0.70, 0.2, 0.07)):
        p, n = onc(az, v); shroomlet(m, p, (n + V((0, 0, 1))).normalized(), h, s, GILL, WART, 'cap')

    # ---- the clerk: head
    def flesh(p):
        fr = smooth(0.05, -0.30, p.y); c = mix(FLD, C('#ffe0bc'), smooth(1.22, 1.62, p.z)); c = mix(c, C('#f59a92'), 0.42 * smooth(0.0, 0.5, nz(p, 2.6, 4))); c = mix(c, C('#c4dc92'), 0.46 * smooth(0.05, 0.40, nz(p, 3.4, 11)))      # feverish in one place, green in the next
        return mix(c, C('#cdf25a'), 0.55 * smooth(1.84, 2.08, p.z) * (0.35 + 0.65 * fr))       # his own gills light his brow
    def puffc(o, r):                                                          # what is growing out of him: pink where it leaves the skin, pale and spotted at the top
        return lambda p: (lambda k: mix(mix(mix(C('#c0485c'), C('#f3a07e'), smooth(-0.6, 0.1, k)), C('#fff0c4'), smooth(0.1, 0.9, k)), C('#9cc24a'), 0.6 * smooth(0.20, 0.42, nz(p, 16, 2)) * smooth(0.0, 0.5, k)))((p - o).z / r)
    hd = [m.ell(HC, H.r, FL, 'head', mat='skin', rot=H.rot, sub=3), m.cap((0, 0.02, 1.36), (0, -0.09, 1.62), 0.25, 0.27, FL, 'head', mat='skin'), m.ell(H.at(0, -46, -0.02)[0], (0.24, 0.17, 0.15), FL, 'jaw', mat='skin')]
    for sx in (1, -1):
        hd += [m.ell(H.at(sx * 50, -22, -0.03)[0], (0.16, 0.15, 0.17), FL, 'head', mat='skin'), m.ell(H.at(sx * 66, -44, 0.0)[0], (0.13, 0.13, 0.15), FL, 'jaw', mat='skin'), m.ell(H.at(sx * 27, -1, 0.0)[0], (0.11, 0.07, 0.06), FL, 'head', mat='skin')]     # cheeks, jowls, bags
        e0, en = H.at(sx * 92, 2, 0.03); hd.append(m.ell(e0, (0.050, 0.095, 0.130), FL, 'head', mat='skin', rot=(-14, 0, sx * 14)))
        m.shade(m.rope([e0 + V((sx * x, y, z)) for x, y, z in ((0.030, -0.055, -0.070), (0.050, -0.070, 0.050), (0.058, -0.005, 0.128), (0.066, 0.080, 0.090), (0.060, 0.092, -0.010), (0.044, 0.045, -0.105), (0.030, -0.030, -0.130))], [0.012, 0.022, 0.026, 0.026, 0.022, 0.028, 0.020], FLP, w='head', mat='skin', n=5, sub=3), lambda p, e0=e0: mix(mix(FLP, FL, 0.45), FL, smooth(-0.05, 0.12, p.z - e0.z)))      # the rim of the ear
        m.rope([e0 + V((sx * 0.050, 0.055, 0.050)), e0 + V((sx * 0.060, 0.010, 0.020)), e0 + V((sx * 0.052, 0.020, -0.050))], [0.010, 0.018, 0.012], mix(FLP, FL, 0.5), w='head', mat='skin', n=5, sub=3)      # and the fold inside it
    m.shade(hd, flesh)
    for x_, y_, z_, r_ in ((0.315, -0.09, 1.545, 0.118), (0.36, 0.05, 1.50, 0.092), (-0.315, -0.08, 1.54, 0.115), (-0.35, 0.05, 1.49, 0.085), (0.215, -0.25, 1.475, 0.075)):      # the neck has come up like dough
        m.shade(m.ell((x_, y_, z_), (r_, r_, r_ * 0.92), FLP, 'chest', fuse='a', mat='skin'), puffc(V((x_, y_, z_)), r_))
    nose = [m.cap(H.at(0, 22, 0.0)[0], H.at(0, 2, 0.13)[0], 0.055, 0.105, FLP, 'head', mat='skin'), m.ell(H.at(0, -4, 0.17)[0], (0.135, 0.12, 0.115), FLP, 'head', mat='skin')]
    for sx in (1, -1):
        nose.append(m.ell(H.at(sx * 15, -7, 0.08)[0], (0.07, 0.07, 0.06), FLP, 'head', mat='skin'))
    NC = H.at(0, -4, 0.17)[0]; m.shade(nose, lambda p: mix(mix(FLP, C('#b84a68'), 0.75 * smooth(0.30, 0.02, (p - H.at(0, -4, 0.24)[0]).length)), BOUNCE, 0.12 * smooth(0.03, 0.12, p.z - NC.z)))
    MC = [(H.at(40 * s, -30 + 7 * s * s)[0], 0.10 * (1 - 0.5 * abs(s))) for s in (-0.9, -0.55, -0.2, 0.2, 0.55, 0.9)]
    CRE = [[H.at(sx * a, e)[0] for a, e in ((17, 0), (33, -12), (45, -30), (44, -48))] for sx in (1, -1)] + [[H.at(sx * a, e)[0] for a, e in ((50, 6), (68, 0), (78, -14))] for sx in (1, -1)]      # from the nose round the cheek; crow's feet running back to the ear
    def crease(p):
        return min((p - (a + (b - a) * max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared)))).length for ln in CRE for a, b in zip(ln, ln[1:]))
    def carve(p, n):
        d = 0.006 * nz(p, 9, 3) - 0.028 * (1 - smooth(0.006, 0.045, crease(p)))
        for sx in (1, -1):                                                    # the hollow of the ear
            q = p - H.at(sx * 92, 2, 0.06)[0]; d -= 0.030 * (1 - smooth(0.02, 0.065, math.hypot(q.y, q.z * 0.7))) * smooth(0.0, 0.03, abs(p.x) - 0.33)
        for sx in (1, -1):
            d -= 0.045 * (1 - smooth(0.05, 0.15, (p - H.at(sx * 27, 12)[0]).length))
        for c, r in MC:
            d -= 0.075 * (1 - smooth(r * 0.5, r * 1.1, (p - c).length))
        for sx in (1, -1):                                                    # forehead and eye wrinkles
            q = p - H.at(sx * 27, -7)[0]; d -= 0.014 * (1 - smooth(0.004, 0.02, abs(q.z + 0.25 * q.x * sx))) * (1 - smooth(0.08, 0.13, q.length))
        return d
    m.disp('a', carve); m.voxel = {'a': 0.018}; m.share['a'] = 2330
    for c, r in MC:
        m.paint(c, r * 1.15, (DARK, 'a'), 1.0, hard=0.7)
    for sx in (1, -1):
        m.paint(H.at(sx * 27, 8)[0], (0.15, 0.15, 0.14), (C('#a8604e'), 'a'), 0.62, hard=0.45); m.paint(H.at(sx * 52, -14, 0.05)[0], 0.15, (C('#ff8478'), 'a'), 0.62, hard=0.1)
        m.paint(H.at(sx * 92, 2, 0.055)[0] + V((0, 0.0, 0.0)), (0.05, 0.052, 0.075), (FLD, 'a'), 0.85, hard=0.3)
        for a_, e_, r_ in ((66, 20, 0.030), (74, 8, 0.020), (58, 28, 0.018), (70, -28, 0.026), (112, 14, 0.028), (120, -8, 0.022)):
            m.paint(H.at(sx * a_ + 5, e_)[0], r_ + 0.012, (C('#9a5a3a'), 'a'), 0.75, hard=0.5)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        big = 1.22 if sx < 0 else 1.0; p, n = H.at(sx * 27, 13, -0.018); look = (n + V((0, -0.4, 0.18))).normalized()
        flare(m.ball(p, 0.092 * big, FLK, 'eye' + nm, mat='flare', sub=2), lambda q, o=p + look * 0.092 * big, b=big: mix((0.78, 0.84, 0.36), (0.20, 0.34, 0.05), smooth(0.03 * b, 0.115 * b, (q - o).length))); m.ball(p + look * 0.066 * big, 0.047 * big, C('#0c0610'), 'eye' + nm, mat='skin', sub=2); m.ball(p + look * 0.108 * big + V((sx * 0.012, 0, 0.018)), 0.013 * big, (1, 1, 1), 'eye' + nm, mat='skin', sub=1)
        m.lathe([(0.112 * big, -0.012), (0.11 * big, 0.03), (0.082 * big, 0.075), (0.045 * big, 0.10), (0, 0.108)], FLP, 'lid' + nm, base=p + n * 0.006 + V((0, 0, 0.005 if sx < 0 else -0.012)), axis=(n * (-0.22 if sx > 0 else -0.45) + V((sx * 0.30, 0, 1))), n=12, thr=180, mat='skin')
        m.rope([H.at(sx * 7, 35 if sx < 0 else 28, 0.03)[0], H.at(sx * 24, 40 if sx < 0 else 30, 0.05)[0], H.at(sx * 46, 27 if sx < 0 else 15, 0.05)[0], H.at(sx * 58, 6, 0.09)[0]], [0.022, 0.042, 0.034, 0.006], GILL, w='head', mat='mushroom_cap', n=5, sub=2)
    q, nn = H.at(-27, 12, 0.085); GM = basis((nn + V((0, 0, 0.12))).normalized(), V((1, 0, 0)))      # a jeweller's glass, for finding fault
    m.torus(q, 0.135, 0.018, BRASS, 'head', rot=GM, mat='gold', n=16, m=5)
    m.rope([q + GM @ V((-0.135, 0, 0)), H.at(-62, 0, 0.13)[0], H.at(-70, -46, 0.17)[0], V((-0.24, -0.33, 1.32))], 0.010, BRASS, w=chain([(H.at(-62, 0)[0], 'head'), (V((-0.24, -0.33, 1.32)), 'chest')]), mat='gold', n=4, sub=3)
    m.rope([H.at(43 * s, -36 + 12 * s * s, 0.03)[0] for s in (-1, -0.5, 0, 0.5, 1)], [0.012, 0.04, 0.05, 0.04, 0.012], FLP, w='jaw', mat='skin', n=6, sub=1)
    for i, (s, h) in enumerate(((-0.62, 0.085), (-0.30, 0.06), (0.06, 0.075), (0.42, 0.10), (0.70, 0.05))):
        b = H.at(43 * s, -34 + 12 * s * s, 0.0)[0]; m.box(b + V((0, -0.01, h * 0.4)), (0.062, 0.04, h), TOOTH_, 'jaw', rot=(10, (-8, 6, -4, 10, 0)[i], 43 * s), bevel=0.012, mat='skin')
    for sx in (1, -1):                                                        # a moustache of gill threads
        for k in range(7):
            f = k / 6; b = H.at(sx * (4 + 20 * f), -17 + 2 * f, 0.10 - 0.03 * f)[0]; e = b + V((sx * (0.05 + 0.26 * f), -0.05 + 0.05 * f, -0.25 + 0.03 * f + 0.02 * (k % 2)))
            m.rope([b, b.lerp(e, 0.45) + V((sx * 0.035, -0.055, 0.05)), e], [0.036, 0.042, 0.007], mix(GILL, WART, 0.35 + 0.35 * (k % 2)), w='tash', mat='skin', n=5, sub=2); m.shade(m.pieces[-1], lambda p, b=b, k=k: mix(C('#8a5c34'), (C('#fff1cc'), C('#f0d8a0'))[k % 2], smooth(0.015, 0.105, (p - b).length)))
        for k in range(6):                                                    # sideburns, all the way down into it
            f = k / 5; b = H.at(sx * (80 - 34 * f), 6 - 30 * f, 0.02)[0]; e = b + V((sx * (0.075 - 0.02 * f), -0.05 - 0.02 * f, -0.13 - 0.05 * f)); m.rope([b, b.lerp(e, 0.5) + V((sx * 0.030, -0.02, 0.02)), e], [0.030, 0.034, 0.005], mix(GILL, WART, 0.45 + 0.3 * (k % 2)), w=lambda p, f=f: {'head': 1 - 0.6 * f, 'tash': 0.6 * f}, mat='skin', n=5, sub=1); m.shade(m.pieces[-1], lambda p, b=b, k=k: mix(C('#8a5c34'), (C('#fff1cc'), C('#f0d8a0'))[k % 2], smooth(0.01, 0.08, (p - b).length)))

    # ---- the uniform and what has come out of it
    PX = [(1.56, .24), (1.46, .40), (1.32, .46), (1.15, .53), (.95, .62), (.78, .61), (.62, .52), (.50, .40)]; PY = [(1.56, .22), (1.46, .31), (1.32, .37), (1.15, .46), (.95, .59), (.78, .57), (.62, .46), (.50, .34)]
    bc = lambda z: V((0, 0.02 - 0.07 * smooth(1.35, 0.9, z), z))
    wbody = lambda p: ({'chest': smooth(1.05, 1.28, p.z), 'body': 1 - smooth(1.05, 1.28, p.z)} if p.z > 1.28 or p.y > -0.1 else (lambda k, c: {'belly': k * (1 - c), 'chest': c, 'body': (1 - k) * (1 - c)})(smooth(-0.1, -0.4, p.y) * 0.9, smooth(1.05, 1.28, p.z)))
    body = [m.ell(bc(0.90) + V((0, -0.02, 0)), (0.60, 0.575, 0.38), FL, 'body', fuse='b', mat='skin', sub=3), m.cap((0, 0.0, 1.0), (0, 0.02, 1.36), 0.44, 0.30, FL, 'chest', fuse='b', mat='skin'), m.ell(bc(1.36), (0.44, 0.32, 0.20), FL, 'chest', fuse='b', mat='skin')]
    m.shade(body, lambda p: mix(mix(mix(FLP, FL, smooth(0.45, 0.95, p.z)), FLD, 0.5 * smooth(0.02, 0.0, abs(math.sin(p.z * 26)) * 0.05) + 0.25 * smooth(0.1, 0.6, nz(p, 5, 9))), dark(TROU, 0.8), smooth(0.66, 0.60, p.z))); m.skin(body, wbody)
    EYZ = (1.11, 0.995, 0.88, 0.765); LACE = [((s_, a_), (-s_, a_ + 1)) for a_ in range(3) for s_ in (1, -1)]      # a cord through eyelets on both edges of the waistcoat: side, row
    def corded(p):                                                             # how near the skin is to the cord
        a = math.degrees(math.atan2(p.x, -p.y)); k = 9.0
        for (s0, i0), (s1, i1) in LACE:
            t_ = max(0.0, min(1.0, (EYZ[i0] - p.z) / (EYZ[i0] - EYZ[i1]))); k = min(k, abs(a - s0 * 24 * (1 - 2 * t_)) / 57 * 0.55) if abs(a) < 40 else k
        return k
    m.disp('b', lambda p, n: (0.016 - 0.034 * smooth(0.055, 0.0, corded(p))) * smooth(0.72, 0.80, p.z) * smooth(1.16, 1.06, p.z) * smooth(38, 26, abs(math.degrees(math.atan2(p.x, -p.y)))) + 0.012 * math.sin(p.z * 52 + 2 * nz(p, 3)) * smooth(0.6, 0.8, p.z) * smooth(1.2, 1.05, p.z)); m.share['b'] = 770; m.voxel['b'] = 0.03
    GAP = [(1.50, 44), (1.34, 25), (1.20, 4.5), (1.05, 15), (.90, 21), (.76, 14), (.665, 4.5), (.58, 17), (.50, 30)]
    def cloth(z0, z1, off, gap, frill=0.0):
        def fn(u, v):
            z = z0 + (z1 - z0) * v; g = gap(z) if gap else 0; a = rad(g + (360 - 2 * g) * u); d = min(u, 1 - u)
            zz = z - frill * (0.09 * smooth(0.10, 0.0, d) * smooth(0.7, 1, v) + 0.03 * abs(math.sin(u * 43)) * smooth(0.8, 1, v)); f = 0.010 * math.sin(a * 17 + 3 * z) * smooth(0.75, 0.55, z)
            f -= pull(math.degrees(a), z) if off > 0.03 else 0.0
            return bc(z) + V(((lerps(PX, z) + off + f) * math.sin(a), -(lerps(PY, z) + off + f) * math.cos(a), zz - z))
        return fn
    BUC = 0.88                                                                 # the height of the strap across the back, and the buckle that is holding on
    def pull(az, z):                                                           # how far the strap draws the cloth in
        return 0.034 * smooth(95, 135, abs((az + 180) % 360 - 180)) * (1 - smooth(0.02, 0.17, abs(z - BUC)))
    ROT = ((58, 0.70, 28, 0.18), (-116, 1.36, 26, 0.16), (147, 0.73, 27, 0.17), (-128, 0.66, 20, 0.10))                   # the damp has got in at the hem and one shoulder: azimuth, height, half width, half height
    def vestc(u, v):
        p = CLO(u, v); z = 1.47 - 0.87 * v; d = min(u, 1 - u); s = 0.5 + 0.5 * math.sin(u * math.tau * 21); az = math.degrees(math.atan2(p.x, -p.y)); c = mix(VEST, VESTD, 0.42 * smooth(0.72, 1.0, s) + 0.25 * smooth(0.1, 0.5, nz(p, 3, 2))); c = mix(c, C('#6e3a0c'), 0.80 * smooth(0.92, 0.60, z) + 0.45 * smooth(38, 8, abs(abs((az + 180) % 360 - 180) - 92)) * smooth(1.02, 1.30, z))      # the lower third and under the arms
        ba = (az % 360) - 180; bz = z - BUC; bd = math.hypot(ba / 57 * 0.6, bz)
        if abs(ba) < 85:                                                      # creases that run to the buckle, and the seam down the middle
            cr = math.sin(math.atan2(bz, abs(ba) / 57 * 0.6 + 1e-6) * 11); c = mix(c, C('#7a420a') if cr < 0 else VESTL, (0.75 if cr < 0 else 0.45) * abs(cr) * smooth(0.55, 0.10, bd) * smooth(0.03, 0.10, abs(bz)))
            c = mix(c, C('#5a2e08'), 0.55 * smooth(9, 2, abs(ba)))
        c = mix(c, VESTL, 0.45 * smooth(0.95, 1.30, z) * (1 - s)); r = min(math.hypot(((az - a + 180) % 360 - 180) / w, (z - zc) / h) for a, zc, w, h in ROT) + 0.30 * nz(p, 7, 5)
        c = mix(c, C('#4e2a10'), 0.85 * smooth(1.42, 1.18, r)); c = mix(c, C('#d9dcb4'), 0.90 * smooth(1.16, 1.02, r)); c = mix(c, C('#6f8c3a'), 0.95 * smooth(0.98, 0.84, r)); c = mix(c, C('#33451c'), 0.6 * smooth(0.62, 0.30, r)); c = VESTL if d < 0.012 or v > 0.95 else c
        return mix(c, BOUNCE, 0.55 * smooth(0.90, 0.45, (p - LC).length))    # his own lantern on his own belly
    CLO = cloth(1.47, 0.60, 0.045, lambda z: lerps(GAP, z), 1.0); hol = {(8, 15), (9, 15), (9, 14), (33, 15), (34, 15), (34, 14), (46, 15)}; seen = lambda c, n: n.x * c.x + n.y * (c.y + 0.02) > 0
    m.skin(oneside(m.sheet(CLO, 50, 16, 0.03, vestc, mat='cloth', bone='body', hole=lambda i, j: (i, j) in hol), seen), wbody)
    m.skin(oneside(m.sheet(cloth(1.56, 1.16, 0.022, lambda z: lerps([(1.56, 16), (1.40, 10), (1.28, 5), (1.16, 12)], z)), 25, 4, 0.02, lambda u, v: mix(SHIRT, SHIRTD, 0.5 * v), mat='cloth', bone='chest'), seen), wbody)
    m.skin(oneside(m.sheet(cloth(0.68, 0.50, 0.016, None), 28, 2, 0.03, lambda u, v: TROU, mat='cloth', bone='body', closed=True), seen), wbody)
    vp = lambda a, z, o: bc(z) + V(((lerps(PX, z) + 0.045 + o - pull(a, z)) * math.sin(rad(a)), -(lerps(PY, z) + 0.045 + o - pull(a, z)) * math.cos(rad(a)), 0))
    vn = lambda a, z: (lambda x, u: x.cross(u).normalized())((vp(a + 2, z, 0) - vp(a - 2, z, 0)), (vp(a, z + 0.02, 0) - vp(a, z - 0.02, 0)))
    def on(a, z, turn=0.0):                                                    # a flat thing on his back: X along it, Y up, Z out
        n = vn(a, z); x = (vp(a + 2, z, 0) - vp(a - 2, z, 0)).normalized(); return Matrix((x, n.cross(x), n)).transposed() @ _rotm((0, 0, turn))
    # the back: a strap and a brass buckle, a seam, whose desk it was, a sticker he put on himself, and what is growing out of the hole
    m.skin(oneside(m.sheet(lambda u, v: vp(104 + 152 * u, BUC + (v - 0.5) * 0.085, 0.020), 18, 1, 0.016, lambda u, v: mix(C('#8a4a10'), C('#5a2c0a'), smooth(0.35, 0.5, abs(u - 0.5))), mat='cloth', bone='body'), seen), wbody)
    BM_ = on(180, BUC); m.torus(vp(180, BUC, 0.040), 0.088, 0.016, BRASS, 'body', rot=BM_ @ _rotm((0, 0, 45)), mat='gold', n=4, m=5); m.box(vp(180, BUC, 0.046), (0.030, 0.12, 0.016), BRASS, 'body', rot=BM_ @ _rotm((0, 0, 90)), mat='gold')
    for z0_, z1_ in ((1.44, BUC + 0.06), (BUC - 0.06, 0.62)):
        m.skin(m.rope([vp(180, z0_ + (z1_ - z0_) * i / 4, 0.014) for i in range(5)], 0.008, C('#5a2e08'), w='body', mat='cloth', n=4, sub=1), wbody)
    for word, z_, h_, st_ in (('RETURNS', 1.185, 0.125, 10.0), ('DESK', 1.035, 0.125, 9.4)):
        for i, ch in enumerate(word):
            a_ = 180 + (i - (len(word) - 1) / 2) * st_; m.skin(m.text(ch, vp(a_, z_, 0.028), on(a_, z_), h_, C('#5a1a3c'), 'chest', mat='paper', font_w=3.0), wbody)
    SM_ = on(-146, 0.735, -9); sp_ = vp(-146, 0.735, 0.034); m.slab(sp_, (0.33, 0.135, 0.012), TAPE, 'body', rot=SM_, bevel=0, sub=0, mat='paper'); m.slab(sp_ + SM_ @ V((0, 0, 0.003)), (0.305, 0.110, 0.012), PAPER, 'body', rot=SM_, bevel=0, sub=0, mat='paper'); m.text('REFUSED', sp_ + SM_ @ V((0, 0, 0.0105)), SM_, 0.062, TAPE, 'body', mat='paper', font_w=2.8)
    HA, HZ, HN = 147, 0.730, 13; ho = lambda t, r_, o: vp(HA + r_ * 1.05 * math.cos(t) / 0.0105 * 1.0, HZ + r_ * math.sin(t), o); hr = [0.098 + 0.032 * abs(math.sin(q * 2.3 + 0.4)) for q in range(HN)]
    m.pieces.append(dict(v=[vp(HA, HZ, 0.018)] + [ho(math.tau * q / HN, hr[q], 0.022) for q in range(HN)], f=[[0, 1 + (q + 1) % HN, 1 + q] if vp(HA + 5, HZ, 0).x > vp(HA - 5, HZ, 0).x else [0, 1 + q, 1 + (q + 1) % HN] for q in range(HN)], col=DARK, bone='body', mat='cloth', fuse=None, thr=180, tint=0.0, vc=[C('#120a06')] + [C('#2c180a')] * HN))
    for q in range(HN):                                                        # torn cloth turned out round it
        t = math.tau * q / HN; m.pieces.append(dict(v=[ho(t - 0.26, hr[q] * 0.97, 0.020), ho(t + 0.26, hr[q] * 0.97, 0.020), ho(t + 0.1, hr[q] + 0.050 + 0.02 * (q % 3), 0.055)], f=[[0, 1, 2], [2, 1, 0]], col=VEST, bone='body', mat='cloth', fuse=None, thr=30, tint=0.0, vc=[C('#5a3410')] * 2 + [C('#e8dcb0')]))
    for q in range(5):                                                         # threads
        t = q * 1.25 + 0.3; m.rope([ho(t, 0.10, 0.030), vp(HA, HZ + 0.02 * (q - 2), 0.040), ho(t + 2.5, 0.10, 0.030)], [0.005, 0.009, 0.005], C('#efe6cc'), w='body', mat='cloth', n=3, sub=2)
    for da, dz_, h_, s_ in ((-6, -0.045, 0.13, 0.060), (5, -0.06, 0.09, 0.042), (-11, 0.0, 0.08, 0.036)):
        shroomlet(m, vp(HA + da, HZ + dz_, 0.0), (vn(HA + da, HZ) + V((0, 0, 0.55))).normalized(), h_, s_, CAPL, WART, 'body')
    for z in (1.20, 0.665):                                                    # two buttons doing the work of six
        m.lathe([(0, 0.03), (0.035, 0.03), (0.05, 0.012), (0.05, -0.01), (0, -0.01)], BRASS, 'belly' if z < 1 else 'chest', base=vp(0, z, 0.02), axis=(0, -1, 0.1), n=10, thr=50, mat='gold')
    eye_ = lambda s_, i: (s_ * (lerps(GAP, EYZ[i]) + 5.0), EYZ[i])
    for s_ in (1, -1):
        for i in range(4):
            a_, z_ = eye_(s_, i); m.skin(m.lathe([(0.012, 0.004), (0.020, 0.013), (0.034, 0.010), (0.038, -0.006)], BRASS, 'body', base=vp(a_, z_, 0.018), axis=vn(a_, z_), n=7, thr=180, mat='gold'), wbody)
    for j, ((s0, i0), (s1, i1)) in enumerate(LACE):
        (a0, z0), (a1, z1) = eye_(s0, i0), eye_(s1, i1); up_ = 0.012 * (1 if s0 > 0 else 0)
        m.skin(m.rope([vp(a0, z0, 0.016)] + [vp(a0 + (a1 - a0) * f, z0 + (z1 - z0) * f - 0.030 * math.sin(math.pi * f), -0.018 + up_ + 0.05 * abs(f - 0.5)) for f in (0.2, 0.5, 0.8)] + [vp(a1, z1, 0.016)], 0.0155, mix(TAPE, dark(TAPE, 0.3), 0.5 * (j % 2)), w='belly', mat='cloth', n=5, sub=2), wbody)
    a_, z_ = eye_(1, 3); LE = [vp(a_, z_, 0.030), vp(a_ + 4, z_ - 0.03, 0.050), vp(a_ + 7, z_ - 0.11, 0.040), vp(a_ + 5, z_ - 0.19, 0.045), vp(a_ + 8, z_ - 0.25, 0.060)]      # one end he never tied
    m.skin(m.rope(LE, [0.016, 0.0155, 0.0145, 0.014, 0.021], TAPE, w='belly', mat='cloth', n=5, sub=2), wbody); m.skin(m.ball(LE[0], 0.027, TAPE, 'belly', mat='cloth', sub=1), wbody)
    for i, (x, z) in enumerate(((0.0, 1.47), )):                               # collar and bow tie
        for sx in (1, -1):
            m.fin([(0.03 * sx, -0.31, 1.47), (0.24 * sx, -0.23, 1.55), (0.27 * sx, -0.25, 1.42), (0.13 * sx, -0.37, 1.36)], 0.022, SHIRT, 'chest', mat='cloth')
            m.skin(m.sheet(lambda u, v, sx=sx: V((sx * (0.02 + 0.19 * u), -0.385 + 0.05 * u - 0.025 * math.sin(v * math.pi), 1.43 + (v - 0.5) * (0.05 + 0.17 * u) + 0.012 * math.sin(u * 9))), 3, 4, 0.03, lambda u, v: mix(TIE, dark(TIE, 0.5), 0.6 * (1 - u)), mat='cloth', bone='chest'), lambda p: {'chest': 1.0})
        m.ball((0, -0.40, 1.43), (0.04, 0.035, 0.045), TIE, 'chest', mat='cloth', sub=1)
    p = vp(39, 1.24, 0.035); n = V((math.sin(rad(36)), -math.cos(rad(36)), 0.28)).normalized(); M = basis(n, V((1, 0.7, -0.10)))      # the badge
    m.slab(p, (0.30, 0.18, 0.02), PAPER, 'chest', rot=M, bevel=0.01, sub=0, mat='paper'); m.slab(p + M @ V((0, 0.055, 0.008)), (0.302, 0.07, 0.02), TAPE, 'chest', rot=M, bevel=0, sub=0, mat='paper')
    m.text('HAPPY TO HELP', p + M @ V((0, 0.055, 0.021)), M, 0.026, PAPER, 'chest', mat='paper', font_w=2); m.text('FENN', p + M @ V((0, -0.028, 0.014)), M, 0.088, INK, 'chest', mat='paper', font_w=2.6)
    p = vp(-41, 1.26, 0.02)                                                    # a pocket of unread slips
    M = basis(V((-0.6, -0.75, 0.25)), V((0.75, -0.6, 0.05)))
    for k, (x, r, c) in enumerate(((-0.05, 8, PAPER), (0.02, -6, C('#f2c8d0')), (0.06, 14, PAPER))):
        m.slab(p + M @ V((x, 0.06, 0.012 * k)), (0.10, 0.20, 0.010), c, 'chest', rot=M @ _rotm((0, 0, r)), bevel=0, sub=0, mat='paper')
    m.slab(p + M @ V((0, -0.05, 0.03)), (0.21, 0.13, 0.03), VESTD, 'chest', rot=M, bevel=0.012, sub=0, mat='cloth')
    for az, z, h, s in ((-132, 1.45, 0.15, 0.070), (-116, 1.44, 0.10, 0.050), (126, 1.44, 0.13, 0.062)):
        q = vp(az, z, -0.02); d = dirz(az); shroomlet(m, q, (d + V((0, 0, 0.9 if z > 1.3 else 0.35))).normalized(), h, s, CAPL, WART, 'chest' if z > 1.15 else 'body')
    # arms
    for sx, nm in ((1, 'L'), (-1, 'R')):
        W = chain([(SH[sx], 'arm' + nm), (EL[sx], 'fore' + nm), (WR[sx], 'hand' + nm), (WR[sx] + V((0, -0.4, 0)), 'hand' + nm)]); cut = EL[sx].lerp(WR[sx], 0.42)
        sl = [m.tube([SH[sx] + V((-sx * 0.14, 0.0, 0.0)), SH[sx] + V((sx * 0.10, 0, 0.02)), SH[sx].lerp(EL[sx], 0.6) + V((0, 0, -0.02)), EL[sx] + V((0, 0.02, -0.03)), cut], [0.16, 0.20, 0.165, 0.19, 0.125], SHIRT, bones=['arm' + nm] * 2 + ['fore' + nm] * 2, fuse='s' + nm, mat='cloth', n=10)]
        m.shade(sl, lambda p, c=EL[sx]: mix(mix(C('#d8ccb8'), C('#7c6a62'), 0.80 * smooth(0.25, -0.9, math.sin((p.x * 1.0 + p.y * 1.3) * 44 + 2 * nz(p, 5))) + 0.35 * smooth(0.15, 0.0, (p - c).length)), C('#c2ea4a'), 0.50 * smooth(1.44, 1.60, p.z))); m.skin(sl, W)      # duller than his whiskers, and green on the shoulders, under the hat
        m.disp('s' + nm, lambda p, n, W=W: 0.020 * math.sin((p.x * 1.0 + p.y * 1.3) * 44 + 2 * nz(p, 5)) + 0.01 * nz(p, 11)); m.share['s' + nm] = 440; m.voxel['s' + nm] = 0.022
        ax = (WR[sx] - EL[sx]).normalized()
        m.skin(m.torus(cut, 0.125, 0.036, SHIRT, 'fore' + nm, rot=_align(ax), mat='cloth', n=12, m=6), W)
        g = SH[sx].lerp(EL[sx], 0.52); m.torus(g, 0.178, 0.024, TIE, 'arm' + nm, rot=_align(EL[sx] - SH[sx]), mat='cloth', n=12, m=5)          # sleeve garters
        f = [m.tube([cut - ax * 0.05, cut.lerp(WR[sx], 0.5) + V((0, 0, -0.015)), WR[sx]], [0.098, 0.095, 0.068], FL, 'fore' + nm, fuse='h' + nm, mat='skin'), m.ell(WR[sx] + HD[sx] * 0.045, (0.105, 0.105, 0.100), FL, 'hand' + nm, fuse='h' + nm, mat='skin')]
        gx = V((-0.24, -0.26, 0.93)).normalized() if sx < 0 else V((0.49, 0.87, 0.0)).normalized(); side = basis(gx, HD[sx])      # three fat fingers and a thumb round what they hold
        hc = HRr if sx < 0 else HL; r = 0.088 if sx < 0 else 0.066; way = 1 if sx < 0 else -1
        dig = [(-0.100 + 0.092 * j, (165, 95, 20, -55 - 8 * j), (0.050, 0.053, 0.050, 0.034)) for j in range(3)] + [(0.140 if sx < 0 else -0.170, (170, 225, 285, 325), (0.050, 0.050, 0.047, 0.032))]
        for j, (o_, an, ra_) in enumerate(dig):
            c = hc + gx * (o_ * way); ro = r + (0.022 if j == 3 else 0); m.shade(m.rope([c + side @ V((ro * math.cos(rad(t)), way * ro * math.sin(rad(t)), 0)) for t in an], list(ra_), FL, w='hand' + nm, mat='skin', n=6, sub=2), lambda p, c=c, hc=hc, sx=sx: mix(mix(mix(FL, FLP, 0.30), INK, 0.70 * smooth(0.02, 0.10, (p - hc).dot(HD[sx])) if sx < 0 else 0), BOUNCE, 0.55 * smooth(0.0, -0.09, p.z - hc.z) if sx > 0 else 0))
        m.skin(f, W); m.shade(f, lambda p, w=WR[sx], sx=sx: mix(mix(FL, FLP, 0.25 + 0.4 * smooth(0.0, 0.5, nz(p, 6))), BOUNCE, 0.45 * smooth(0.02, -0.08, p.z - w.z) * smooth(0.9, 1.15, p.x))); m.share['h' + nm] = 480; m.voxel['h' + nm] = 0.0135
        if sx > 0:                                                            # the lamp arm has swollen out of its sleeve
            for t_, dx_, dy_, dz_, r_ in ((0.05, -0.02, -0.135, 0.105, 0.098), (0.55, 0.02, -0.120, 0.095, 0.082), (0.30, 0.0, -0.170, -0.035, 0.070), (1.05, 0.045, -0.060, 0.095, 0.060)):
                o_ = EL[sx].lerp(cut, t_) + V((dx_, dy_, dz_)); d_ = (o_ - EL[sx].lerp(cut, t_)).normalized(); m.skin(m.shade(m.ell(o_, (r_, r_, r_), FLP, 'fore' + nm, fuse='h' + nm, mat='skin'), puffc(o_, r_)), W); m.paint(o_, r_ * 1.45, (C('#4a2838'), 's' + nm), 0.95, hard=0.75)
                B_ = basis(d_, ax)
                for q in range(5):                                            # what is left of the seam round it
                    a_ = math.tau * q / 5 + t_ * 9; at = lambda a, r, h, o_=o_, B_=B_: o_ + B_ @ V((math.cos(a) * r, math.sin(a) * r, h)); m.pieces.append(dict(v=[at(a_ - 0.5, r_ * 1.02, -0.45 * r_), at(a_ + 0.5, r_ * 1.02, -0.45 * r_), at(a_ + 0.15, r_ * 1.42, 0.25 * r_)], f=[[0, 1, 2], [2, 1, 0]], col=SHIRT, bone='fore' + nm, mat='cloth', fuse=None, thr=30, tint=0.0, wf=W, vc=[C('#8a7468')] * 2 + [C('#fff6e0')]))
            m.share['h' + nm] = 700
    # legs and good brown shoes
    for sx, nm in ((1, 'L'), (-1, 'R')):
        L = [m.cap((sx * 0.23, 0.03, 0.56), (sx * 0.28, 0.03, 0.265), 0.225, 0.160, TROU, 'leg' + nm, fuse='l' + nm, mat='cloth'), m.ell((sx * 0.265, -0.095, 0.34), (0.130, 0.09, 0.100), TROU, 'leg' + nm, fuse='l' + nm, mat='cloth')]
        fold = lambda p, sx=sx: math.sin(p.z * 54 + 5.5 * (p.x - sx * 0.265) * sx + 1.4 * nz(p, 5, 3)) * (0.35 + 0.65 * smooth(0.33, 0.22, p.z)) * (1 - 0.7 * smooth(0.13, 0.05, (p - V((sx * 0.265, -0.18, 0.36))).length))      # they are too long: the cloth stacks up over the shoe and breaks under the knee
        def trou(p, sx=sx, fold=fold):
            c = mix(mix(TROU, light(TROU, 0.52), 0.9 * smooth(0.0, 0.9, fold(p))), dark(TROU, 0.62), 0.9 * smooth(0.0, -0.8, fold(p))); c = mix(c, C('#8ba4b4'), 0.75 * smooth(0.13, 0.03, (p - V((sx * 0.265, -0.19, 0.36))).length))
            r = p.z - 0.20 - 0.10 * nz(p, 9, 4) - 0.05 * sx                      # the damp climbs out of his shoes
            c = mix(c, C('#c9cf9c'), 0.80 * smooth(0.045, 0.015, r)); return mix(c, C('#7f9c40'), 0.92 * smooth(0.015, -0.015, r) * (0.7 + 0.3 * smooth(-0.8, 0.8, fold(p))))
        m.shade(L, trou); m.disp('l' + nm, lambda p, n, fold=fold: 0.028 * fold(p)); m.share['l' + nm] = 330; m.voxel['l' + nm] = 0.02
        m.shade(m.torus((sx * 0.284, 0.022, 0.150), 0.160, 0.038, TROU, 'leg' + nm, rot=_rotm((0, 5 * sx, 0)), mat='cloth', n=13, m=4), lambda p: mix(mix(light(TROU, 0.35), C('#5f7c34'), 0.55 * smooth(-0.1, 0.4, nz(p, 9, 4))), dark(TROU, 0.5), smooth(0.142, 0.118, p.z)))      # turned up, once
        kn = V((sx * 0.267, -0.184, 0.335)); KM = basis(V((0, -1, 0.10)), V((1, 0, 0))) @ _rotm((0, 0, 9 * sx))
        if sx < 0:                                                             # one knee is patched with waistcoat
            m.slab(kn + V((0, -0.004, 0)), (0.165, 0.150, 0.016), VEST, 'leg' + nm, rot=KM, bevel=0.006, sub=0, mat='cloth')
            for q in range(8):
                a_ = q * 45; e = KM @ V((0.078 * max(-1, min(1, 1.42 * math.cos(rad(a_)))), 0.070 * max(-1, min(1, 1.42 * math.sin(rad(a_)))), 0.006)); m.box(kn + e, (0.030, 0.009, 0.010), SHIRT, 'leg' + nm, rot=KM @ _rotm((0, 0, a_)), mat='cloth')
        else:                                                                  # the other is through
            m.shade(m.lathe([(0.066, -0.010), (0.046, 0.004), (0, -0.004)], DARK, 'leg' + nm, base=kn + V((0, -0.004, 0)), axis=(0, -1, 0.10), n=9, thr=180, mat='cloth'), lambda p, c=kn: mix(FL, C('#b9c8cc'), smooth(0.036, 0.060, (p - c).length)))
            for q in range(5):
                x_ = (q - 2) * 0.022; m.rope([kn + KM @ V((x_, 0.056, 0.004)), kn + KM @ V((x_ + 0.008 * (-1) ** q, 0.0, 0.016)), kn + KM @ V((x_ * 1.2, -0.060 - 0.012 * (q % 3), 0.010))], [0.004, 0.0055, 0.003], SHIRT, w='leg' + nm, mat='cloth', n=3, sub=1)
        if sx < 0:                                                             # and something has moved in on the shin
            for z_, r_, a_ in ((0.215, 0.080, -58), (0.275, 0.062, -50), (0.322, 0.044, -64)):
                d_ = dirz(a_); c_ = V((-0.275, 0.03, z_)) + d_ * 0.150; m.shade(m.lathe([(0, -0.014), (r_ * 0.9, -0.004), (r_, 0.008), (r_ * 0.75, 0.020), (0, 0.026)], CAPL, 'leg' + nm, base=c_, axis=V((0, 0, 1)) - d_ * 0.12, n=10, thr=180, mat='mushroom_cap'), lambda p, c_=c_, r_=r_: mix(mix(CAPD, CAPL, smooth(0.35, 0.8, (p - c_).length / r_)), C('#fff0d0'), smooth(0.84, 0.98, (p - c_).length / r_)))
        o = V((sx * 0.30, 0, 0)); sh = [m.ell(o + V((0, 0.03, 0.09)), (0.125, 0.15, 0.095), SHOE, 'foot' + nm, fuse='o' + nm, mat='cloth'), m.ell(o + V((sx * 0.03, -0.19, 0.085)), (0.135, 0.17, 0.08), SHOE, 'foot' + nm, fuse='o' + nm, mat='cloth')]
        m.shade(sh, lambda p: mix(dark(SHOE, 0.5), light(SHOE, 0.16), smooth(0.02, 0.16, p.z))); m.share['o' + nm] = 230; m.voxel['o' + nm] = 0.022
        EY = ((V((0, 0.03, 0)), 0.125, 0.15), (V((sx * 0.03, -0.19, 0)), 0.135, 0.17)); oc = V((sx * 0.015, -0.085, 0)); NS = 16; ring_ = []      # a welted sole, cut to the boot
        for q in range(NS):
            d = V((math.cos(math.tau * q / NS), math.sin(math.tau * q / NS), 0)); best = 0.0
            for c, ax_, ay in EY:
                e = oc - c; A_ = (d.x / ax_) ** 2 + (d.y / ay) ** 2; B_ = e.x * d.x / ax_ ** 2 + e.y * d.y / ay ** 2; C_ = (e.x / ax_) ** 2 + (e.y / ay) ** 2 - 1; best = max(best, (-B_ + math.sqrt(max(0.0, B_ * B_ - A_ * C_))) / A_)
            ring_.append(d * best)
        rows = ((0.86, 0.000), (0.99, 0.010), (1.00, 0.030), (0.965, 0.046), (0.85, 0.050)); sv = [o + oc + d * k_ + V((0, 0, z_)) for k_, z_ in rows for d in ring_] + [o + oc]
        m.pieces.append(dict(v=sv, f=[[a * NS + q, a * NS + (q + 1) % NS, (a + 1) * NS + (q + 1) % NS, (a + 1) * NS + q] for a in range(4) for q in range(NS)] + [[(q + 1) % NS, q, 5 * NS] for q in range(NS)], col=dark(SHOE, 0.4), bone='foot' + nm, mat='cloth', fuse=None, thr=50, tint=0.0, vc=[dark(SHOE, 0.35)] * (2 * NS) + [C('#b08048')] * (2 * NS) + [dark(SHOE, 0.6)] * (NS + 1)))
        for k in range(2):
            m.rope([o + V((-0.07, -0.13 - 0.07 * k, 0.155 - 0.012 * k)), o + V((0.0, -0.14 - 0.07 * k, 0.172 - 0.012 * k)), o + V((0.08, -0.12 - 0.07 * k, 0.155 - 0.012 * k))], 0.012, SHIRT, w='foot' + nm, mat='cloth', n=4, sub=1)
    shroomlet(m, (0.36, -0.30, 0.13), (0.3, -0.2, 1), 0.10, 0.05, CAPL, WART, 'footL')

    # ---- the gill lantern
    LP = HL; m.torus(LP + V((0, 0, -0.07)), 0.088, 0.016, BRASS, 'lantern', rot=basis(HD[1], V((0, 0, 1))), mat='gold', n=14, m=5)
    np_ = len(m.pieces); m.part('fenn_lantern', {'brass': (C('#8a5c22'), 'gold')}, 'lantern', at=LP, s=1.12, only=('collar', 'bars'))
    def roofp(u, v):                                                           # its roof is a cap of its own, scalloped where the gills end
        a = u * math.tau; r_ = lerps([(0, 0.040), (0.25, 0.12), (0.6, 0.235), (0.85, 0.300), (1.0, 0.318)], v); z = lerps([(0, -0.155), (0.25, -0.195), (0.6, -0.262), (0.85, -0.345), (1.0, -0.400)], v); s_ = abs(math.sin(a * 4)); r_ *= 1 + 0.10 * (s_ - 0.6) * smooth(0.55, 1, v); z += (0.055 * (1 - s_) ** 1.5) * smooth(0.7, 1, v)
        return LP + V((r_ * math.sin(a), -r_ * math.cos(a), z))
    pc = m.sheet(roofp, 28, 5, 0.012, lambda u, v: mix(mix(CAP, CAPL, 0.55 * smooth(0.35, 0, v)), mix(CAPD, RIM, 0.75 if v > 0.95 else 0.0), smooth(0.45, 1.0, v)), mat='mushroom_cap', bone='lantern', closed=True); oneside(pc, lambda c, n: n.z > 0)
    ru_ = [LP + V((0, 0, -0.24))] + [roofp(i / 32, 0.96) - V((0, 0, 0.008)) for i in range(0, 32, 2)]      # and the dark of it underneath
    m.pieces.append(dict(v=ru_, f=[[0, 1 + i, 1 + (i + 1) % 16] for i in range(16)] if (ru_[1] - ru_[0]).cross(ru_[2] - ru_[0]).z < 0 else [[0, 1 + (i + 1) % 16, 1 + i] for i in range(16)], col=UGD, bone='lantern', mat='mushroom_cap', fuse=None, thr=180, tint=0.0, vc=[C('#6a8a30')] + [UG] * 16))
    for pc in m.pieces[np_:]:                                                 # everything that can see the light is lit by it
        m.shade(pc, lambda p, c=pc['col']: (lambda k: mix(mix(c, dark(c, 0.55), 0.6 * smooth(0.30, 0.38, (p - LC).length) * smooth(0.0, -0.2, p.z - LC.z)), (0.72, 1.0, 0.20), k))(0.42 * smooth(0.345, 0.235, (p - LC).length)))
    BOWL = [(0, -1.060), (0.032, -1.050), (0.050, -1.010), (0.036, -0.968), (0.125, -0.955), (0.210, -0.915), (0.264, -0.868), (0.287, -0.838), (0.279, -0.820), (0.256, -0.832), (0.150, -0.888), (0, -0.905)]      # the dish under it: old dark brass, dull, a rolled rim. Not gold: gold threw a fireball of light at every step
    def bowlc(p):
        r_ = math.hypot(p.x - LP.x, p.y - LP.y); z_ = p.z - LP.z; c = mix(C('#2c1c0a'), C('#573a14'), smooth(-1.05, -0.86, z_)); c = mix(c, C('#8a6a2a'), smooth(0.262, 0.284, r_)); return mix((0.42, 0.72, 0.07), C('#2a2a0c'), smooth(0.02, 0.19, r_)) if z_ > -0.83 - (0.264 - r_) * 0.30 - 0.004 and r_ < 0.262 else c
    m.shade(m.lathe(BOWL, C('#573a14'), 'lantern', base=LP, n=18, thr=180, mat='skin'), bowlc)
    # inside hangs a mushroom: a short pale stem, and gills that fan out of it to the edge of the roof, black between, the same as under his hat
    flare(m.lathe([(0, -0.225), (0.062, -0.222), (0.058, -0.19), (0.040, -0.15), (0.044, -0.08)], FLK, 'flame', base=LC, n=10, thr=180, mat='flare'), lambda p: mix((0.62, 0.86, 0.22), (1.0, 1.0, 0.74), smooth(-0.20, -0.10, p.z - LC.z)))
    TRUM = ((-0.140, 0.046), (-0.120, 0.112), (-0.060, 0.186), (0.030, 0.243), (0.145, 0.272)); NG = 18
    pc = m.lathe([(r_, z_) for z_, r_ in TRUM], FLK, 'flame', base=LC, n=NG, thr=180, mat='flare'); flare(pc, lambda p: mix((0.090, 0.200, 0.020), (0.008, 0.030, 0.010), smooth(-0.14, 0.06, p.z - LC.z)))
    for i in range(NG):
        az = 360 / NG * (i + 0.5); d = dirz(az); s_ = V((d.y, -d.x, 0)); vs, fs, cs = [], [], []; long_ = i % 3 != 2
        for j, (z_, r_) in enumerate(TRUM):
            if j == 0 and not long_:
                continue
            f = j / 4; h_ = 0.014 + 0.032 * math.sin(math.pi * min(1, 0.15 + 0.75 * f)); w_ = 0.0060 + 0.0090 * f; o_ = V((0, 0, -0.95 * (1 - f))) + d * (0.35 + 0.65 * f); b = LC + V((0, 0, z_)) + d * (r_ * 0.985)
            b_ = (1.0, 0.72, 0.90, 0.64, 0.84)[(i * 2) % 5]; ce = tuple(x * b_ for x in mix(mix((1.0, 0.97, 0.56), (0.52, 0.86, 0.11), smooth(0.05, 0.45, f)), (0.055, 0.20, 0.02), smooth(0.45, 1.0, f))); cm = mix((0.10, 0.24, 0.03), (0.010, 0.04, 0.008), f)
            vs += [b + s_ * w_ * 1.3, b + o_ * h_ + s_ * w_, b + o_ * h_ + s_ * w_, b + o_ * h_ - s_ * w_, b + o_ * h_ - s_ * w_, b - s_ * w_ * 1.3]; cs += [cm, cm, ce, ce, cm, cm]
        for j in range(len(vs) // 6 - 1):
            for q in (0, 2, 4):
                b = j * 6 + q; fs.append([b, b + 1, b + 7, b + 6])
        c0_ = (vs[fs[1][0]] + vs[fs[1][2]]) / 2; n_ = (vs[fs[1][1]] - vs[fs[1][0]]).cross(vs[fs[1][2]] - vs[fs[1][1]])
        m.pieces.append(dict(v=vs, f=fs if n_.dot(d) > 0 else [q[::-1] for q in fs], col=FLK, bone='flame', mat='flare', fuse=None, thr=180, tint=0.0, vc=cs))
    for q in range(6):                                                        # and it is dropping spores
        a_ = q * 137; r_ = 0.10 + 0.035 * (q % 3); c_ = LC + dirz(a_) * r_ + V((0, 0, -0.10 - 0.045 * ((q * 2) % 5))); flare(m.ball(c_, 0.011 + 0.003 * (q % 2), FLK, 'lsp', mat='flare', sub=1), lambda p: (0.80, 1.0, 0.36))
    # ---- VOID
    gx = V((-0.24, -0.26, 0.93)).normalized(); SM = basis(gx, V((1, 0, 0)))
    m.part('fenn_stamp', {'wood': (WOOD, 'paper'), 'brass': (C('#a8742a'), 'gold'), 'rubber': (RUB, 'paper')}, 'stamp', at=HRr, rot=SM, s=1.0, sub=0.13)
    m.text('VOID', HRr + SM @ V((0, 0, 0.888)), SM, 0.178, PAPER, 'stamp', mat='paper', font_w=3)
    for a, w in ((0, 0.252), (180, 0.252)):
        FM = SM @ _rotm((0, 0, a)) @ _rotm((90, 0, 0)); m.slab(HRr + SM @ _rotm((0, 0, a)) @ V((0, -0.268, 0.68)), (0.40, 0.13, 0.02), PAPER, 'stamp', rot=FM, bevel=0.01, sub=0, mat='paper'); m.text('NO RECEIPT', HRr + SM @ _rotm((0, 0, a)) @ V((0, -0.281, 0.68)), FM, 0.046, TAPE, 'stamp', mat='paper', font_w=2.2)
    # what the stamp leaves behind on the floor for a moment
    MF = lambda x, y: V((-0.30 + x, -1.10 + y, 0.012)); VC = (0.62, 1.0, 0.14); m.text('VOID', MF(0, 0), Matrix.Identity(3), 0.235, FLK, 'mark', mat='flare', font_w=3.2); flare(m.pieces[-1], lambda p: VC)
    for (x0, y0, x1, y1) in ((-0.42, 0.20, 0.42, 0.235), (-0.42, -0.235, 0.42, -0.20), (-0.42, -0.20, -0.385, 0.20), (0.385, -0.20, 0.42, 0.20)):
        m.pieces.append(dict(v=[MF(x0, y0), MF(x1, y0), MF(x1, y1), MF(x0, y1)], f=[[0, 1, 2, 3]], col=FLK, bone='mark', mat='flare', fuse=None, thr=40, tint=0.0, vc=[VC] * 4))
    drops(m, ('spA', 'spB', 'spC'), GLOW, 4, (0, 0.05, -1.1 + 1.3), 0.85, 1.35, 0.0, 1.9, 0.026, 4, seg_=7)
    for pc in m.pieces:                                                       # spores: bright side up
        if pc['mat'] == 'glow':
            c = sum((v for v in pc['v']), V((0, 0, 0))) / len(pc['v']); pc['mat'] = 'flare'; pc['col'] = FLK; flare(pc, lambda p, c=c: mix((0.22, 0.48, 0.04), GL0, smooth(-0.02, 0.03, p.z - c.z)))
    for pc in m.pieces:                                                       # js/mon-glow.js: felt that does not burn out edge-on, and skin that keeps some light of its own
        pc['mat'] = {'mushroom_cap': 'mushroom_cap9', 'skin': 'skin8'}.get(pc['mat'], pc['mat'])

    # ---- animation
    def carry(p, T, axis, x, k=1.0):                                          # the stamp held with the hand at T and its head along axis
        R = basis(V(axis), V(x)) @ SM.transposed(); reach(m, p, 'R', V(T), k, pole=(-1, 0.3, -0.5)); orient(m, p, 'handR', R, k); unwring(m, p, 'R')
    FACE_ = SM @ V((0, 0, 0.888)); GRIP = HRr - WR[-1]
    def stamp(p, F, axis, x, k):                                              # puts the rubber face of the stamp at F, looking along axis, and the arm where that needs it
        R = basis(V(axis), V(x)) @ SM.transposed(); reach(m, p, 'R', V(F) - R @ (GRIP + FACE_), k, pole=(-1, 0.4, 0.2)); orient(m, p, 'handR', R, k); unwring(m, p, 'R')
    def low(p, dx=0.0, dy=0.0, dz=0.0, lean=0.0, turn=0.0, k=1.0):            # at rest: out beside him, the head of it no higher than his shoulder, so that nothing stands before the hat
        carry(p, (-1.12 + dx, -0.36 + dy, 0.82 + dz), V((-0.40, -0.16 + lean, 0.90)).normalized(), (1, turn, 0), k)
    def brim(amp, f=1, up=0.0, ph=0.0):
        return lambda t: {'br' + nm: P(rot=lift(az, up + amp * sn(t * f, ph + 0.15 * i))) for i, (nm, az) in enumerate(BR)}
    def spores(t, s=1.0, rise=0.0, spin=1.0):
        return {**{nm: P(loc=(0, 0, 0.14 * sn(t, k / 3) + rise * (1, 0.7, 1.3)[k]), rot=(0, 0, (40, -40, 40)[k] * spin * t), s=s) for k, nm in enumerate(('spA', 'spB', 'spC'))}, 'lsp': P(loc=(0, 0, 0.09 - 0.16 * (t % 1.0)), rot=(0, 0, 50 * (t % 1.0)), s=max(0.001, math.sin(math.pi * (t % 1.0)) ** 0.5))}
    small = lambda f: lambda t: merge(f(t), {'mark': P(s=0.001)})             # the mark is only there when the stamp has been
    def hat(a, b, c=0.0):                                                      # the point of the hat always arrives late
        return {'cap': P(rot=(a, c, 0)), 'tip1': P(rot=(b, c * 1.4, 0)), 'tip2': P(rot=(b * 1.3, c * 1.8, 0)), 'ptag': P(rot=(b * 2.2, c * 3, 0))}

    def hang(p, rx=0.0, ry=0.0, k=1.0):
        orient(m, p, 'lantern', _rotm((rx, ry, 0)), k); return p

    def idle(t, bang=0.0):                                                     # breathes, checks the stamp, sighs, looks for the queue
        br = sn(t); bl = bump(t, 0.20, 0.225, 0.26) + bump(t, 0.70, 0.725, 0.76); look = seg(t, 0.34, 0.42) * (1 - seg(t, 0.58, 0.66)); sigh = bump(t, 0.70, 0.80, 0.98)
        p = {'body': P(loc=(0.02 * sn(t, 0.2), 0, 0.008 * br), rot=(1.0 * br, 1.8 * sn(t, 0.2), 0)), 'belly': P(loc=(0, -0.012 * sn(t, -0.08), 0), s=(1 + 0.022 * sn(t, -0.05), 1 + 0.03 * sn(t, -0.05), 1)), 'chest': P(rot=(1.6 * sn(t, 0.05) + 4 * sigh, -1.2 * sn(t, 0.2), 3 * look), s=(1 + 0.014 * br, 1 + 0.014 * br, 1 + 0.010 * br)),
             'head': P(rot=(-5 + 2.5 * sn(t, 0.08) + 6 * sigh, 6 * look, -20 * look + 3 * sn(t, 0.4))), 'jaw': P(rot=(2 * sn(t, 0.15) + 9 * sigh, 0, 0)), 'tash': P(rot=(-7 * sigh, 3 * sn(t * 2), 0)), 'lidL': P(rot=(34 * bl, 0, 0)), 'lidR': P(rot=(52 * bl - 8 * look, 0, 0)), 'eyeR': P(s=1 + 0.08 * look),
             'armL': P(rot=(3 * sn(t, 0.3), -2.5 * br, 0)), 'foreL': P(rot=(3 * sn(t, 0.35), 0, 0)), 'handL': P(rot=(-6 * sn(t, 0.32), 0, 0)), 'lantern': P(rot=(4 * sn(t, 0.1), 6 * sn(t, 0.4), 0)), 'flame': P(s=1 + 0.06 * sn(t * 2))}
        low(p, 0.015 * sn(t, 0.55), -0.05 * look - 0.05 * bang, 0.012 * br + 0.05 * look + 0.13 * bang, 0.05 * sn(t, 0.6) - 0.16 * look - 0.25 * bang, 0.25 * look); hang(p, 3 * sn(t, 0.1), 5 * sn(t, 0.4))
        return merge(p, hat(1.2 * sn(t, -0.05), 4 * sn(t, -0.15) + 5 * sigh, 1.6 * sn(t, 0.1)), brim(2.4)(t), spores(t))

    WALK = 4.4 / 1.12; WF_ = 14                                               # metres a second over the floor in the model's own size; the clip is WF_ frames long
    def step(p, nm, T, th, out):                                              # the ankle exactly at T, the sole pitched by th; what the short leg cannot reach comes out of the trousers
        sx = 1 if nm == 'L' else -1; a, b = m.bones['leg' + nm][0], m.bones['foot' + nm][0]; hp, hr = world_of(m, p, 'hips'); p0 = hp + hr @ (a - m.bones['hips'][0]); d = V(T) - p0
        orient(m, p, 'leg' + nm, (b - a).rotation_difference(d).to_matrix()); place(m, p, 'leg' + nm, p0 + d.normalized() * (d.length - (b - a).length)); orient(m, p, 'foot' + nm, _rotm((th, 0, sx * out)))
    def move(t):                                                               # a heavy man in a hurry: over the one foot, over the other, and the belly arrives later
        cs = lambda a, f=1: math.cos(math.tau * f * (t - a)); over = cs(0.18); dn = cs(0.10, 2); lag = cs(0.18 + 0.21); dl = cs(0.10 + 0.21 / 2, 2)      # over: weight on the left foot (1) or the right (-1); dn: 1 as a foot takes it
        p = {'hips': P(loc=(0.075 * over, 0, 0.012 - 0.052 * dn), rot=(3, 10 * over, -9 * cs(0.0))), 'body': P(loc=(0, 0, -0.008 * dl), rot=(9 + 3 * dl, -3.5 * over, 5 * cs(0.0)), s=(1 + 0.02 * dn, 1 + 0.02 * dn, 1 - 0.03 * dn)), 'belly': P(loc=(0.035 * lag, -0.01 * dl, -0.042 * dl), s=(1 + 0.045 * dl, 1 + 0.03 * dl, 1 - 0.04 * dl)), 'chest': P(rot=(2 + 3 * dl, -4 * lag, 9 * cs(0.02))),
             'head': P(rot=(-22 + 4 * dl, -5 * lag, -4 * cs(0.0))), 'jaw': P(rot=(8 + 7 * dl, 0, 0)), 'tash': P(rot=(12 * dl, 7 * lag, 0)), 'lidL': P(rot=(-10, 0, 0)), 'mark': P(s=0.001)}
        hold = 5 / WF_; S_ = WALK * hold * WF_ / 30
        for nm, ph in (('L', 0.0), ('R', 0.5)):
            f = (t - ph) % 1.0; r_ = m.bones['foot' + nm][0]
            if f <= hold + 1e-6:
                x = f / hold; y = S_ * (x - 0.5); z = 0.045 * smooth(0.55, 1.0, x); th = -16 * (1 - smooth(0.0, 0.25, x)) + 26 * smooth(0.5, 1.0, x)
            else:
                x = (f - hold) / (1 - hold); e = x * x * (3 - 2 * x); y = S_ * (0.5 - e); z = 0.045 * (1 - x) + 0.20 * math.sin(math.pi * x); th = 26 + 30 * math.sin(math.pi * min(1, x * 1.6)) - 42 * smooth(0.45, 1.0, x)
            step(p, nm, r_ + V((0.03 * (-1 if nm == 'L' else 1) * 0, y - 0.03, z)), th, 14)
        cp_, cr_ = world_of(m, p, 'chest'); sh_ = lambda q: cp_ + cr_.normalized() @ (V(q) - m.bones['chest'][0])
        l2 = cs(0.10 + 0.25, 2); carry(p, sh_((-0.80, -0.30, 1.24)) + V((0, 0, -0.02 * dl)), V((-0.42 + 0.03 * lag, 0.86, 0.12 + 0.07 * l2)), (0.90, 0.42, 0))      # over the shoulder like a spade: the handle lies on the back of it, the head is out behind, below the brim, VOID turned to whoever he has left standing. It nods half a beat late
        reach(m, p, 'L', sh_((1.06, -0.34 + 0.16 * cs(0.0), 1.32)) + V((0, 0, 0.03 * dl)), 1, pole=(1, 0.6, -0.4)); p['flame'] = P(s=1 + 0.08 * dn)
        hang(p, -11 * cs(0.12), -5 + 7 * lag)
        return merge(p, hat(-2 + 3 * dl, 6 + 15 * cs(0.10 + 0.17, 2), 7 * cs(0.18 + 0.3)), {'br' + nm: P(rot=lift(az, 3 + 11 * cs(0.10 + 0.12, 2) + {'F': 6, 'R': 10}.get(nm, 0))) for nm, az in BR}, spores(t, 1, 0, 1.0))

    def attack(t):                                                             # up over the hat and down flat on the floor between you: VOID
        w = seg(t, 0.0, 0.26) * (1 - seg(t, 0.32, 0.43)); k = seg(t, 0.32, 0.43) * (1 - seg(t, 0.64, 1.0)); j = bump(t, 0.41, 0.47, 0.66); f = seg(t, 0.04, 0.28) * (1 - seg(t, 0.6, 0.95)); st = seg(t, 0.31, 0.43) * (1 - seg(t, 0.62, 0.84)); show = seg(t, 0.62, 0.78) * (1 - seg(t, 0.84, 1.0))
        p = {'hips': P(loc=(0, 0.06 * w - 0.16 * k, -0.05 * k), rot=(0, 0, -10 * w + 4 * k)), 'body': P(loc=(0, 0.04 * w - 0.04 * k, 0), rot=(-10 * w + 17 * k, 6 * w - 2 * k, -14 * w + 5 * k), s=(1, 1, 1 + 0.03 * w - 0.05 * j)), 'belly': P(loc=(0, -0.03 * j, -0.05 * j + 0.03 * w), s=(1 + 0.07 * j, 1 + 0.05 * j, 1)), 'chest': P(rot=(-10 * w + 10 * k, 0, -12 * w + 6 * k)),
             'head': P(rot=(3 * w - 30 * k - 6 * show, 0, 14 * w - 5 * k)), 'jaw': P(rot=(8 * w + 24 * k, 0, 0)), 'tash': P(rot=(-18 * k, 0, 0)), 'lidL': P(rot=(-30 * f, 0, 0)), 'lidR': P(rot=(-18 * f, 0, 0)), 'eyeL': P(s=1 + 0.28 * f), 'eyeR': P(s=1 + 0.28 * f),
             'armR': P(rot=(-96 * w, -26 * w, 0)), 'foreR': P(rot=(-34 * w, 0, 0)), 'handR': P(rot=(-22 * w, 0, 0)), 'armL': P(rot=(0, 10 * w - 26 * k, 26 * w + 10 * k)), 'foreL': P(rot=(0, -10 * k, 0)), 'flame': P(s=1 + 0.30 * f),
             'legL': P(rot=(-16 * k, 0, 0)), 'legR': P(rot=(14 * k, 0, 0)), 'mark': P(s=max(0.001, seg(t, 0.40, 0.445) * (1 + 0.25 * bump(t, 0.42, 0.46, 0.56)) * (1 - seg(t, 0.86, 1.0))))}
        hang(p, -16 * w + 10 * k * sn(t * 3), 14 * j)
        low(p, k=max(1 - seg(t, 0.0, 0.16), seg(t, 0.86, 1.0)))
        stamp(p, (-0.30, -1.10, 0.03 + 0.05 * bump(t, 0.47, 0.50, 0.54)), (0, 0, -1), (0.94, 0.34, 0), st)
        stamp(p, (-0.62, -1.15, 1.30), (-0.05, -0.80, 0.60), (1, 0, 0), show * (1 - st))      # and up again so you can read it
        return merge(p, hat(-4 * w - 6 * k, -14 * w + 30 * j, 0), {'br' + nm: P(rot=lift(az, 10 * w - 12 * j + (10 * k if nm == 'F' else 0))) for nm, az in BR}, spores(0, 1 + 0.6 * j, 0.25 * j, 0))

    def hit(t):                                                                # the hat comes down over his eyes and the moustache stands out
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'hips': P(loc=(0, 0.07 * k, -0.03 * k)), 'body': P(loc=(0, 0.08 * k, 0), rot=(-13 * k, 3 * r, 9 * k), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.06 * k)), 'belly': P(loc=(0, 0.02 * r, 0.05 * r), s=(1 + 0.10 * k, 1 - 0.10 * k, 1 + 0.04 * r)), 'chest': P(rot=(-6 * k, 0, 0)), 'head': P(rot=(12 * k, 9 * k, 6 * r), s=(1 + 0.05 * k, 1, 1 - 0.07 * k)), 'jaw': P(rot=(22 * k, 0, 0)), 'tash': P(rot=(-34 * k, 0, 0), s=(1 + 0.30 * k, 1 + 0.15 * k, 1 + 0.05 * k)), 'lidL': P(rot=(34 * k, 0, 0)), 'lidR': P(rot=(-10 * k, 0, 0)), 'eyeR': P(s=1 + 0.25 * k),
             'legL': P(rot=(-20 * k, 0, 0)), 'footL': P(rot=(-16 * k, 0, 0)), 'armL': P(rot=(0, -26 * k, 10 * k)), 'armR': P(rot=(-14 * k, 20 * k, 0)), 'flame': P(s=1 - 0.4 * k), 'mark': P(s=0.001)}
        low(p, -0.06 * k, 0.05 * k, 0.12 * k, 0.0, 0.0); hang(p, 24 * k, 16 * r)
        c = {'cap': P(loc=(0, -0.03 * k, -0.13 * k), rot=(6 * k, -7 * k, 0), s=(1 + 0.10 * k, 1 + 0.10 * k, 1 - 0.24 * k)), 'tip1': P(rot=(30 * k - 12 * r, -8 * k, 0)), 'tip2': P(rot=(30 * k - 16 * r, -10 * k, 0)), 'ptag': P(rot=(50 * r, -20 * k, 0))}
        return merge(p, c, {'br' + nm: P(rot=lift(az, -16 * k + 16 * r + (16 * k if nm == 'F' else 0))) for nm, az in BR}, spores(0, 1, 0.12 * k, 0))

    def cast(t):                                                               # the lantern goes up, the gills come on, everybody gets sleepy
        sh = sn(t * 4); q = sn(t)
        p = {'body': P(loc=(0, 0, 0.012 * q), rot=(-6 + 1.5 * q, -3, 6 + 3 * q)), 'belly': P(s=(1.04 + 0.03 * sn(t * 2), 1.04 + 0.03 * sn(t * 2), 1)), 'chest': P(rot=(-8 + 2 * q, -4, 8)), 'head': P(rot=(-13 + 3 * sn(t * 2), 6 * q, 8)), 'jaw': P(rot=(16 + 7 * sn(t * 3), 0, 0)), 'tash': P(rot=(-12 + 5 * sn(t * 3), 0, 0)), 'lidL': P(rot=(-30, 0, 0)), 'lidR': P(rot=(-16, 0, 0)), 'eyeL': P(s=1.22 + 0.06 * sh), 'eyeR': P(s=1.22 + 0.06 * sh),
             'flame': P(s=1.32 + 0.09 * sh)}
        low(p, -0.02, 0.02 * q, 0.03 * q, 0.06 * q); reach(m, p, 'L', V((0.92 + 0.05 * q, -0.86, 1.86 + 0.05 * sn(t * 2))), 1, pole=(1, 0.2, -0.6)); hang(p, 10 * sn(t * 2, 0.2), 12 * sn(t * 2))
        return merge(p, hat(2 * sn(t * 2), -10 + 8 * sn(t * 2, -0.15), 4 * q), brim(5, 2, 10)(t), spores(t, 1.45, 0.30, 1.0))

    def rage(t):
        sh = sn(t * 5)
        return merge(idle(t, abs(sn(t * 2))), {'body': P(rot=(5, 1.4 * sh, 0)), 'chest': P(rot=(4, 0, 0)), 'jaw': P(rot=(12 + 6 * sh, 0, 0)), 'lidL': P(rot=(-34, 0, 0)), 'lidR': P(rot=(-14, 0, 0)), 'eyeL': P(s=1.3), 'eyeR': P(s=1.15), 'flame': P(s=1.25 + 0.08 * sh)}, brim(3, 5, 6)(t), spores(0, 1.5, 0.12, 0))

    def death(t):                                                              # his legs give up first. He sits down on the floor, the air goes out of him over his own thighs, the hat comes down over his eyes and the stamp comes to rest face up at whoever is next
        g = bump(t, 0.0, 0.09, 0.24); d = seg(t, 0.14, 0.36) ** 1.6; a = seg(t, 0.34, 0.62); j = bump(t, 0.35, 0.40, 0.50); j2 = bump(t, 0.64, 0.69, 0.80); jj = sn(t * 6) * smooth(0.36, 0.42, t) * (1 - smooth(0.45, 0.80, t)); out = seg(t, 0.45, 0.88); up = seg(t, 0.1, 0.70); lt = seg(t, 0.58, 0.76); pf = seg(t, 0.66, 1.0)
        p = {'hips': P(loc=(0, 0.10 * d + 0.06 * a, -0.40 * d), rot=(8 * g - 5 * d - 6 * a, 5 * a, -4 * a)), 'body': P(loc=(0, 0, -0.03 * a), rot=(-8 * g + 3 * d - 2 * a, 0, 0), s=(1 + 0.08 * j + 0.10 * a, 1 + 0.04 * j + 0.09 * a, 1 - 0.12 * j - 0.17 * a)), 'belly': P(loc=(0, -0.03 * a, -0.04 * a + 0.05 * jj), s=(1 + 0.05 * jj + 0.03 * a, 1 + 0.06 * a, 1 + 0.05 * jj)), 'chest': P(rot=(-8 * g + 6 * d + 5 * a, 0, 0), s=(1 - 0.06 * a, 1 - 0.06 * a, 1 + 0.10 * a)), 'head': P(rot=(-6 * g + 10 * j - 6 * j2, 0, 0)), 'jaw': P(rot=(26 * g + 10 * a, 0, 0)), 'tash': P(rot=(-20 * g - 6 * a, 0, 0)),
             'lidL': P(rot=(-30 * g + 62 * out, 0, 0)), 'lidR': P(rot=(-20 * g + 44 * out, 0, 0)), 'eyeL': P(s=1 + 0.3 * g - 0.1 * out), 'eyeR': P(s=1 + 0.3 * g - 0.1 * out),
             'armL': P(rot=(-50 * g, -30 * g, 0)), 'foreL': P(rot=(-20 * g, 0, 0)), 'armR': P(rot=(-60 * g, 30 * g, 0)), 'foreR': P(rot=(-20 * g, 0, 0)), 'flame': P(s=max(0.03, 1 + 0.4 * g - 0.36 * out + 0.25 * bump(t, 0.72, 0.76, 0.80))), 'mark': P(s=0.001),
             'spA': P(loc=(0, 0.2 * up, 1.2 * up), rot=(0, 0, 60 * up), s=max(0.001, (1 + 1.6 * g) * (1 - seg(t, 0.45, 0.75)))), 'spC': P(loc=(0, 0.2 * up, 0.8 * up), rot=(0, 0, 40 * up), s=max(0.001, (1 + 1.6 * g) * (1 - seg(t, 0.5, 0.8)))),
             'spB': P(loc=(0, 0.2 * up, 1.6 * up), rot=(0, 0, -50 * up), s=max(0.001, (1 + 1.6 * g) * (1 - seg(t, 0.40, 0.62)))) if t < 0.64 else P(loc=(0, -0.05, 0.02 + 0.45 * pf), rot=(0, 0, 50 * pf), s=max(0.001, (0.28 + 0.62 * pf ** 0.6) * (1 - smooth(0.55, 1.0, pf)) * smooth(0.0, 0.05, pf)))}      # one last puff from under the hat as it lands
        for nm, z, x in (('L', 20, 0.29), ('R', -26, -0.31)):                 # legs out in front, toes up
            place(m, p, 'leg' + nm, V((x, -0.02, 0.215)), d); orient(m, p, 'leg' + nm, _rotm((-84, 0, z)), d); orient(m, p, 'foot' + nm, _rotm((-72 - 8 * jj, 0, z * 1.6)), d)
        orient(m, p, 'head', _rotm((13, 7, 5)), a)                             # the chin goes down on the chest
        low(p, k=1 - seg(t, 0.0, 0.12))
        stamp(p, (-0.98, -0.88, 0.40), (-0.10, -0.92, 0.38), (1, 0.05, 0), a)
        reach(m, p, 'L', V((1.02, -0.16, 0.30)), a, pole=(1, 0.5, -0.4)); orient(m, p, 'handL', _rotm((0, 40, 20)), a); orient(m, p, 'lantern', basis(V((-0.35, 0.90, 0.22)), V((1, 0.4, 0))), a)
        c = {'cap': P(loc=(0, -0.07 * lt, -0.10 * lt + 0.14 * bump(t, 0.40, 0.52, 0.64)), rot=(-8 * g - 8 * d + 24 * lt, 0, 5 * lt), s=(1, 1, 1 - 0.06 * lt - 0.05 * j2)), 'tip1': P(rot=(-20 * g + 24 * a + 14 * j2, 12 * a, 0)), 'tip2': P(rot=(-20 * g + 30 * a, 16 * a, 0)), 'ptag': P(rot=(30 * a, 0, 0))}
        q = merge(p, c); orient(m, q, 'ptag', _rotm((6 * sn(t * 5) * (1 - lt), 0, 20)), a)      # the price hangs down, whatever the hat does
        return merge(q, {'br' + nm: P(rot=lift(az, 14 * g - 10 * j2 + ({'F': -8, 'B': 4}.get(nm, -4)) * lt)) for nm, az in BR})

    m.clip('idle', 4.0, small(idle), True); m.clip('move', WF_ / 30, move, True); m.clip('attack', 0.70, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, small(cast), True); m.clip('rage', 1.2, small(rage), True)


# ------------------------------------------------------------------ boss_puffball_choir
@boss('boss_puffball_choir', tris=27000, size=2.6)
def boss_puffball_choir(m):
    """Bass, alto and soprano on one stalk, in one gown, because the gown was returned and nobody else wanted it. They know one hymn.
    The soprano is always sharp. When all three hold the note the light comes up out of their throats."""
    PUF = C('#ffe6bc'); PUFL = C('#fff4d6'); PUFD = C('#a98a72'); CROWN = C('#a8794e'); SPINE_ = C('#dcc6a0'); LIP = C('#b4566a'); LIPD = C('#7c2440'); DARK = C('#24101a'); TONG = C('#e8788c'); CHEEK = C('#f0907e'); TOOTH_ = C('#fbf4e0')
    ROBE = C('#a81c3c'); ROBEL = C('#dc3c50'); ROBED = C('#4c0c28'); COTTA = C('#f6f0e2'); COTTAD = C('#b9a7b0'); GOLDC = C('#f2b838'); STOLE = C('#5a2c8e'); PAPER = C('#f8f0dc'); INK = C('#3a1a34'); GLOW = C('#ffb43c'); WOOD = C('#7a3f22')
    m.dirt = C('#3c2430'); m.dirt_h = 0.3; m.hue = 0.07; m.edge = 0.35; m.ao = 0.52; m.cool = (0.96, 0.84, 0.88)
    #        centre               radii               tilt           neck foot        mouth (azimuth, elevation, half width, half height)
    HS = [(V((-0.52, -0.10, 1.40)), V((0.49, 0.45, 0.44)), (-29, -3, 0), V((-0.24, 0.0, 1.00)), (0, -21, 28, 20)),
          (V((0.83, -0.16, 1.40)), V((0.37, 0.35, 0.36)), (-27, 5, -10), V((0.42, 0.0, 1.00)), (0, -12, 20, 23)),
          (V((0.00, 0.40, 2.47)), V((0.365, 0.355, 0.37)), (-20, 0, -3), V((0.04, 0.12, 1.05)), (0, -13, 24, 28))]
    EYES = (16, 24, 27); EAZ = (31, 25, 25)                                   # how high the eyes sit, and how far round: the bass's stand out past his cheeks, so he has a face from the side too
    CR_ = (HS[0][0] + V((-0.01, 0.06, 0.25)), V((0.43, 0.38, 0.44))); B = [Crowned(HS[0][0], HS[0][1], HS[0][2], *CR_)] + [Blob(c, r, t) for c, r, t, _, _ in HS[1:]]      # the bass is ripe: a dome over the face
    PORE = [toward(B[0], (-0.03, -0.10, 1)), (180, 74), (180, 74)]             # where the breath gets out
    THR = []                                                                  # a throat a head: the middle of the lips, straight out of them, how deep it goes
    for h_, (c, r, t, nf, mo) in zip(B, HS):
        a_ = h_.at(0, mo[1])[0]; THR.append((a_, (a_ - c).normalized(), 2.75 * r.x * math.sin(rad(min(25, mo[2])))))
    # ---- skeleton
    m.bone('body', (0, 0.0, 0.35)); m.bone('chest', (0, 0.0, 0.85), 'body')
    NK = []
    for i, (c, r, t, nf, mo) in enumerate(HS):
        dn = B[i].R.transposed() @ V((0, 0, -1)); q = V([r[k] * dn[k] for k in range(3)]); nk = c + B[i].R @ V([r[k] * q[k] for k in range(3)]) / q.length * 0.96; NK.append(nk)      # the lowest point of the head, however it is tilted
        if i == 2:
            m.bone('n2a', nf + V((0, 0, 0.10)), 'chest'); m.bone('n2b', (0.09, 0.45, 1.56), 'n2a')
        m.bone('h%d' % i, nk, 'chest' if i < 2 else 'n2b'); m.bone('j%d' % i, B[i].at(0, -10, -r.y * 0.75)[0], 'h%d' % i)
        m.bone('g%d' % i, THR[i][0] - THR[i][1] * THR[i][2] * 0.95, 'h%d' % i); m.bone('p%d' % i, B[i].at(*PORE[i], -0.02)[0], 'h%d' % i); m.bone('f%d' % i, c, 'h%d' % i); EYEL = EYES[i]; m.bone('e%d' % i, B[i].at(0, 22)[0], 'h%d' % i); m.bone('t%d' % i, B[i].at(0, mo[1] - mo[3] * 0.8, -0.14 * r.x / 0.36)[0], 'j%d' % i)
        for sx, sd in ((1, 'L'), (-1, 'R')):
            if i != 1:
                m.bone('y%d%s' % (i, sd), B[i].at(sx * EAZ[i], EYEL, (0.015 if i == 0 else -0.025) * r.x / 0.36)[0], 'e%d' % i)
            if i == 0:
                m.bone('l0' + sd, B[i].at(sx * EAZ[i], EYEL, 0.015 * r.x / 0.36)[0], 'e0')
    for nm, az in BR:
        m.bone('sk' + nm, dirz(az) * 0.42 + V((0, 0.02, 0.80)), 'body'); m.bone('co' + nm, dirz(az) * 0.36 + V((0, 0.0, 0.98)), 'chest')
    SH = {1: V((0.42, -0.02, 0.98)), -1: V((-0.42, -0.02, 0.98))}; EL = {1: V((0.98, -0.18, 0.76)), -1: V((-0.94, -0.10, 0.84))}; WR = {1: V((0.86, -0.64, 0.82)), -1: V((-1.20, -0.44, 1.02))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm); m.bone('slv' + nm, EL[sx].lerp(WR[sx], 0.75) + V((0, 0, -0.08)), 'fore' + nm)
    m.bone('book', WR[1] + V((-0.10, -0.12, 0.04)), 'handL'); m.bone('stole', (0.05, -0.58, 0.80), 'coF'); m.bone('tag', (-0.70, -0.44, 0.62), 'skR'); m.bone('pf0', B[0].at(*PORE[0], 0.03)[0], 'h0')
    for nm in ('spA', 'spB', 'spC'):
        m.bone(nm, (0, 0, 1.55))
    RTS = {'rtL': 60, 'rtR': -60, 'rtB': 180}; m.cuts = {}
    for nm, az in RTS.items():                                                # three feet of three roots each
        m.bone(nm, dirz(az) * 0.72 + V((0, 0, 0.09)))
    m.bone('nt', (0.42, -1.25, 0.10))
    m.patch = unlit
    MO = [B[i].at(0, mo[1], 0.02)[0] for i, (c, r, t, nf, mo) in enumerate(HS)]; YAW = [t[2] for _, _, t, _, _ in HS]
    for a_, b_, d_ in THR:
        print('MON way', [round(x, 2) for x in (b_.x, b_.z, -b_.y)], round(d_ * 0.95, 3))
    for i in range(3):
        m.bone('n%d' % i, MO[i])                                              # one big note a voice, that leaves by the mouth
    BABY = ((-120, 1.36, 0.21), (118, 1.34, 0.17), (-9, 1.36, 0.17))            # where no root swings: beside the groups of feet, and out in front
    for i, (az, r, s) in enumerate(BABY):
        m.bone('b%d' % i, dirz(az) * r)

    # ---- three heads, each in its own colours: bass cream going to olive under him, alto cream and rose, soprano lilac to mint
    def ruff_(rc, RM, N, r0, r1, A, rise, bone, glow=lambda q: 0.0, ns=7, th=0.040, ROWS=((0.0, 1), (0.48, 1), (0.86, 1), (0.95, 1.7), (1.02, 0.0), (0.95, -1.7), (0.45, -1))):      # a starched ruff: one solid ring from the neck to the hem, thrown into figure-of-eight pleats
        NR = len(ROWS); n_ = N * ns; vs, cs, fs = [], [], []
        for x, sd in ROWS:
            for q in range(n_):
                ph = math.tau * q / ns; ph += 0.20 * math.sin(2 * ph); a = ph / N; f = smooth(0.0, 0.75, x); b = a - 0.075 * f * math.tau / N * math.sin(2 * ph); rr = r0 + (r1 - r0) * x; w_ = math.sin(ph); z = A * f * w_ + rise * x + sd * (0.85 * th * (1 - f) + 0.5 * th * f)
                p = rc + RM @ V((rr * math.sin(b), -rr * math.cos(b), z)); vs.append(p); u = w_ * (1 if sd >= 0 else -1)                 # u: 1 on the crest of a fold, -1 down in it. The hem is rolled, a finger thick
                c = mix(C('#a8848c'), C('#fff0d2'), smooth(-1.0, 0.0, u)); c = mix(c, C('#94707a'), 0.65 * smooth(0.40, 0.0, x)); c = mix(c, C('#fffbec'), (0.95 if sd >= 0 else 0.4) * smooth(0.86, 0.95, x)); cs.append(mix(c, (1.0, 0.50, 0.16), glow(p) * (0.45 + 0.35 * u)))
        for j in range(NR - 1):
            for q in range(n_):
                fs.append([j * n_ + q, (j + 1) * n_ + q, (j + 1) * n_ + (q + 1) % n_, j * n_ + (q + 1) % n_])
        a0, a1, a2 = (vs[i] for i in fs[0][:3]); fs = fs if (a1 - a0).cross(a2 - a1).dot(RM @ V((0, 0, 1))) > 0 else [f[::-1] for f in fs]
        pc = dict(v=vs, f=fs, col=COTTA, bone=bone, mat='cloth9', fuse=None, thr=180, tint=0.0, vc=cs); m.pieces.append(pc); return pc
    HOT = (1.0, 0.36, 0.07); PLUM = C('#7e3a5c'); PLUMD = C('#3a1630')
    #       body               light              shade (cool)       underside          top               spine tip          spine root
    PAL = [(C('#f2dca6'), C('#fff6d8'), C('#a08e58'), C('#cfc27a'), C('#d4b47a'), C('#fff0c8'), C('#7a4c2c')),
           (C('#f6cfae'), C('#fff0dc'), C('#6c4a68'), C('#d8687e'), C('#e07c86'), C('#fff2e4'), C('#8a2e4c')),
           (C('#c4a6ee'), C('#eee0ff'), C('#54458a'), C('#8a68c8'), C('#9fe6c4'), C('#eafff2'), C('#4a3490'))]
    for i, (c, r, t, nf, mo) in enumerate(HS):
        H = B[i]; h, g = 'h%d' % i, 'H%d' % i; k = r.x / 0.36; az0, me, mw, mh = mo; R1 = H.R; BASE, LITE, SHADE_, UNDER, TOP, TIP, ROOT = PAL[i]; EYEL = EYES[i]; EA = EAZ[i]
        loc = lambda p, H=H: (lambda q: V((q.x / H.r.x, q.y / H.r.y, q.z / H.r.z)))(H.R.transposed() @ (V(p) - H.c))
        def mouthd(p, loc=loc, me=me, mw=mw, mh=mh):                          # 0 in the middle of the mouth, 1 on the lips; also azimuth and elevation
            q = loc(p); az = math.degrees(math.atan2(q.x, -q.y)); el = math.degrees(math.asin(max(-1, min(1, q.z / max(1e-6, q.length))))); return math.hypot(az / mw, (el - me) / mh), az, el
        up = R1 @ V((0, 0, 1))
        pcs = [m.ell(c, r, BASE, h, rot=H.rot, fuse=g, mat='skin9', sub=3)]
        for sx in (1, -1):                                                    # singer's cheeks
            pcs.append(m.ell(H.at(sx * (mw + 27), me + 10, (-0.03 if i else -0.080) * k)[0], (0.10 * k, 0.085 * k, 0.09 * k), BASE, h, fuse=g, mat='skin9'))
        pcs.append(m.ell(H.at(0, me - mh - 12, -0.05 * k)[0], (0.12 * k, 0.07 * k, 0.05 * k), BASE, h, fuse=g, mat='skin9'))
        if i == 0:                                                            # the dome he has ripened into, and what is left of his jowls
            pcs.append(m.ell(CR_[0], CR_[1], BASE, h, fuse=g, mat='skin9', sub=3))
            for sx in (1, -1):
                pcs.append(m.ell(H.at(sx * 50, -40, -0.055 * k)[0], (0.09 * k, 0.085 * k, 0.085 * k), BASE, h, fuse=g, mat='skin9'))
        worn = (lambda p: smooth(-0.02, -0.20, nz(p, 3.6, 61))) if i == 0 else (lambda p: 0.0)      # where he has been handled the warts are gone and the skin is polished
        def skinc(p, loc=loc, i=i, md=mouthd, c0=BASE, c1=LITE, c2=SHADE_, c3=UNDER, c4=TOP, k0=k ** 0.5, worn=worn):
            q = loc(p); d, az, el = md(p); n = nz(p, 4.5 / k0, i * 7)
            a = mix(c0, c1, 0.85 * smooth(0.0, 0.75, q.z + 0.12 * n)); a = mix(a, c3, 0.85 * smooth(0.15, -0.55, q.z + 0.30 * n)); a = mix(a, c2, 0.85 * smooth(-0.50, -0.95, q.z))
            a = mix(a, c4, 0.80 * smooth(0.10, 0.42, nz(p, 7 / k0, i + 3)) * smooth(-0.55, 0.25, q.y + 0.4 * q.z)); a = mix(a, c4, 0.9 * smooth(0.62, 0.95, q.z + 0.10 * n))      # blotched on the crown and the nape
            a = mix(a, (C('#8a7438'), C('#a85c70'), C('#7a68c0'))[i], (0.70, 0.45, 0.35)[i] * smooth(0.10, 0.80, q.y + 0.15 * n))      # the back of the head goes dark, so the face is what you see
            a = mix(a, C('#e6bf86'), 0.60 * worn(p) * smooth(-0.3, 0.1, q.z)); a = mix(a, C('#8a5a30'), 0.55 * smooth(0.06, 0.24, nz(p, 3.6, 61)) * smooth(0.0, 0.5, q.z + q.y)) if i == 0 else a      # and where the clumps stand it is brown
            if i == 0:                                                        # and one broad sweep over all of it: cream where he faces you, olive and brown behind and beneath
                a = mix(a, C('#fff4d4'), 0.75 * smooth(-0.05, -0.60, q.y) * smooth(-0.75, -0.2, q.z)); a = mix(a, C('#6e5a2a'), 0.82 * smooth(0.0, 0.80, 0.85 * q.y - 0.50 * q.z + 0.12 * n))
            return mix(mix(a, C('#ff9a58'), (0.34 if i else 0.20) * smooth(2.3, 1.2, d)), HOT, (0.70 if i else 0.70 if el < me else 0.34) * smooth(1.55, 1.0, d) * (0.85 if el < me else 1.0)) if q.y < 0 else a                                                                      # the light of the note on lips, chin and cheeks
        m.shade(pcs, skinc)
        def hw(p, md=mouthd, h=h, i=i, me=me, mw=mw, loc=loc):                 # below the middle of the mouth the skin belongs to the jaw; what lies deep inside the head does not move
            d, az, el = md(p); w = smooth(me + 9, me - 13, el) * smooth(mw + 52, mw + 2, abs(az)) * smooth(-82, -52, el) * smooth(0.60, 0.88, loc(p).length)
            return {h: 1 - w, 'j%d' % i: w}
        m.skin(pcs, hw)
        PATCH = (172, 4); PP = H.at(*PORE[i], 0.0)
        def torn(p, md=mouthd):
            _, az, el = md(p); return math.hypot(((az - PATCH[0] + 180) % 360 - 180) / 23, (el - PATCH[1]) / 19)
        def dent(p, n, k=k, loc=loc, i=i, md=mouthd, torn=torn, EYEL=EYEL, PP=PP, EA=EA):
            q = loc(p); d, az, el = md(p); o = 0.006 * nz(p, 8, i)
            if q.y < 0:
                o -= 0.05 * k * (1 - smooth(0.95, 1.25, d))
                for sx in (1, -1):
                    o -= 0.030 * k * (1 - smooth(0.5, 1.2, math.hypot((az - sx * EA) / 15, (el - EYEL) / 13)))
            elif i == 0:
                e = torn(p); o += 0.030 * smooth(1.5, 1.05, e) - 0.115 * (1 - smooth(0.72, 1.02, e + 0.10 * nz(p, 9)))
            if i == 0:
                o -= 0.085 * (1 - smooth(0.55, 1.05, (p - PP[0]).length / 0.105)); o += 0.018 * smooth(1.9, 1.1, (p - PP[0]).length / 0.105)
            return o
        m.disp(g, dent); m.share[g] = (1550, 960, 830)[i]; m.voxel = dict(m.voxel or {}, **{g: 0.021 * k ** 0.6})
        for sx in (1, -1):
            m.paint(H.at(sx * (mw + 28), me + 10, 0.03)[0], 0.12 * k, (CHEEK if i else C('#e08a5e'), g), 0.75 if i else 0.60, hard=0.2); m.paint(H.at(sx * EA, EYEL)[0], tuple(x * k for x in ((0.095, 0.09, 0.085) if i else (0.142, 0.13, 0.132))), (mix(SHADE_, PLUM, 0.6) if i else C('#3e2214'), g), 0.75 if i else 0.92, hard=0.3 if i else 0.55)
        ring = lambda th, s=1.0, o=0.02, me=me, mw=mw, mh=mh, H=H, k=k: H.at(mw * s * math.cos(rad(th)), me + mh * s * math.sin(rad(th)), o * k)[0]
        lipc = lambda p, md=mouthd, LIPi=(LIP, C('#c85a78'), C('#a8488c'))[i]: mix(LIPi, HOT, 0.95 * smooth(0.99, 0.82, md(p)[0]))      # lit from inside
        def onto(p, md=mouthd, ring=ring, me=me, mw=mw, mh=mh):
            _, az, el = md(p); return ring(math.degrees(math.atan2((el - me) / mh, az / mw)), 1.0, -0.02)
        m.cuts[g] = (lambda p, md=mouthd, loc=loc: md(p)[0] if loc(p).y < 0 else 9.0, onto)
        # the lip is the torn edge of the skin itself, one strip so it can stretch: it comes up out of the cracked skin, swells, and rolls into the throat.
        # Fat and slack below, thin above, split at the corners and here and there across
        ov = [v for q in pcs for v in q['v']]; of, n0 = [], 0
        for q in pcs:
            of += [[a + n0 for a in f] for f in q['f']]; n0 += len(q['v'])
        SKIN = BVHTree.FromPolygons([tuple(v) for v in ov], of)
        def onskin(th, s, o, ring=ring, H=H, k=k, SKIN=SKIN):                  # on the skin as it is, cheeks and chin and all, not on the ball under it
            a = ring(th, s, 0.0); d = (a - H.c).normalized(); p, n, _, _ = SKIN.ray_cast(H.c + d * 2.0, -d); return (p if p else a) + (n if p else d) * (o * k)
        NA = (48, 36, 36)[i]; LIPi = (C('#a8324a'), C('#d8405e'), C('#a83a8c'))[i]; RIMi = (C('#6e4c2a'), C('#8a3a4a'), C('#5a3a72'))[i]; SPLIT = ({0: .4, 24: .4, 5: .55, 11: .8, 17: .5, 28: .7, 33: .95, 39: .75, 44: .5}, {0: .9, 18: .9, 7: .35, 23: .5, 30: .45}, {0: .8, 18: .8, 11: .5, 26: .6})[i]
        RW = ((0.89, -0.050), (0.955, 0.004), (1.03, 0.040), (1.14, 0.045), (1.26, 0.024), (1.42, -0.006)); lv, lc = [], []; NR = len(RW)
        for q in range(NA):
            th = 360 * q / NA; sn_ = math.sin(rad(th)); lo_, hi_ = max(0, -sn_), max(0, sn_); sp_ = SPLIT.get(q, 0.0); by = max(SPLIT.get((q + 1) % NA, 0.0), SPLIT.get((q - 1) % NA, 0.0)); w_ = nz((1.3 * math.cos(rad(th)), 1.3 * sn_, 3.0 * i), 2.1, 8)
            T_ = (0.50 + (0.95, 0.80, 0.72)[i] * lo_ ** 0.7 + 0.36 * hi_ ** 0.7 - 0.20 * smooth(16, 0, abs(th - 90)) + (0.95 * smooth(0.72, 1.0, abs(math.cos(rad(th)))) if i == 0 else 0)) * (1 + (0.42, 0.18, 0.18)[i] * w_) * (1 + 0.10 * by) * (1 - 0.62 * sp_)
            for j, (s_, o_) in enumerate(RW):
                ss = 1 + (s_ - 1) * ((0.62 + 0.42 * T_) if s_ > 1 else 1 - 0.75 * sp_) + ((0.10 if i == 0 else 0.05) * nz((2 * math.cos(rad(th)), 2 * sn_, i), 2.6, 4) if j >= 4 else 0) + (0.05 * sp_ if j == 5 else 0); p = ring(th, ss, o_) if j < 2 else onskin(th, ss, o_ * (T_ if o_ > 0.01 else 1)); lv.append(p)
                c = (mix(HOT, (1.0, 0.62, 0.16), 0.5), mix(LIPi, HOT, 0.80 if i else 0.50), mix(LIPi, light(LIPi, 0.30), 0.55 * lo_ + 0.25), mix(LIPi, RIMi, 0.40 - 0.3 * w_), mix(RIMi, dark(RIMi, 0.45), 0.5), skinc(p))[j]
                lc.append(mix(c, C('#2a0e0a'), sp_ * (0.0, 0.45, 0.85, 0.90, 0.75, 0.35)[j]))
        LF = [[a * NR + b, a * NR + b + 1, ((a + 1) % NA) * NR + b + 1, ((a + 1) % NA) * NR + b] for a in range(NA) for b in range(NR - 1)]; f0 = LF[2]; LF = LF if (lv[f0[1]] - lv[f0[0]]).cross(lv[f0[2]] - lv[f0[1]]).dot(lv[f0[0]] - H.c) > 0 else [f[::-1] for f in LF]
        m.pieces.append(dict(v=lv, f=LF, col=LIPi, bone=h, mat='skin9', fuse=None, thr=180, tint=0.0, vc=lc, wf=hw))
        # the throat, a passage half as long again as it is wide: maroon behind the lips, red, orange, and the note itself, small and nearly white, at the far end.
        # Only that end rides on g, so a louder note is a bigger light a long way down and the dark ring in front of it stays
        N = 15; MC_, AX_, DP = THR[i]; RN = [(1.02, 0.0, (0.34, 0.035, 0.014), 0), (0.96, 0.13, (0.20, 0.012, 0.012), 0), (0.88, 0.28, (0.48, 0.036, 0.013), 0), (0.80, 0.46, (0.90, 0.130, 0.012), 0), (0.70, 0.66, (1.0, 0.28, 0.020), 0), (0.52, 0.88, (1.0, 0.50, 0.05), 1), (0.32, 0.96, (1.0, 0.92, 0.46), 1)]; NR = len(RN)
        def wall(th, s, o, ring=ring, MC_=MC_, AX_=AX_, DP=DP):
            q = ring(th, 1.0, 0.0) - MC_; a = q.dot(AX_); return MC_ + (q - AX_ * a) * s + AX_ * (a * (1 - smooth(0.0, 0.5, o)) - DP * o)
        vs = [wall(360 * q / N, s, o) for s, o, _, _ in RN for q in range(N)] + [MC_ - AX_ * DP]; fs = [[a * N + q, a * N + (q + 1) % N, (a + 1) * N + (q + 1) % N, (a + 1) * N + q] for a in range(NR - 1) for q in range(N)] + [[(NR - 1) * N + q, (NR - 1) * N + (q + 1) % N, NR * N] for q in range(N)]
        lit = [col for _, _, col, _ in RN for q in range(N)] + [(1.0, 1.0, 0.86)]; tw_ = []
        for s, o, _, g_ in RN:                                                # its lip moves with the lips, its bottom does not
            for q in range(N):
                wj = hw(ring(360 * q / N, 1.0, 0.0))['j%d' % i] * (1 - smooth(0.10, 0.75, o)); tw_.append({'g%d' % i: 1.0} if g_ else {h: 1 - wj, 'j%d' % i: wj})
        m.pieces.append(dict(v=vs, f=fs, col=FLK, bone=h, mat='flare', fuse=None, thr=180, tint=0.0, vc=lit, w=tw_ + [{'g%d' % i: 1.0}]))
        T0 = H.at(0, me - mh * 0.80, -0.060 * k)[0]
        m.shade(m.ell(T0, ((0.105, 0.07, 0.07)[i] * k, 0.115 * k, 0.034 * k), TONG, 't%d' % i, fuse=None, mat='skin', rot=(H.rot[0] - 16, H.rot[1], H.rot[2])), lambda p, T0=T0, k=k, f=R1 @ V((0, 1, 0)): mix(TONG, HOT, 0.95 * smooth(-0.06 * k, 0.05 * k, (p - T0).dot(f))))
        tooth = lambda p, md=mouthd: mix(TOOTH_, (1.0, 0.72, 0.36), 0.7 * smooth(1.0, 0.72, md(p)[0]))
        u0 = wall(90, 0.98, 0.42); m.lathe([(0.012 * k, 0.0), (0.010 * k, 0.024 * k), (0.021 * k, 0.056 * k), (0.016 * k, 0.076 * k), (0, 0.084 * k)], C('#d8486a'), h, base=u0, axis=-up, n=8, thr=180, mat='skin')      # a small pink drop from the roof
        TEETH = (((-0.46, 1, 0.070, 0.074), (0.34, 1, 0.080, 0.052), (0.10, -1, 0.074, 0.070)), ((-0.42, 1, 0.055, 0.055), (0.42, 1, 0.055, 0.050)), ((-0.5, 1, 0.030, 0.034), (0.0, 1, 0.034, 0.040), (0.5, 1, 0.030, 0.030)))[i]
        for s, side, tw, thh in TEETH:
            el_ = me + side * mh * (0.93 - 0.42 * s * s); p, n = H.at(mw * s, el_, 0.0); m.shade(m.skin(m.box(p - up * side * thh * 0.42, (tw, 0.026, thh), TOOTH_, h, rot=basis(up, R1 @ V((1, 0, 0)).lerp(V((1, s * 0.6, 0)), 0.6)), bevel=0.010, mat='skin', taper=None), (lambda p_, a={(h if side > 0 else 'j%d' % i): 1.0}: a)), tooth)
        def wart(p, n, R_, L, sk, root, tip, bone, turn, lean=V((0, 0, 0)), NS=5):      # a pyramid on a dark foot
            M = basis(n, V((1, 0, 0))) @ _rotm((0, 0, turn)); an = [math.tau * w / NS for w in range(NS)]; ax = (n + lean).normalized()
            m.pieces.append(dict(v=[p + M @ V((R_ * 1.55 * math.cos(w), R_ * 1.55 * math.sin(w), -0.008)) for w in an] + [p + M @ V((R_ * 0.92 * math.cos(w), R_ * 0.92 * math.sin(w), L * 0.24)) for w in an] + [p + ax * L], f=[[a, (a + 1) % NS, NS + (a + 1) % NS, NS + a] for a in range(NS)] + [[NS + a, NS + (a + 1) % NS, 2 * NS] for a in range(NS)], col=tip, bone=bone, mat='skin9', fuse=None, thr=180 if NS > 5 else 62, tint=0.0, vc=[mix(sk, root, 0.70)] * NS + [mix(sk, tip, 0.35)] * NS + [tip]))
        for sx, sd in ((1, 'L'), (-1, 'R')):                                 # eyes
            E = lambda da, de, o=0.0, sx=sx, H=H, EYEL=EYEL, EA=EA: H.at(sx * (EA + da), EYEL + de, o)[0]
            if i == 1:                                                       # lost in it: painted lids, long lashes
                p, n = H.at(sx * 25, 23, -0.045 * k); m.shade(m.ball(p, 0.085 * k, PLUM, 'e1', mat='skin', sub=2), lambda q, p=p, k=k: mix(C('#a85a94'), C('#f0b8c8'), smooth(-0.02 * k, 0.07 * k, q.z - p.z)))
                m.rope([E(-13, 1, 0.012), E(-7, -8, 0.028), E(0, -11, 0.034), E(8, -8, 0.032), E(15, 2, 0.018)], [0.007, 0.015, 0.018, 0.015, 0.006], DARK, w='e1', mat='skin', n=5, sub=2)
                for q in range(3):
                    b = E(-4 + 8 * q, -10 + 2.5 * q, 0.036); m.cone(b, b + (b - H.c).normalized() * 0.034 + V((sx * 0.020 * q, 0, -0.026)), 0.010, 0, DARK, 'e1', n=4, mat='skin')
                m.rope([E(-13, 21, 0.02), E(0, 27, 0.03), E(14, 21, 0.02)], [0.008, 0.017, 0.006], ROOT, w='e1', mat='skin', n=5, sub=2)
            else:
                p, n = H.at(sx * EA, EYEL, (0.006 if i == 0 else -0.02) * k); er = (0.108 if i == 0 else 0.112) * k; look = (n * (0.50 if i == 0 else 0.35) + V((-sx * 0.03, -1.0, 0.36 if i == 0 else 0.42))).normalized(); yb = 'y%d%s' % (i, sd)
                flare(m.ball(p, er, FLK, yb, mat='flare', sub=2), lambda q, p=p, look=look, er=er, up=up: (lambda f, z: mix(mix((0.13, 0.055, 0.03), (0.40, 0.31, 0.20), smooth(-0.05, 0.40, f)), (0.60, 0.545, 0.42), smooth(0.25, 0.75, f) * (0.62 + 0.38 * smooth(0.75, 0.1, z))))((q - p).dot(look) / er, (q - p).dot(up) / er))      # they keep their own light: two pale shapes with a dark rim, whatever the cave does
                a0, a1 = (33, 21) if i == 0 else (40, 22); dome = lambda R, A, col, er=er, p=p, look=look, yb=yb: m.lathe([(er * R * math.sin(rad(a)), er * R * math.cos(rad(a))) for a in A], col, yb, base=p, axis=look, n=14, thr=180, mat='skin'); IR = (C('#94481a'), None, C('#3ab898'))[i]
                m.shade(dome(1.025, (a0, a0 * 0.8, a1 * 0.9), IR), lambda q, p=p, look=look, er=er, a0=a0, IR=IR: mix(dark(IR, 0.35), IR, smooth(math.cos(rad(a0)), math.cos(rad(a0 * 0.8)), (q - p).dot(look) / (er * 1.025)))); dome(1.045, (a1, a1 * 0.5, 0), C('#0c0508'))
                m.ball(p + (look + up * 0.36 + V((sx * 0.14, 0, 0))).normalized() * er * 1.01, er * 0.12, (1, 1, 1), yb, mat='skin', sub=1)
                if i == 0:                                                   # the bass has sung this before
                    ax = V((-sx * 0.12, 1.05, 0.95)).normalized(); LR = er * 1.09; m.shade(m.lathe([(LR * 0.96, -0.010), (LR * 1.06, 0.004), (LR * 0.99, 0.34 * LR), (0.70 * LR, 0.74 * LR), (0, 1.02 * LR)], PLUM, 'l0' + sd, base=p, axis=ax, n=13, thr=180, mat='skin'), lambda q, p=p, ax=ax, LR=LR: mix(C('#8a5a24'), C('#e0b050'), smooth(0.03, 0.30, (q - p).dot(ax) / LR)))
                    if sx > 0:                                               # and one brow for the two of them, like a moustache put on in the wrong place
                        for s_ in (1, -1):
                            m.rope([H.at(s_ * a_, EYEL + e_, o_ * k)[0] for a_, e_, o_ in ((9, 15, 0.045), (22, 22, 0.075), (39, 21.5, 0.085), (54, 11, 0.045))], [0.020, 0.036, 0.034, 0.012], C('#8a5630'), w='e0', mat='skin', n=6, sub=2)
                        for q_, (a_, e_, z_) in enumerate(((-50, 15.5, 1.0), (-37, 22.3, 1.2), (-23, 22, 1.15), (-10, 15.8, .9), (10, 15.8, .9), (23, 22, 1.15), (37, 22.3, 1.2), (50, 15.5, 1.0))):      # ... of the same warts as the rest of him, only darker
                            wart(*H.at(a_, EYEL + e_, (0.060 if abs(a_) < 12 else 0.096) * k), 0.044 * z_, 0.062 * z_, C('#8a5630'), C('#6a3c20'), C('#e8c080'), 'e0', q_ * 37, up * 0.35)
                else:
                    m.rope([E(-14, 30, 0.01), E(-2, 39, 0.02), E(14, 33, 0.01)], [0.006, 0.014, 0.005], ROOT, w='e2', mat='skin', n=5, sub=2)
        # spines: thick on the crown and the nape, in clumps, dark where they leave the skin and pale at the point
        if i == 0:                                                            # the bass wears them like a coat: big on the dome, down over the temples, gone by the cheeks
            n_ = 270; rs = random.Random(40)
            for q in range(n_):
                z = 1 - 1.72 * (q + 0.5) / n_; aw = q * 2.39996 + rs.uniform(-0.10, 0.10); rr = math.sqrt(max(0, 1 - z * z)); d = V((rr * math.sin(aw), -rr * math.cos(aw), z)); az, el = toward(H, d); p, n = H.at(az, el, -0.004)
                face = smooth(0.35, -0.35, d.y); g_ = smooth(-0.80, 0.10, z) * (1 - face) + smooth(0.30, 0.74, z) * face
                eyes = min((p - H.at(sx * EA, EYEL)[0]).length for sx in (1, -1)); brow = min((p - H.at(a_, EYEL + e_)[0]).length for a_, e_ in ((-53, 12), (-39, 21), (-22, 21), (-9, 15), (9, 15), (22, 21), (39, 21), (53, 12)))
                if g_ < 0.12 or eyes < 0.19 or brow < 0.10 or (p - PP[0]).length < 0.17 or torn(p) < 1.45 or (p - H.at(-122, 26)[0]).length < 0.19:
                    continue
                cl = nz(p, 3.6, 61); r_ = rs.random(); lw = V((rs.uniform(-.25, .25), 0.12 + rs.uniform(-.2, .2), 0.18 + rs.uniform(-.2, .2)))
                if cl < -0.09 or cl < 0.02 and r_ < 0.5:                      # worn off
                    continue
                R_, L_ = (0.062, 0.098) if cl > 0.10 and r_ > 0.62 else (0.036, 0.056) if r_ > 0.30 else (0.021, 0.026)      # one old one, some half grown, crumbs between them
                g_ = 0.35 + 0.65 * min(1.0, g_); wart(p, n, R_ * (0.55 + 0.45 * g_), L_ * g_ * rs.uniform(0.85, 1.15), skinc(p), ROOT, mix(TIP, C('#d8b878'), 0.5 * rs.random() + 0.3 * smooth(0.0, 0.8, d.y)), h, q * 47, lw, NS=6 if R_ > 0.05 else 5)
        n_ = (0, 84, 76)[i]; rs = random.Random(40 + i)
        for q in range(n_):
            f = (q + 0.5) / n_; el = math.degrees(math.asin(0.985 - 1.40 * f)); az = (q * 137.508 + 180) % 360 - 180 + rs.uniform(-7, 7)
            if el > 79 or not ((abs(az) > 128 and el > -30) or (el > 44 and abs(az) > 62) or el > 66) or nz(H.at(az, el)[0], 4.2 / k ** 0.5, 60 + i) < -0.10:
                continue
            p, n = H.at(az, el, -0.004); clump = smooth(-0.25, 0.35, nz(p, 5.5 / k ** 0.5, 60 + i)); crest = smooth(28, -4, abs(az) - 150) * smooth(-35, 20, el) if i == 2 else 0
            g_ = (0.50 + 0.55 * smooth(-20, 65, el) + 0.35 * smooth(120, 175, abs(az)) + 0.62 * crest) * (0.55 + 0.75 * clump) * rs.uniform(0.85, 1.25) * 1.25 * k ** 0.7
            wart(p, n, 0.025 * (0.55 + 0.45 * g_) * k ** 0.4, 0.082 * g_, skinc(p), ROOT, TIP, h, q * 47, up * 0.30 + R1 @ V((0, 0.35, 0)), NS=6 if crest > 0.3 else 5)
        # the pore the breath leaves by, small, back among the spines
        pc, pn = H.at(*PORE[i], (-0.045 if i == 0 else -0.006) * k); PM = basis(pn, V((1, 0, 0))); pr = 0.050 * k
        flare(m.lathe([(pr, -0.012 * k), (pr * 0.55, -0.004 * k), (0, 0.004 * k)], FLK, 'p%d' % i, base=pc, axis=pn, n=8, thr=180, mat='flare'), lambda p, o=pc, r=pr: mix((1.0, 0.62, 0.16), (0.40, 0.05, 0.012), smooth(0.2 * r, 0.9 * r, (p - o).length)))
        if i == 0:                                                           # torn open like a star when he ripened: seven thick flaps curling back from a black hole, and a breath of spores over it
            m.paint(PP[0], (0.125, 0.125, 0.125), (C('#160a08'), g), 1.0, hard=0.72); p0 = PP[0]
            for q in range(7):
                a = math.tau * q / 7 + 0.35; L_ = (1.0, 0.72, 1.12, 0.85, 1.05, 0.70, 0.94)[q]; w1 = 0.42; ds = lambda da, a=a: PM @ V((math.cos(a + da), math.sin(a + da), 0)); r_ = 0.092
                pt = [(p0 + ds(-w1) * r_, 0.0), (p0 + ds(w1) * r_, 0.0), (p0 + ds(w1 * 0.72) * (r_ * 1.22) + pn * 0.055 * L_, 0.5), (p0 + ds(-w1 * 0.72) * (r_ * 1.22) + pn * 0.055 * L_, 0.5), (p0 + ds(0.16) * (r_ * 1.62 + 0.012 * L_) + pn * 0.078 * L_, 0.9), (p0 + ds(-0.10) * (r_ * 1.95 + 0.030 * L_) + pn * 0.066 * L_, 1.0)]
                ins = [v for v, _ in pt]; mid = ds(0.0); out = [v + mid * 0.020 * (1.35 - w) - pn * 0.030 * (1.15 - w) for v, w in pt]; fi = [[0, 1, 2, 3], [3, 2, 4], [3, 4, 5]]; nr_ = (ins[1] - ins[0]).cross(ins[2] - ins[1]).dot(pn - mid) > 0; fi = fi if nr_ else [f[::-1] for f in fi]
                rim = [(1, 2), (2, 4), (4, 5), (5, 3), (3, 0)]; fr = [[x, x + 6, y + 6, y] for x, y in rim]; fr = fr if not nr_ else [f[::-1] for f in fr]
                m.pieces.append(dict(v=ins + out, f=fi + [[v + 6 for v in f[::-1]] for f in fi] + fr, col=BASE, bone=h, mat='skin9', fuse=None, thr=70, tint=0.0, vc=[C('#3a1c12')] * 2 + [C('#a8744a')] * 2 + [C('#ecd2a0'), C('#fff0cc')] + [TOP] * 2 + [BASE] * 2 + [LITE, C('#fff0cc')]))
            rs = random.Random(9)
            for q in range(9):
                a = q * 2.4; rr = 0.030 + 0.012 * q; z = 0.03 + 0.036 * q; s_ = 0.017 + 0.013 * ((q * 5) % 7) / 7; c_ = p0 + PM @ V((rr * math.cos(a), rr * math.sin(a), 0)) + V((0, 0, z)); flare(m.lathe([(0, -s_), (0.8 * s_, -0.45 * s_), (0.95 * s_, 0.25 * s_), (0.5 * s_, 0.85 * s_), (0, s_)], FLK, 'pf0', base=c_, n=7, thr=180, mat='flare'), lambda p, c_=c_, s_=s_: mix((0.22, 0.10, 0.03), (0.72, 0.46, 0.17), smooth(-s_, s_, p.z - c_.z)))
        for q in range(7 if i else 0):                                       # its torn lip
            a = math.tau * q / 7 + i; d = PM @ V((math.cos(a), math.sin(a), 0)); s = PM @ V((-math.sin(a), math.cos(a), 0)); b = pc + d * pr * 1.02; hh = (0.055 + 0.025 * (q % 2)) * k
            m.pieces.append(dict(v=[b - s * pr * 0.56, b + s * pr * 0.56, b + d * 0.035 * k + pn * hh, b + d * 0.05 * k - pn * 0.03 * k], f=[[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]], col=BASE, bone=h, mat='skin', fuse=None, thr=60, tint=0.0, vc=[ROOT, ROOT, TIP, TOP]))
        for q in range((6, 5, 4)[i]):                                         # spore vents behind the ears: a raised dark rim, a little light down inside
            az = 112 + 136 * ((q * 0.618 + 0.05) % 1); el = -14 + 50 * ((q * 0.371 + 0.2) % 1); p, n = H.at(az, el, -0.004 * k); r0 = (0.020 + 0.008 * (q % 3)) * k
            if i == 0 and torn(p) < 1.6:
                p, n = H.at(az + (46 if az > PATCH[0] else -46), el, -0.004 * k)
            m.shade(m.lathe([(r0 * 2.4, -0.006), (r0 * 1.45, r0 * 0.75), (r0 * 1.0, r0 * 0.62), (r0 * 0.8, -r0 * 0.1)], BASE, h, base=p, axis=n, n=6, thr=180, mat='skin'), lambda v, p=p, r0=r0, a=mix(skinc(p), ROOT, 0.3), b=ROOT: mix(b, a, smooth(1.3 * r0, 2.3 * r0, (v - p).length)))
            flare(m.lathe([(r0 * 0.9, r0 * 0.05), (0, r0 * 0.12)], FLK, 'f%d' % i, base=p, axis=n, n=7, thr=180, mat='flare'), lambda v, p=p, r0=r0: mix((0.95, 0.42, 0.08), (0.30, 0.04, 0.02), smooth(0.2 * r0, 0.85 * r0, (v - p).length)))
        if i == 0:                                                           # where he burst, some time ago, and was put back on the shelf
            for q in range(11):
                a = math.tau * q / 11; at = lambda e, o, a=a: H.at(PATCH[0] + 23 * e * math.cos(a), PATCH[1] + 19 * e * math.sin(a), o)[0]; a2 = 0.26; b0 = H.at(PATCH[0] + 23 * math.cos(a - a2), PATCH[1] + 19 * math.sin(a - a2), 0.012)[0]; b1 = H.at(PATCH[0] + 23 * math.cos(a + a2), PATCH[1] + 19 * math.sin(a + a2), 0.012)[0]; tp = at(1.22 + 0.16 * (q % 2), 0.085 + 0.03 * ((q * 2) % 3)); un = at(1.25, 0.0)
                m.pieces.append(dict(v=[b0, b1, tp, un], f=[[0, 1, 2], [1, 0, 3], [1, 3, 2], [3, 0, 2]], col=BASE, bone=h, mat='skin9', fuse=None, thr=50, tint=0.0, vc=[ROOT, ROOT, LITE, TOP]))
            m.paint(H.at(PATCH[0], PATCH[1], -0.04)[0], (0.20, 0.13, 0.16), (C('#2e2010'), g), 1.0, hard=0.75)
            for q in range(9):
                a = q * 2.4; e = 0.62 * math.sqrt((q + 0.4) / 9); p, n = H.at(PATCH[0] + 23 * e * math.cos(a), PATCH[1] + 19 * e * math.sin(a), -0.085); m.ball(p, 0.030 + 0.010 * (q % 3), (C('#8a8a34'), C('#5c6a28'), C('#b89a44'))[q % 3], h, mat='skin', sub=1)
            for q in range(5):                                                # and leaked
                p, n = H.at(PATCH[0] - 12 + 7 * q, PATCH[1] - 27 - 5 * (q % 3), 0.012); m.ball(p, 0.013 + 0.005 * (q % 2), C('#8a8a34'), h, mat='skin', sub=1)
            p, n = H.at(-122, 26, 0.060); SMx = basis(n, V((0, 0, 1)).cross(n)) @ _rotm((0, 0, -9)); m.slab(p, (0.25, 0.15, 0.016), C('#ffd23c'), h, rot=SMx, bevel=0.01, sub=0, mat='paper'); m.text('AS IS', p + SMx @ V((0, 0, 0.011)), SMx, 0.062, C('#b81c34'), h, mat='paper', font_w=2.6)
        # neck and ruff
        nb = V((nf.x * 1.1, nf.y, 0.90)); cw = (lambda p: {'chest': 1.0}) if i < 2 else None; nr = (0.21, 0.165, 0.115)[i]
        if i < 2:
            q = m.tube([nb, nf + V((0, 0, 0.06)), NK[i] + V((0, 0, 0.10)) * k], [nr * 1.25, nr, nr * 1.1], PUFD, 'chest', fuse='n', mat='skin', n=10); m.skin(q, chain([(nb, 'chest'), (nf, 'chest'), (NK[i], h)]))
        else:
            SP = [nb, nf + V((0, 0, 0.16)), V((0.09, 0.38, 1.42)), V((0.09, 0.50, 1.80)), NK[i] + V((0, 0, 0.07))]; WN = chain([(nb, 'chest'), (nf + V((0, 0, 0.1)), 'n2a'), (V((0.09, 0.45, 1.56)), 'n2b'), (NK[2], 'h2')])
            def spn(t):
                x = max(0.0, min(0.9999, t)) * 4; j = int(x); f = x - j; q0, q1, q2, q3 = SP[max(0, j - 1)], SP[j], SP[j + 1], SP[min(4, j + 2)]; return 0.5 * ((2 * q1) + (q2 - q0) * f + (2 * q0 - 5 * q1 + 4 * q2 - q3) * f * f + (3 * q1 - q0 - 3 * q2 + q3) * f ** 3)
            def onst(a, t, r):
                tn_ = (spn(t + 0.02) - spn(t - 0.02)).normalized(); x = V((1, 0, 0)); x = (x - tn_ * x.dot(tn_)).normalized(); y = tn_.cross(x); return spn(t) + x * (r * math.sin(a)) - y * (r * math.cos(a))
            fib = lambda a, t: math.sin(6 * a + 1.6 * math.sin(4.2 * t + a) + 2 * t)      # the fibres of a stalk, running up it and never quite straight
            rst = lambda t: lerps([(0, .310), (.16, .285), (.32, .225), (.50, .165), (.70, .112), (.90, .108), (1, .135)], t)
            q = m.sheet(lambda u, v: onst(u * math.tau, v, rst(v) * (1 + 0.15 * fib(u * math.tau, v))), 24, 12, 0.004, lambda u, v: mix(mix(mix(C('#3c1f52'), C('#8c6cc0'), smooth(0.05, 0.45, v)), C('#efe2ff'), smooth(0.38, 0.85, v)), C('#3a2050'), (0.80 - 0.25 * v) * smooth(0.30, -0.8, fib(u * math.tau, v))), mat='skin', bone='n2a', closed=True)
            AXN = [spn(j / 24) for j in range(25)]; q['f'] = [f for f in q['f'] if (lambda c, n: n.dot(c - min(AXN, key=lambda s_: (s_ - c).length)) > 0)(sum((q['v'][j] for j in f), V((0, 0, 0))) / 4, (q['v'][f[2]] - q['v'][f[0]]).cross(q['v'][f[3]] - q['v'][f[1]]))]; m.skin(q, WN)
            T1 = 0.70                                                         # the ring its cap left a third of the way down, torn and hanging
            def ann(u, v):
                a = u * math.tau; jag = 0.5 + 0.5 * math.sin(a * 5 + 1.3) * math.sin(a * 3 + 0.4); tn_ = (spn(T1 + 0.02) - spn(T1 - 0.02)).normalized(); return onst(a, T1, rst(T1) * 0.9 + 0.150 * v ** 0.8 + 0.012 * math.sin(7 * a) * v) - tn_ * ((0.060 + 0.075 * jag) * v ** 1.6 - 0.020)
            m.skin(m.sheet(ann, 22, 3, 0.012, lambda u, v: mix(C('#6a4e8c'), C('#f2e6ff'), smooth(0.1, 0.8, v)) if v < 0.99 else C('#5a3a5e'), mat='skin', bone='n2b', closed=True), WN)
            for a0_, t0_, wd, ln_ in ((2.5, 0.63, 0.75, 0.20), (3.9, 0.66, 0.60, 0.15), (0.9, 0.60, 0.65, 0.17)):      # strips that tore off with it and curl down the stalk
                m.skin(m.sheet(lambda u, v, a0_=a0_, t0_=t0_, wd=wd, ln_=ln_: onst(a0_ + (u - 0.5) * wd * (1 - 0.75 * v), t0_ - ln_ * v * (1 - 0.35 * v), rst(t0_ - ln_ * v) + 0.004 + 0.115 * v ** 2), 1, 3, 0.010, lambda u, v: mix(C('#b49ad8'), C('#f6ecff'), v), mat='skin', bone='n2b'), WN)
            def volva(u, v):                                                  # and the bag it broke out of at the bottom
                a = u * math.tau; j_ = abs(math.sin(a * 3.5 + 0.5)) ** 0.7; c_ = V((nf.x, nf.y + 0.03, 1.02)); r_ = 0.325 + 0.055 * v + 0.020 * math.sin(a * 7) * v; return c_ + V((r_ * math.sin(a), -r_ * math.cos(a), 0.02 + (0.10 + 0.15 * j_) * v))
            m.sheet(volva, 21, 1, 0.022, lambda u, v: mix(C('#a8927c'), C('#f2e2c4'), v) if v < 0.99 else C('#8a6248'), mat='skin', bone='chest', closed=True)
        if i < 2:
          m.shade(q, lambda p, a=mix(SHADE_, PUFD, 0.35), b=mix(BASE, PUF, 0.25): mix(a, b, smooth(0.15, 0.6, 0.5 + 0.5 * math.sin(p.z * 44))))
        ax = (up * 0.45 + V((0, 0, 1))).normalized(); rc = NK[i] - V((0, 0, 0.030)) * k; RM = basis(ax, V((1, 0, 0))); N = (11, 9, 8)[i]; r0, r1 = nr * 0.86, nr * 1.02 + (0.23, 0.185, 0.165)[i]
        ruff_(rc, RM, N, r0, r1, 0.054 * k, 0.05 * k, h, lambda q, M0=MO[i], k=k: 0.72 * smooth(0.50, 0.20, (q - M0).length / k ** 0.6))
    m.share['n'] = 300; m.voxel['n'] = 0.026

    # ---- one gown for the three of them
    SKW = lambda p: quad(p, 'sk', 0.40, 0.80, 'body', (0, 0.02, 0)) if p.z < 0.74 else {'chest': smooth(0.74, 0.96, p.z), 'body': 1 - smooth(0.74, 0.96, p.z)}
    GROW = (0, .10, .20, .32, .44, .56, .67, .765, .770, .850, .855, .93, 1.0); TEAR = ((-38, 10, 0.20), (56, 8, 0.15), (150, 12, 0.22), (-118, 9, 0.17), (-168, 6, 0.12))
    def fold(a, n, w=0.0):                                                    # 1 on a ridge, 0 down in a valley; folds of uneven width
        x = (n * (a + 0.20 * math.sin(2 * a + 0.7 + w) + 0.10 * math.sin(3 * a + 2 * w)) / math.tau) % 1.0; return 1 - smooth(0.30, 1.0, abs(2 * x - 1))
    def gown_(a, v, o=0.0):
        z = 1.06 - 1.03 * v; r = 0.33 + 0.20 * smooth(0, 0.22, v) + 0.38 * v ** 1.5 + o; fo = smooth(0.18, 0.85, v); dg_ = math.degrees(a)
        r += fo * (0.150 * (0.75 + 0.25 * math.sin(2 * a + 1)) * (fold(a, 9) - 0.62) + 0.025 * math.sin(5 * a + 1))
        for az, w, h_ in TEAR:
            z += h_ * max(0.0, 1 - abs((dg_ - az + 180) % 360 - 180) / w) * smooth(0.80, 1.0, v)
        return V((r * 1.14 * math.sin(a), 0.02 - r * math.cos(a), z))
    gown = lambda u, v: gown_(u * math.tau, GROW[round(v * 12)])
    WINE = C('#2c0418'); MOLD = C('#6c7440'); WET = C('#2a1a1c')
    def gownc(u, v):
        a = u * math.tau; v = GROW[round(v * 12)]; p = gown_(a, v); f = fold(a, 9); c = mix(mix(ROBE, WINE, 0.96 * smooth(0.78, 0.05, f) * smooth(0.12, 0.45, v)), ROBEL, 0.75 * smooth(0.72, 1.0, f) * smooth(0.2, 0.6, v))
        band = 0.768 < v < 0.852 and nz(p, 3.1, 4) < 0.27                    # what is left of the gold braid
        if band:
            c = mix(GOLDC, C('#8a4c10'), 0.85 * smooth(0.6, 0.0, f))
        m_ = smooth(-0.02, 0.22, nz(p, 4.3, 21)) * smooth(0.62, 0.84, v); c = mix(c, MOLD, (0.55 if band else 0.90) * m_)
        return mix(c, WET, 0.75 * smooth(0.88, 1.0, v + 0.05 * nz(p, 6, 2)))
    out_ = lambda c, n: n.x * c.x + n.y * c.y > 0
    m.skin(oneside(m.sheet(gown, 63, 12, 0.03, gownc, mat='cloth', bone='body', closed=True), lambda c, n: out_(c, n) and c.z < 0.80 or c.z < 0.13), SKW)
    COW = lambda p: quad(p, 'co', 0.42, 0.70, 'chest')
    CROW = (-.02, 0, .16, .36, .60, .82, .930, .935, 1.0)
    def cotta_(a, v, o=0.0):
        f = fold(a, 11, 2.0); z = 1.13 - 0.50 * max(v, 0) + (0.05 if v < 0 else 0) - 0.050 * abs(math.sin(a * 5.5 + 0.4)) * smooth(0.75, 1.0, v); r = 0.33 + 0.24 * smooth(0, 0.35, v) + 0.18 * v + 0.115 * (f - 0.6) * smooth(0.25, 1, v) + o - (0.22 if v < 0 else 0)
        return V((r * 1.14 * math.sin(a), 0.01 - r * math.cos(a), z + 0.4 * o))
    cotta = lambda u, v: cotta_(u * math.tau, CROW[round(v * 8)])
    def cottac(u, v):
        a = u * math.tau; v = CROW[round(v * 8)]; p = cotta_(a, v); f = fold(a, 11, 2.0); c = mix(mix(COTTA, C('#ffeccb'), 0.6), C('#947684'), 0.72 * smooth(0.60, 0.0, f) * smooth(0.2, 0.6, v)); c = mix(c, C('#fffaea'), 0.7 * smooth(0.80, 1.0, f) * smooth(0.3, 0.7, v))
        bk = smooth(0.25, -0.35, math.cos(a)); c = mix(c, C('#a8923a'), 0.85 * smooth(-0.04, 0.14, nz(p, 3.6, 13)) * (0.25 + 0.75 * bk)); c = mix(c, C('#5e6a34'), 0.85 * smooth(0.16, 0.28, nz(p, 3.6, 13)) * bk)      # spores have come down on his back for years
        c = mix(c, (1.0, 0.52, 0.20), 0.62 * max(smooth(0.85, 0.35, (p - MO[0]).length), smooth(0.70, 0.28, (p - MO[1]).length)))                 # and the light of the hymn on his chest
        return mix(GOLDC, C('#8a4c10'), 0.7 * smooth(0.5, 0.0, f)) if v > 0.932 else c
    m.skin(oneside(m.sheet(cotta, 66, 8, 0.02, cottac, mat='cloth9', bone='chest', closed=True), lambda c, n: out_(c, n) or n.z > 0 and c.z > 1.0), COW)
    # nobody took the sticker off
    for q in range(1):
        SR = (.40, .425, .43, .60, .77, .775, .80); SA = lambda u: rad(180 + 47 * (2 * u - 1)); sp = lambda u, v, o=0.030: cotta_(SA(u), SR[round(v * 6)] - 0.03 * (2 * u - 1), o); YEL = C('#ffcf2e'); RED = C('#c8102c')
        m.skin(oneside(m.sheet(sp, 16, 6, 0.012, lambda u, v: YEL if 0.03 < u < 0.97 and 0.25 < v < 0.75 else RED, mat='paper', bone='chest'), out_), COW)
        for i, ch in enumerate('CLEARANCE'):
            u = 0.5 + (i - 4) * 0.104; e = 0.02; c0, c1 = cotta_(SA(u), 0.45 - 0.03 * (2 * u - 1), 0.046), cotta_(SA(u), 0.75 - 0.03 * (2 * u - 1), 0.046); X_ = (cotta_(SA(u + e), 0.6, 0.046) - cotta_(SA(u - e), 0.6, 0.046)).normalized(); U_ = (c0 - c1); U_ = (U_ - X_ * U_.dot(X_)).normalized()
            m.skin(m.text(ch, cotta_(SA(u), 0.6 - 0.03 * (2 * u - 1), 0.046), Matrix((X_, U_, X_.cross(U_))).transposed(), 0.150, RED, 'chest', mat='paper', font_w=3.2), COW)
    for az, v, h_, s_, c_ in ((118, 0.62, 0.17, 0.085, '#c4a6ee'), (128, 0.86, 0.10, 0.055, '#d89a4c'), (-124, 0.55, 0.14, 0.075, '#d89a4c'), (-112, 0.80, 0.19, 0.095, '#e8a0a8'), (206, 0.22, 0.12, 0.060, '#c4a6ee')):      # and it has taken root
        p = cotta_(rad(az), v, 0.0); shroomlet(m, p, (dirz(az) * 0.8 + V((0, 0, 1))).normalized(), h_, s_, C(c_), C('#f2e4c4'), 'chest'); [m.skin(q, lambda _, w=COW(p): w) for q in m.pieces[-2:]]
    for sx in (1, -1):                                                        # the stole: it says what it says
        def st(u, v, sx=sx):
            x = sx * (0.30 - 0.155 * smooth(0, 0.35, v)) + (u - 0.5) * 0.225; z = 1.12 - 0.76 * v - 0.05 * (1 - abs(2 * u - 1)) * smooth(0.9, 1, v); r = 0.36 + 0.24 * smooth(0, 0.3, v) + 0.25 * v; return V((x, -math.sqrt(max(0.01, (r + 0.085) ** 2 - (x / 1.14) ** 2)) + 0.01, z))
        m.sheet(st, 2, 9, 0.018, lambda u, v: GOLDC if v > 0.93 else mix(STOLE, dark(STOLE, 0.6), 0.5 * v), mat='cloth', bone='stole', w=lambda u, v, st=st: (lambda k, c: {**{b: x * (1 - k) for b, x in c.items()}, 'stole': k})(smooth(0.35, 0.75, v), COW(st(u, v))))
        for k in range(5):
            b = st(k / 4, 1.0); m.rope([b, b + V((0, -0.01, -0.06))], [0.014, 0.018], GOLDC, w='stole', mat='cloth', n=4, sub=1)
        for q, ch in enumerate('OFF' if sx > 0 else '50%'):                   # a cross would have cost extra
            c = st(0.5, 0.36 + 0.158 * q); d = (st(0.5, 0.38 + 0.158 * q) - st(0.5, 0.34 + 0.158 * q)).normalized(); X = V((1, 0, 0)); nn = (-d).cross(-X).normalized(); nn = nn if nn.y < 0 else -nn
            m.skin(m.text(ch, c + nn * 0.018, basis(nn, X), 0.115, C('#ffd24a'), 'stole', mat='cloth', font_w=3.4), lambda p, v=0.36 + 0.158 * q, c=c: (lambda k, w: {**{b: x * (1 - k) for b, x in w.items()}, 'stole': k})(smooth(0.35, 0.75, v), COW(c)))
    # roots under the hem, and four who are too young for the choir
    for nm, az in RTS.items():
        for q in range(3):
            a = rad(az + 23 * (q - 1)); d = V((math.sin(a) * 1.10, -math.cos(a), 0)); s = V((d.y, -d.x, 0)) * 0.12 * (q - 1 or 0.5); L = (1.16, 1.26, 1.12)[q]
            pc = m.rope([d * 0.50 + V((0, 0, 0.20)), d * 0.76 + s * 0.3 + V((0, 0, 0.17)), d * 0.98 + s + V((0, 0, 0.055)), d * L + s * 0.4 + V((0, 0, 0.018))], [0.085, 0.072, 0.050, 0.012], PUFD, w=nm, mat='skin', n=6, sub=2); m.shade(pc, lambda p: mix(C('#3c2030'), mix(C('#8a5a5c'), C('#c79a80'), 0.5 + 0.5 * math.sin(p.z * 90)), smooth(0.01, 0.14, p.z)))
    for i, (az, r, s) in enumerate(BABY):
        b = m.bones['b%d' % i][0]; d = dirz(az); sd = V((-d.y, d.x, 0)); nm = 'b%d' % i; c = b + V((0, 0, s * 0.92))
        L = PAL[(1, 2, 0)[i]]; CK = [c + (d + sd * sx * 0.72 + V((0, 0, 0.16))).normalized() * s for sx in (1, -1)]
        def chick(p, b=b, s=s, L=(L[0], L[1], L[2], (L[3], L[3], C('#8a7a30'))[i], (L[4], L[4], C('#b07a2c'))[i]), CK=CK):
            z = (p.z - b.z) / s; a = mix(mix(mix(L[2], L[3], 0.6), mix(L[0], L[1], smooth(0.7, 1.4, z)), smooth(0.05, 0.75, z)), L[4], 0.75 * smooth(1.60, 1.95, z + 0.12 * nz(p, 14))); return mix(a, C('#f2604e'), 0.70 * smooth(0.50 * s, 0.12 * s, min((p - q).length for q in CK)))
        m.shade(m.lathe([(0.30 * s, 0.0), (0.62 * s, 0.14 * s), (0.90 * s, 0.44 * s), (1.03 * s, 0.84 * s), (0.99 * s, 1.20 * s), (0.80 * s, 1.56 * s), (0.50 * s, 1.80 * s), (0.17 * s, 1.93 * s), (0, 1.95 * s)], PUF, nm, base=b, n=14, thr=180, mat='skin'), chick)
        for q in range(3):                                                    # three hairs, combed for the occasion
            t0 = b + V((0, 0, 1.90 * s)); m.rope([t0, t0 + V((0, 0, 0.16 * s)) + sd * (q - 1) * 0.05 * s, t0 + V((0, 0, 0.24 * s)) + sd * (q - 1) * 0.22 * s - d * 0.05 * s], [0.05 * s, 0.035 * s, 0.008 * s], L[6], w=nm, mat='skin', n=4, sub=1)
        n = (d + V((0, 0, 0.26))).normalized(); M = basis(n, sd); mo_ = c + n * s * 1.0 - V((0, 0, 0.10 * s))      # wide open: a fat lip, a red throat, a small light, a beak above and below
        lp_ = m.torus(mo_, 0.34 * s, 0.085 * s, C('#e8543c'), nm, rot=M, mat='skin', n=12, m=5); m.shade(lp_, lambda p, o=mo_, s=s: mix((0.80, 0.16, 0.06), C('#f07a58'), smooth(0.28 * s, 0.38 * s, (p - o).length)))
        flare(m.lathe([(0.33 * s, 0.025 * s), (0.23 * s, 0.0), (0.11 * s, 0.004 * s), (0, 0.008 * s)], FLK, nm, base=mo_, axis=n, n=10, thr=180, mat='flare'), lambda p, o=mo_, s=s: mix((1.0, 0.66, 0.14), (0.13, 0.008, 0.016), smooth(0.02 * s, 0.24 * s, (p - o).length)))
        for z_, L_ in ((1, 0.42), (-1, 0.30)):
            q = mo_ + M @ V((0, 0.36 * z_ * s, -0.02 * s)); m.cone(q, q + M @ V((0, 0.10 * z_ * s, L_ * s)), 0.17 * s, 0.0, C('#f0a020'), nm, n=6, mat='skin', thr=100)
        for sx in (1, -1):                                                    # eyes screwed shut with the effort
            e = c + (d + sd * sx * 0.46 + V((0, 0, 0.80))).normalized() * s * 1.015; m.rope([e - sd * 0.16 * s - V((0, 0, 0.03 * s)), e + V((0, 0, 0.085 * s)) + d * 0.02 * s, e + sd * 0.16 * s - V((0, 0, 0.03 * s))], [0.030 * s, 0.056 * s, 0.030 * s], DARK, w=nm, mat='skin', n=5, sub=2)
        ruff_(b + V((0, 0, 0.15 * s)), Matrix.Identity(3), 7, 0.45 * s, 1.06 * s, 0.13 * s, 0.03 * s, nm, ns=4, th=0.09 * s, ROWS=((0.0, 1), (0.96, 1), (0.96, -1), (0.0, -1)))
    # ---- arms: one keeps the book, one keeps the time
    for sx, nm in ((1, 'L'), (-1, 'R')):
        a = 'arm' + nm; f = 'fore' + nm; e = EL[sx]; w = WR[sx]; ax = (w - e).normalized(); PATH = [SH[sx] + V((-sx * 0.10, 0, -0.02)), SH[sx].lerp(e, 0.5) + V((0, 0, 0.03)), e, e.lerp(w, 0.45), e.lerp(w, 0.82)]
        SX = basis(ax, V((0, 0, -1))); AX2 = (e - SH[sx]).normalized(); SX2 = basis(AX2, V((0, 0, -1)))
        def slv(u, v, PATH=PATH, SX=SX, SX2=SX2):                            # bell sleeves, long underneath
            x = v * 4; i = min(3, int(x)); c = PATH[i].lerp(PATH[i + 1], x - i); r = lerps([(0, .17), (1, .16), (2, .175), (3, .19), (4, .25)], x); M = SX2 if v < 0.4 else SX; an = u * math.tau; low = max(0.0, math.cos(an)); r += 0.016 * math.sin(an * 4 + 0.6) * v
            return c + M @ V((math.cos(an) * r * (1 + 0.75 * low * smooth(0.5, 1, v)), math.sin(an) * r, 0))
        W = lambda u, v, a=a, f=f, nm=nm: (lambda k, q: {a: 1 - k, f: k * (1 - q), 'slv' + nm: k * q})(smooth(0.35, 0.62, v), smooth(0.62, 1.0, v) * max(0.0, math.cos(u * math.tau)))
        m.sheet(slv, 24, 6, 0.02, lambda u, v: mix(C('#fff0d2'), C('#a8848c'), 0.55 * smooth(0.2, -0.9, math.sin(u * math.tau * 4 + 0.6)) + 0.25 * (v < 0.9)) if v > 0.80 else mix(ROBE, ROBEL if math.sin(u * math.tau * 4 + 0.6) > 0 else ROBED, 0.45 * v + 0.1), mat='cloth9', bone=a, closed=True, w=W)
        HM = 24; hv, hw_ = [], []                                             # the hem, rolled and stitched down
        for q in range(HM):
            u_ = q / HM; c_ = slv(u_, 1.0); o_ = (c_ - PATH[4]).normalized(); d_ = (c_ - slv(u_, 0.9)).normalized()
            for x_, y_ in ((-1, 0), (0, 1), (1, 0), (0, -1)):
                hv.append(c_ + o_ * 0.021 * x_ + d_ * 0.021 * y_); hw_.append(W(u_, 1.0))
        hf = [[q * 4 + b, q * 4 + (b + 1) % 4, ((q + 1) % HM) * 4 + (b + 1) % 4, ((q + 1) % HM) * 4 + b] for q in range(HM) for b in range(4)]; f0 = hf[1]; hf = hf if (hv[f0[1]] - hv[f0[0]]).cross(hv[f0[3]] - hv[f0[0]]).dot(hv[2] - hv[0]) > 0 else [f_[::-1] for f_ in hf]
        m.pieces.append(dict(v=hv, f=hf, col=COTTA, bone=f, mat='cloth9', fuse=None, thr=180, tint=0.0, w=hw_, vc=[C('#e8cfae'), C('#fff8e2'), C('#fffaea'), C('#d8b898')] * HM))
        h = [m.tube([e.lerp(w, 0.3), e.lerp(w, 0.7), w], [0.085, 0.075, 0.062], PUFD, f, fuse='g' + nm, mat='skin'), m.ell(w + ax * 0.05, (0.088, 0.088, 0.080), PUF, 'hand' + nm, fuse='g' + nm, mat='skin')]
        if sx > 0:                                                           # fingers under the book
            for j in range(3):
                b = w + V((-0.03 - 0.07 * j, -0.05, -0.015)); h.append(m.tube([b, b + V((-0.03, -0.09, -0.02)), b + V((-0.05, -0.17, 0.05))], [0.036, 0.034, 0.024], PUF, 'handL', fuse='gL', mat='skin', n=6, sub=2))
        else:
            for j in range(4):
                b = w + V((-0.055 + 0.038 * j, -0.10, 0.03 - 0.01 * j)); d = V((-0.05 + 0.03 * j, -0.10, 0.10 if j else 0.13)); h.append(m.tube([b, b + d * 0.6, b + d * 0.9 + V((0, -0.05, -0.05 if j < 2 else 0.05))], [0.034, 0.032, 0.022], PUF, 'handR', fuse='gR', mat='skin', n=6, sub=2))
        m.shade(h, lambda p, w=w: mix(PUFD, PUF, smooth(0.16, 0.02, (p - w).length))); m.share['g' + nm] = 410; m.voxel['g' + nm] = 0.014
    b0 = WR[-1] + V((0.0, -0.13, 0.06)); bd = V((0.16, -0.42, 0.80)).normalized()      # the baton is a candle, and candles are extra
    m.lathe([(0, -0.10), (0.022, -0.10), (0.032, -0.06), (0.026, 0.0), (0.024, 0.40), (0.030, 0.42), (0, 0.415)], PAPER, 'handR', base=b0, axis=bd, n=7, thr=60, mat='paper'); m.lathe([(0.026, 0.06), (0.052, 0.10), (0.050, 0.115), (0.026, 0.12)], GOLDC, 'handR', base=b0, axis=bd, n=8, thr=50, mat='paper')
    m.bone('wick', b0 + bd * 0.42, 'handR'); m.lathe([(0, 0.0), (0.036, 0.035), (0.040, 0.07), (0.020, 0.13), (0, 0.20)], GLOW, 'wick', base=b0 + bd * 0.42, axis=(bd + V((0, 0, 1))).normalized(), n=7, thr=180, mat='glow')
    # the hymnal
    BC = WR[1] + V((-0.13, -0.17, 0.09)); BM = basis(V((0.22, -0.34, 0.92)), V((1, 0.12, 0)))
    for sx in (1, -1):
        def pg(u, v, sx=sx, o=0.0):
            return BC + BM @ V((sx * 0.29 * u, 0.40 * (v - 0.5), 0.050 * math.sin(min(1, u * 1.15) * math.pi) * (1 - 0.35 * u) + 0.075 * u + o))
        m.sheet(lambda u, v, pg=pg, sx=sx: pg(u if sx > 0 else 1 - u, v), 5, 2, 0.030, lambda u, v: mix(PAPER, C('#d8b98a'), 0.6 * (abs(v - 0.5) > 0.45)), mat='paper', bone='book')
        m.slab(BC + BM @ V((sx * 0.155, 0, 0.005)), (0.33, 0.46, 0.026), STOLE, 'book', rot=BM @ _rotm((0, -sx * 14, 0)), bevel=0.012, sub=0, mat='paper')
        for ln in range(4):                                                   # one stave a page is plenty
            m.rope([pg(uu, 0.24 + 0.055 * ln, sx, 0.021) for uu in (0.12, 0.5, 0.9)], 0.0042, INK, w='book', mat='paper', n=3, sub=2)
        for q, (uu, vv) in enumerate(((0.24, 0.30), (0.44, 0.38), (0.62, 0.27), (0.80, 0.41))):
            p = pg(uu, vv, sx, 0.024); m.ball(p, (0.020, 0.015, 0.006), INK, 'book', rot=BM, mat='paper', sub=1); m.box(p + BM @ V((0.017, 0.05, 0.002)), (0.007, 0.10, 0.006), INK, 'book', rot=BM, mat='paper')
        T = BM @ _rotm((0, -sx * 10, 0)); p = pg(0.52, 0.80, sx, 0.036); m.text('NO RETURN' if sx < 0 else 'No. 3', p, T, 0.031 if sx < 0 else 0.055, C('#b81c34'), 'book', mat='paper', font_w=2.2)
    # 3 FOR 1
    TC = m.bones['tag'][0]; TM = basis(V((-0.72, -0.62, 0.25)), V((0.62, -0.72, 0))); tc = TC + V((-0.05, -0.06, -0.12)); m.rope([TC + V((0.03, 0.07, 0.10)), tc + TM @ V((0, 0.13, 0.0))], 0.010, GOLDC, w='tag', mat='paper', n=4, sub=1)
    m.slab(tc, (0.32, 0.25, 0.022), C('#ffd23c'), 'tag', rot=TM, bevel=0.012, sub=0.11, wear=PAPER, mat='paper'); m.text('3 FOR 1', tc + TM @ V((0, -0.02, 0.014)), TM, 0.054, C('#c0142c'), 'tag', mat='paper', font_w=2.8)
    # ---- the hymn itself: one big note a voice, and a ring of them round the hem, below the faces, when they let go
    def note(p, s, T, nm, beam, n=11):
        p = V(p); y = 0.21 * s; hd = lambda q: m.lathe([(0, -0.024), (0.040, -0.016), (0.052, 0.0), (0.040, 0.016), (0, 0.024)], GLOW, nm, base=q, axis=T @ V((0, 1, 0)), rot=None, n=n, thr=180, mat='glow', scale=(s, s, s))
        hd(p); m.box(p + T @ V((0.043 * s, 0, y / 2)), (0.018 * s, 0.016 * s, y), GLOW, nm, rot=T, mat='glow')
        if beam:
            q = p + T @ V((0.15 * s, 0, 0.02 * s)); hd(q); m.box(q + T @ V((0.043 * s, 0, y / 2)), (0.018 * s, 0.016 * s, y), GLOW, nm, rot=T, mat='glow'); m.box(p + T @ V((0.118 * s, 0, y + 0.01 * s)), (0.168 * s, 0.022 * s, 0.040 * s), GLOW, nm, rot=T @ _rotm((0, -8, 0)), mat='glow')
        else:
            m.box(p + T @ V((0.078 * s, 0, y - 0.030 * s)), (0.085 * s, 0.018 * s, 0.028 * s), GLOW, nm, rot=T @ _rotm((0, 38, 0)), mat='glow')
    for i in range(3):
        note(MO[i], (1.45, 1.30, 1.15)[i], _rotm((0, 0, YAW[i])), 'n%d' % i, i != 1)
    for k, nm in enumerate(('spA', 'spB', 'spC')):
        for i in range(3):
            a = rad(80 + 25 * (3 * i + k)); r_ = 1.72 + 0.10 * math.sin(i * 2.1 + k); note((r_ * math.sin(a), -r_ * math.cos(a), 0.55 + 0.34 * ((i * 2 + k) % 3)), 1.15 + 0.15 * ((i + k) % 3), _rotm((0, 0, math.degrees(a))), nm, (i + k) % 2, n=9)

    # one more note, for the end: it falls out of the soprano and goes out on the floor
    note((0.42, -1.25, 0.05), 1.25, _rotm((0, 0, 0)), 'nt', True)
    for pc in m.pieces:                                                       # every light of theirs is hot at the foot and red at the tip
        if pc['mat'] == 'glow':
            zs = [v.z for v in pc['v']]; wick = pc['bone'] == 'wick'; hot, cold = ((1.0, 0.58, 0.12), (0.86, 0.12, 0.01)) if wick else ((1.0, 0.50, 0.055), (0.82, 0.20, 0.02)); pc['mat'] = 'flare'; pc['col'] = FLK
            flare(pc, lambda p, a=min(zs), b=max(zs), hot=hot, cold=cold: mix(hot, cold, smooth(0.0, 1.0, (p.z - a) / max(1e-6, b - a))))

    for pc in m.pieces:
        if pc['mat'] == 'mushroom_cap':
            pc['mat'] = 'skin'
    # ---- animation. sing(i, o): head i opens by o (-1 shut .. 0 as built .. 1 full voice) and its light comes up with it.
    # look(o): how wide the bass and the soprano have their eyes open (0 = as built)
    def about(i, d, t1=0.0, t2=0.0):                                         # a nod in the direction this head faces, as an euler pose; d > 0 is down
        Z = _rotm((0, 0, YAW[i])); return tuple(math.degrees(x) for x in (Z @ _rotm((d, 0, 0)) @ Z.transposed() @ _rotm((0, t1, t2))).to_euler('XYZ'))
    def sing(i, o, tilt=(0, 0, 0), ember=0.30):                              # ember: how far up the light is when he says nothing
        L_ = max(0.0, min(1.12, ember + 0.62 * o)) if o > 0 else max(0.0, ember + 0.25 * o); gl = THR[i][1] * THR[i][2] * 0.40 * L_; k = max(0.0, o); s = min(0.0, o); f = _rotm((0, 0, YAW[i])) @ V((0, -1, 0))
        return {'h%d' % i: P(rot=about(i, tilt[0] - 3 * k, tilt[1], tilt[2]), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 + 0.03 * k)), 'j%d' % i: P(rot=about(i, 13 * k + 26 * s)), 'g%d' % i: P(loc=tuple(gl), s=max(0.05, 0.62 + 0.56 * L_)), 't%d' % i: P(rot=about(i, 5 * k), loc=tuple(f * 0.03 * k)), 'p%d' % i: P(s=max(0.1, 1 + 0.35 * k + 0.35 * s)), 'f%d' % i: P(s=1 + 0.012 * k), 'e%d' % i: P(loc=(0, 0, 0.012 * k))}
    def look(o, blink=0.0):
        return {**{'l0' + s: P(rot=about(0, -20 * o + 78 * blink)) for s in 'LR'}, **{'y0' + s: P(s=1 + 0.22 * max(0, o)) for s in 'LR'}, **{'y2' + s: P(s=(1 + 0.16 * max(0, o), 1 + 0.16 * max(0, o), (1 + 0.16 * max(0, o)) * (1 - 0.8 * blink))) for s in 'LR'}}
    def puff(x):                                                              # 0 nothing yet .. 1 blown away
        return {'pf0': P(loc=(0.10 * x, 0.06 * x, 0.34 * x ** 0.7), rot=(0, 0, 70 * x), s=(max(0.001, (0.25 + 1.25 * x) * smooth(0, 0.08, x) * (1 - smooth(0.55, 1.0, x))),) * 2 + (max(0.001, (0.35 + 0.95 * x) * smooth(0, 0.08, x) * (1 - smooth(0.55, 1.0, x))),))}
    def cloth(amp, f=1, out=0.0):
        return lambda t: {**{'sk' + nm: P(rot=lift(az, out + amp * sn(t * f, 0.2 + 0.25 * i), amp * 0.6 * sn(t * f, 0.25 * i))) for i, (nm, az) in enumerate(BR)}, **{'co' + nm: P(rot=lift(az, out * 0.9 + amp * 0.8 * sn(t * f, 0.1 + 0.25 * i))) for i, (nm, az) in enumerate(BR)}, 'stole': P(rot=(-amp * 0.5 * sn(t * f, 0.1) - out * 0.12, amp * 0.5 * sn(t * f), 0)), 'tag': P(rot=(3 * amp * sn(t * f, 0.0), 2.4 * amp * sn(t * f, 0.3), 0))}
    FROM = (V((-1.60, 0.34, 1.62)), V((1.62, 0.36, 1.56)), V((-0.78, 0.66, 2.70))); OUT = (V((-0.34, 0.16, 0.92)), V((0.34, 0.16, 0.84)), V((-0.34, 0.12, 0.62)))      # each voice's note comes up beside its head, a hand clear of it, and goes off and away
    def notes(t, s=0.0, rise=0.0, spin=1.0, solo=None):                       # s: the ring round the hem. solo: how far each voice's own note has got, 0 (still in the mouth) .. 1 (gone)
        q = {'nt': P(s=0.001), **{nm: P(loc=(0, 0, 0.10 * sn(t, k / 3) + rise * (1, 0.6, 1.4)[k]), rot=(0, 0, 11 * spin * sn(t, k / 3)), s=max(0.001, s)) for k, nm in enumerate(('spA', 'spB', 'spC'))}}
        for i in range(3):
            x = solo[i] if solo else 0.0; q['n%d' % i] = P(loc=tuple(FROM[i] - MO[i] + OUT[i] * (1 - (1 - x) ** 1.5) + V((0.04 * math.sin(x * 9), 0, 0))), rot=(0, 14 * math.sin(x * 8), 0), s=max(0.001, smooth(0.0, 0.16, x) * (1 - 0.92 * smooth(0.25, 1.0, x)) * (x < 1)))
        return q
    def babies(t, hop=0.03, f=2):
        return {'b%d' % i: P(loc=(0, 0, hop * abs(sn(t * f / 2, i * 0.21))), rot=(4 * sn(t * f, i * 0.3), 7 * sn(t, i * 0.37), 0), s=(1 - 0.05 * sn(t * f, i * 0.2), 1 - 0.05 * sn(t * f, i * 0.2), 1 + 0.07 * sn(t * f, i * 0.2))) for i in range(3)}

    def idle(t):                                                               # rehearsal: oom, pah, and the soprano a little after
        b = sn(t); o0, o1, o2 = bump(t, 0.0, 0.11, 0.32), bump(t, 0.30, 0.42, 0.62), bump(t, 0.60, 0.74, 0.97); bl = bump(t, 0.46, 0.485, 0.52) + bump(t, 0.84, 0.865, 0.90); solo = [seg(t, a, a + 0.42) if t < a + 0.42 else 0.0 for a in (0.06, 0.36, 0.58)]
        p = {'body': P(rot=(1.0 * sn(t, 0.1), 2.6 * b, 0), s=(1, 1, 1 + 0.010 * sn(t * 2))), 'chest': P(rot=(1.4 * sn(t * 2, 0.1), 2.4 * sn(t, -0.06), 0), s=(1 + 0.014 * sn(t * 2), 1 + 0.02 * sn(t * 2), 1)), 'n2a': P(rot=(3 * sn(t, 0.2), 6 * sn(t, -0.1), 0)), 'n2b': P(rot=(4 * sn(t * 2, 0.1) - 6 * o2, 8 * sn(t, -0.2), 0), s=(1 - 0.04 * o2, 1 - 0.04 * o2, 1 + 0.10 * o2)),
             'armL': P(rot=(2 * sn(t * 2), 0, 0)), 'foreL': P(rot=(3 * sn(t, 0.2), 0, 0)), 'book': P(rot=(3 * sn(t, 0.3), 0, 0)), 'armR': P(rot=(-5 * sn(t * 2, 0.1), 5 * sn(t * 2, 0.35), 0)), 'foreR': P(rot=(-13 * sn(t * 2, 0.05), 0, 12 * sn(t * 2, 0.30))), 'handR': P(rot=(-12 * sn(t * 2, -0.04), 0, 10 * sn(t * 2, 0.22))), 'slvL': P(rot=(5 * sn(t * 2, -0.1), 0, 0)), 'slvR': P(rot=(10 * sn(t * 2, -0.12), 0, 0)), 'wick': P(s=(1, 1, 1 + 0.14 * sn(t * 5)))}
        return merge(p, sing(0, -0.14 + 1.30 * o0, (0, 3 * sn(t, 0.05), -11 + 4 * sn(t, 0.30))), sing(1, -0.14 + 1.30 * o1, (0, 4 * sn(t, 0.12), 0)), sing(2, -0.14 + 1.40 * o2, (0, 3 * sn(t, 0.0), 0)), look(0.35 * o0, bl), cloth(2.0)(t), babies(t, 0.05), notes(t, solo=solo), puff(seg(t, 0.05, 0.62) if t < 0.62 else 0))

    CREEP = 4.4 / 1.4; MF_ = 15                                               # metres a second over the floor, in the model's own size; the clip is MF_ frames long
    def move(t):                                                               # three feet of roots take turns: one grips and drags the gown over it, one lets go, one is thrown forward
        T = MF_ / 30; hold = 7 / MF_; S_ = CREEP * hold * T; rt = {}
        for i, nm in enumerate(('rtL', 'rtB', 'rtR')):
            f = (t - i / 3) % 1.0
            if f <= hold + 1e-6:
                rt[nm] = P(loc=(0, S_ * (f / hold - 0.5), 0))
            else:
                x = (f - hold) / (1 - hold); e = x * x * (3 - 2 * x); u = math.sin(math.pi * x) ** 0.8; rt[nm] = P(loc=(0, S_ * (0.5 - e), 0.15 * u), rot=(26 * math.sin(math.tau * x) * (1 - 0.5 * x), 0, 0), s=(1, 1 + 0.12 * u, 1))
        g = sn(t, 0.02); q = sn(t, -0.30); q2 = sn(t * 2, 0.02); L3 = 0.20                       # g: over to the left foot and back; q: thrown forward as the back foot lets go. L3: three frames
        p = {**rt, 'body': P(loc=(0.085 * g, -0.09 * q, 0.030 + 0.045 * q2), rot=(11 + 5 * q, 7 * g, 5 * sn(t, 0.16)), s=(1 - 0.02 * q2, 1 - 0.02 * q2, 1 + 0.045 * q2)), 'chest': P(rot=(-2 + 4 * sn(t, -0.30 - 0.12), -5 * sn(t, 0.02 - 0.12), -6 * sn(t, 0.05))), 'n2a': P(rot=(-3 + 6 * sn(t, -0.30 - L3), 7 * sn(t, 0.02 - L3), 0)), 'n2b': P(rot=(-5 + 9 * sn(t, -0.30 - L3 * 1.6), 9 * sn(t, 0.02 - L3 * 1.6), 0)),
             'armL': P(rot=(9 * q, 0, 6 * g)), 'foreL': P(rot=(-5 * q, 0, 0)), 'book': P(rot=(9 * sn(t, -0.45), 0, 0)), 'armR': P(rot=(-9 * q, 10, 0)), 'foreR': P(rot=(16 - 8 * sn(t, -0.45), 0, -22)), 'handR': P(rot=(10 - 7 * sn(t, -0.5), 0, -14)), 'slvL': P(rot=(24 * sn(t, -0.55), 0, 0)), 'slvR': P(rot=(28 * sn(t, -0.55), 0, 0)), 'wick': P(rot=(-34, 0, 0), s=(1, 1, 1 + 0.2 * q2))}
        beat = lambda d: max(0.0, 0.5 + 0.5 * math.cos(math.tau * (t - d))) ** 2; o0, o1, o2 = (-0.10 + 1.05 * beat(d) for d in (0.70, 0.03, 0.37))      # a note a footfall, round the three of them: they never stop singing
        return merge(p, sing(0, o0, (-10 + 5 * sn(t, -0.30 - L3), 6 * sn(t, 0.02 - L3), -13), 0.42), sing(1, o1, (-10 + 6 * sn(t, -0.34 - L3), 6 * sn(t, -0.03 - L3), 8), 0.42), sing(2, o2, (-6, 6 * sn(t, -0.45), 0), 0.42), look(0.6), {'stole': P(rot=(-8 - 8 * sn(t, -0.5), 5 * sn(t, -0.2), 0)), 'tag': P(rot=(16 * sn(t, -0.5), 12 * sn(t, -0.2), 0))},
                     {'sk' + nm: P(rot=lift(az, 8 + (10 if nm in 'LR' else 5) * sn(t, {'L': 0.52, 'R': 0.02, 'F': -0.55, 'B': -0.05}[nm] - L3 * 0.8) + (7 if nm == 'B' else 4 if nm == 'F' else 0), 4 * sn(t, -0.2))) for nm, az in BR}, {'co' + nm: P(rot=lift(az, 6 + 6 * sn(t, {'L': 0.52, 'R': 0.02, 'F': -0.55, 'B': -0.05}[nm] - L3))) for nm, az in BR},
                     {'b%d' % i: P(loc=(0, 0, 0.17 * abs(sn(t, (0.30, 0.05, 0.18)[i]))), rot=(7 * sn(t * 2, 0.1 * i), 6 * sn(t, 0.2 * i), 0)) for i in range(3)}, notes(t), puff((t * 2 + 0.3) % 1))

    def attack(t):                                                             # they breathe in one after another, turn to you, and let go of one loud wrong chord together
        back = 1 - seg(t, 0.32, 0.43); W_ = [seg(t, d, 0.20 + d) * back for d in (0.0, 0.08, 0.14)]; w = W_[0]; k = seg(t, 0.32, 0.43) * (1 - seg(t, 0.68, 1.0)); j = bump(t, 0.38, 0.46, 0.68); sh = sn(t * 14) * k; tn = [seg(t, d, 0.36) * (1 - seg(t, e, 1.0)) for d, e in ((0.0, 0.66), (0.08, 0.70), (0.12, 0.74))]
        p = {'body': P(loc=(0, 0.10 * w - 0.25 * k, 0.02 * j), rot=(-7 * w + 6 * k, 0, 0), s=(1 + 0.03 * w + 0.03 * j, 1 + 0.03 * w + 0.03 * j, 1 - 0.07 * w + 0.03 * j)), 'chest': P(rot=(4 * w + 5 * k, 0, 0), s=(1 + 0.10 * w - 0.02 * j, 1 + 0.12 * w - 0.02 * j, 1 + 0.02 * w)), 'n2a': P(rot=(-9 * W_[2] + 8 * k, 0, 0)), 'n2b': P(loc=(0, 0, -0.09 * W_[2] + 0.10 * k), rot=(-13 * W_[2] + 9 * k, 3 * sh, 0)), 'h2': P(loc=(0, -0.05 * k, -0.10 * W_[2] + 0.10 * k)), 'h0': P(loc=(-0.02 * k, -0.09 * k, 0.03 * k)), 'h1': P(loc=(0.03 * k, -0.12 * k, 0.05 * k)),
             'armR': P(rot=(-60 * w, 20 * w, 0)), 'foreR': P(rot=(-50 * w, 0, 0)), 'handR': P(rot=(-30 * w, 0, 0)), 'slvR': P(rot=(20 * w - 10 * k, 0, 0)), 'slvL': P(rot=(10 * w - 12 * j, 0, 0)), 'wick': P(s=1 + 0.8 * k), **{nm: P(loc=(0, -0.10 * k * (nm != 'rtB'), 0)) for nm in RTS}}
        T = world_of(m, p, 'handL')[0]; T = (T + V((0.02, -0.02, 0.03)) * w).lerp(V((1.36, -0.66, 0.84 + 0.05 * j)), k); reach(m, p, 'L', T, min(1.0, w + k), pole=(1, 0.6, -0.5)); orient(m, p, 'handL', _rotm((20 * k - 8 * w, 0, 16 * k)), min(1.0, w + k))      # the hymnal is thrust up and out, beside the alto and clear of her mouth, the fingers still under its back
        reach(m, p, 'R', V((-1.50, -0.30, 1.46)), k, pole=(-1, 0.2, -0.6)); p['y0L'] = p['y0R'] = P(rot=(12 * k, 0, 0)); p['y2L'] = p['y2R'] = P(rot=(6 * k, 0, 0))      # the beat is given out to the side, clear of his mouth; the eyes stay on you
        return merge(p, sing(0, -0.95 * W_[0] + 1.65 * k, (12 * W_[0] + 7 * k, -5 * k + sh, 5 * tn[0])), sing(1, -0.95 * W_[1] + 1.65 * k, (12 * W_[1] + 8 * k, 7 * k - sh, -15 * tn[1])), sing(2, -0.95 * W_[2] + 1.7 * k, (8 * W_[2] + 9 * k, sh * 2, 6 * tn[2])), look(1.0 * k - 0.2 * w), cloth(0, 1, -6 * w + 17 * j)(t), {'b%d' % i: P(loc=tuple(dirz(BABY[i][0]) * (0.34 if i == 2 else 0.20) * k + V((0, 0, 0.24 * bump(t, 0.30 + 0.015 * i, 0.42 + 0.015 * i, 0.66 + 0.015 * i)))), s=(1 + 0.1 * w, 1 + 0.1 * w, 1 - 0.16 * w)) for i in range(3)}, notes(0, 0, solo=[0] * 3), {nm: P(loc=(0, 0, 0.30 * k), rot=(0, 0, 9 * k), s=max(0.001, 1.25 * k)) for nm in ('spA', 'spB', 'spC')}, puff(seg(t, 0.36, 0.95) if t < 0.95 else 0))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.14 * k, 0), rot=(-9 * k, 4 * r, 5 * k), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.08 * k)), 'chest': P(rot=(-5 * k, 0, 0)), 'n2a': P(rot=(-14 * k, 10 * r, 0)), 'n2b': P(rot=(-16 * k, 14 * r, 0)), 'armL': P(rot=(12 * k, 14 * k, 0)), 'armR': P(rot=(-18 * k, 14 * k, 0)), 'book': P(rot=(-6 * k, 0, 10 * r)), 'slvL': P(rot=(20 * k, 0, 0)), 'slvR': P(rot=(20 * k, 0, 0)), 'e1': P(loc=(0, 0, 0.02 * k))}
        return merge(p, sing(0, -0.75 * k, (9 * k, -12 * k, 0)), sing(1, 0.7 * k, (6 * k, 16 * k, 8 * k)), sing(2, 0.9 * k, (16 * k, 10 * r, 0)), look(0, 0.85 * k), {'y2L': P(s=1 + 0.4 * k), 'y2R': P(s=1 + 0.4 * k)}, cloth(0, 1, 9 * k)(t), {'b%d' % i: P(s=(1 + 0.12 * k, 1 + 0.12 * k, 1 - 0.2 * k)) for i in range(3)}, notes(0), puff(t if t < 1 else 0))

    def cast(t):                                                               # Harmony
        v = sn(t * 6); q = sn(t)
        p = {'body': P(loc=(0, 0, 0), rot=(-1 + 1.0 * q, 3 * q, 0), s=(1, 1, 1.02 + 0.008 * v)), 'chest': P(rot=(-3, 2 * q, 0), s=(1.05 + 0.012 * v, 1.06 + 0.012 * v, 1.02)), 'n2a': P(rot=(-3 + 2 * q, 5 * sn(t, 0.2), 0)), 'n2b': P(loc=(0, 0, 0.05), rot=(-1, 6 * sn(t, 0.1), 0)), 'h2': P(loc=(0, 0, 0.06 + 0.012 * v)),
             'armL': P(rot=(8 + 4 * q, 10, 0)), 'foreL': P(rot=(4, 0, 10)), 'book': P(rot=(-2 + 4 * q, 0, 0)), 'handR': P(rot=(20 * sn(t * 2), 0, 14 * sn(t * 2, 0.3))), 'y0L': P(rot=(6, 0, 0)), 'y0R': P(rot=(6, 0, 0)), 'slvR': P(rot=(24 + 12 * sn(t * 2, -0.1), 0, 0)), 'slvL': P(rot=(14 + 6 * sn(t * 2), 0, 0)), 'wick': P(s=1.4 + 0.2 * v)}
        reach(m, p, 'R', V((-1.46 + 0.10 * sn(t * 2, 0.25), -0.34, 1.36 + 0.16 * sn(t * 2))), 1, pole=(-1, 0.2, -0.6))
        return merge(p, sing(0, 0.95 + 0.30 * sn(t * 3), (5, -5 + 3 * q, 0), 0.36), sing(1, 0.95 + 0.30 * sn(t * 3, -0.33), (6, 6 + 3 * q, -6), 0.36), sing(2, 1.0 + 0.30 * sn(t * 3, -0.66), (6, 3 * q, 6), 0.36), look(0.35 + 0.05 * v), cloth(4, 2, 7)(t), babies(t, 0.14, 4), puff((t * 3) % 1), notes(t, 1.25, 0.0, 1.0, solo=[(t * 2 + x) % 1 for x in (0.0, 0.33, 0.66)]))

    def rage(t):
        v = sn(t * 5)
        q = merge(idle(t), {'body': P(rot=(3, 2.0 * v, 0)), 'n2b': P(rot=(0, 8 * v, 0)), 'armR': P(rot=(-20 + 14 * sn(t * 3), 0, 0)), 'wick': P(s=1.3)}, look(1.0), cloth(3, 5, 5)(t)); q.update(puff((t * 2) % 1))
        for i in range(3):                                                    # all three at once now, one after another round the ring, and the light never goes back down
            q.update(sing(i, 0.95 + 0.42 * sn(t * 3, -i / 3), ((4, 3 * v, 0), (5, 3 * v, 0), (4, 6 * v, 0))[i], 0.42))
        return q

    def death(t):                                                              # the bass goes flat, the alto lands on him, and the soprano will not let go of the note
        g = bump(t, 0.0, 0.08, 0.22); a = seg(t, 0.16, 0.50); a0 = seg(t, 0.14, 0.42) ** 1.5; a1 = seg(t, 0.24, 0.52) ** 1.5; hold = seg(t, 0.05, 0.16) * (1 - seg(t, 0.60, 0.70)); a2 = seg(t, 0.62, 0.80) ** 1.6; j = bump(t, 0.44, 0.50, 0.64); j2 = bump(t, 0.79, 0.84, 0.94); up = seg(t, 0.08, 0.95); out = seg(t, 0.40, 0.75); fl = seg(t, 0.66, 0.95)
        p = {'body': P(loc=(0, 0.05 * a, -0.40 * a - 0.03 * j), rot=(-6 * g, 0, 0), s=(1 + 0.06 * j, 1 + 0.06 * j, 1 - 0.05 * j)), 'chest': P(rot=(-8 * g + 4 * a, 0, 0)), 'n2a': P(rot=(-10 * g, 6 * sn(t * 4) * hold, 0)), 'n2b': P(loc=(0, 0, 0.10 * hold), rot=(-10 * g - 5 * hold, 8 * sn(t * 4, 0.1) * hold, 0)), 'h2': P(loc=(0, 0, 0.14 * hold)),
             'armL': P(rot=(-30 * g + 10 * a, 24 * a, 0)), 'foreL': P(rot=(-10 * g + 14 * a, 0, 0)), 'armR': P(rot=(-50 * g + 14 * a, -26 * a, 0)), 'foreR': P(rot=(-30 * g + 40 * a, 0, 0)), 'handR': P(rot=(40 * a, 0, 0)), 'slvL': P(rot=(-20 * a, 0, 0)), 'slvR': P(rot=(-20 * a, 0, 0)), 'wick': P(s=max(0.03, 1 + 0.6 * g - out)),
             **{nm: P(loc=(0, 0, z * up), rot=(0, 0, w * up), s=max(0.001, 1.1 * seg(t, 0.03, 0.12) * (1 - seg(t, e, e + 0.35)))) for nm, z, w, e in (('spA', 0.9, 24, 0.35), ('spB', 0.6, 18, 0.28), ('spC', 1.2, 14, 0.42))}, **{'n%d' % i: P(s=0.001) for i in range(3)}}
        def head(i, x, tilt=(0, 0, 0)):                                       # each lets its air out as it lands, and keeps its mouth open
            q = sing(i, 1.2 * g + 0.25 * x, tilt); q['g%d' % i][6:9] = [max(0.03, (0.85 + 0.4 * g) * (1 - x))] * 3; q['p%d' % i][6:9] = [max(0.05, 1 + 0.5 * bump(x, 0, 0.4, 1) - 0.85 * x)] * 3; q['h%d' % i][8] *= 1 - 0.12 * x - 0.06 * (j if i < 2 else j2); return q
        o = merge(p, head(0, a0), head(1, a1), head(2, a2, (-10 * hold, 5 * sn(t * 9) * hold, 0)), {'j2': P(rot=about(2, 12 * hold)), 'g2': P(s=1 + 0.35 * hold)}, {'l0L': P(rot=(-30 * g + 52 * a0, 0, 0)), 'l0R': P(rot=(-30 * g + 40 * a0, 0, 0)), 'y2L': P(s=1 + 0.3 * hold), 'y2R': P(s=1 + 0.3 * hold - 0.2 * a2)}, cloth(0, 1, 6 * g + 4 * j)(t),
                  {'sk' + nm: P(rot=lift(az, 35 * a + 5 * j)) for nm, az in BR}, {'co' + nm: P(rot=lift(az, 24 * a + 5 * j)) for nm, az in BR}, {'stole': P(rot=(-8 * a, 0, 0)), 'tag': P(rot=(-50 * a, 0, 0)), **{nm: P(loc=tuple(dirz(az) * 0.16 * a)) for nm, az in RTS.items()}},
                  {'b%d' % i: P(loc=(dirz(az).x * 0.34 * a, dirz(az).y * 0.34 * a, 0.18 * bump(t, 0.46 + 0.02 * i, 0.54 + 0.02 * i, 0.64 + 0.02 * i) + 0.08 * j2), s=(1, 1, 1 - 0.12 * a)) for i, (az, r, s) in enumerate(BABY)})
        place(m, o, 'h0', V((-0.62, -0.26, 0.52)), a0); orient(m, o, 'h0', _rotm((2, -26, -6)), a0)
        place(m, o, 'h1', V((0.22, -0.48, 0.58)), a1); orient(m, o, 'h1', _rotm((2, -22, -26)), a1)
        if a2 > 0:                                                            # she comes down last, over the front of the gown
            ra, rb = m.bones['n2b'][0] - m.bones['n2a'][0], m.bones['h2'][0] - m.bones['n2b'][0]
            orient(m, o, 'n2a', ra.rotation_difference(V((0.80, 0.0, 0.38))).to_matrix(), a2); orient(m, o, 'n2b', rb.rotation_difference(V((0.52, -0.45, -0.86))).to_matrix(), a2); orient(m, o, 'h2', _rotm((14, 48, 24)), a2)
        o['t0'] = P(loc=(0, -0.16 * a0, 0.01 * a0), rot=(26 * a0, 0, 0), s=(1 + 0.1 * a0, 1 + 0.9 * a0, 1)); o['t2'] = P(loc=(0, -0.05 * a2, 0), rot=(20 * a2, 0, 0))
        place(m, o, 'book', V((-0.18, -1.02, 0.44)), a); orient(m, o, 'book', _rotm((-14, 6, 18)), a)
        o.update(puff(seg(t, 0.10, 0.45) if t < 0.45 else 0))
        o['nt'] = P(loc=(0.10 * sn(fl * 1.5) * (1 - fl), 0, 0.95 * (1 - fl)), rot=(76 * smooth(0.75, 1, fl), 30 * sn(fl * 1.2) * (1 - fl), 40 * (1 - fl)), s=max(0.001, seg(t, 0.64, 0.70)))
        return o

    m.clip('idle', 3.2, idle, True); m.clip('move', MF_ / 30, move, True); m.clip('attack', 0.70, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.4, death, False); m.clip('cast', 1.8, cast, True); m.clip('rage', 1.2, rage, True)


if __name__ == "__main__":
    import monlib
    monlib.run()
