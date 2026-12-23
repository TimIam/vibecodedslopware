"""Farm stock: the dairy cow and the sheep of the fields, alive (see monsters.py). They were props (props_life.py) and keep those
designs: the patched cow with the red collar and the brass bell, the sheep in till-roll curls with a dark face and a yellow ear tag.

Clips: idle, graze, move (a walk), run, attack, hit, death. A leg has four bones (nm hip or shoulder, nm2 stifle or elbow, nm3 the
cannon, nm4 the hoof): trot() places the hoof, the kit's IK does what is above the cannon. The build prints 'MON stride' for move and run:
the speed at which a hoof on the ground stands still (STRIDE in js/monanim.js).
"""
import math, random
from monlib_a import *
from mon_beasts import flat_cone


def between(u, w, k):
    """A bone's key k of the way from u to w."""
    q = lambda v: Euler([math.radians(a) for a in v[3:6]], 'XYZ').to_quaternion(); o = [lerp(a, c, k) for a, c in zip(u, w)]; a, b = q(u), q(w)
    o[3:6] = [math.degrees(x) for x in a.slerp(-b if a.dot(b) < 0 else b, k).to_euler('XYZ')]; return o


class Stock(ModelA):
    """ModelA with blended keys (clips are written at any rate without a hoof slipping) and things that hang plumb."""
    def pose_at(self, name, t):
        if name not in self._bake:
            self._bake[name] = self._bake_clip(name)
        B = self._bake[name]; x = t * (len(B) - 1); i = min(int(x + 1e-6), len(B) - 1); k = x - i
        if k < 1e-3 or i == len(B) - 1:
            return {b: list(v) for b, v in B[i].items()}
        return {b: between(B[i].get(b) or P(), B[i + 1].get(b) or P(), k) for b in set(B[i]) | set(B[i + 1])}

    def _bake_clip(self, name):
        B = super()._bake_clip(name)
        if name == 'death':                                                 # what swings comes to rest with the corpse
            sp, self.springs_ = self.springs_, []; C_ = super()._bake_clip(name); self.springs_ = sp
            for i, (p, c) in enumerate(zip(B, C_)):
                k = seg(i / (len(B) - 1), 0.62, 0.9)
                for s in sp:
                    b = s['bone']; p[b] = between(p.get(b) or P(), c.get(b) or P(), k)
        return B

    def droop(self, p, chain, k):
        """Turn a chain of bones k of the way toward world directions: [(bone, its end in the rest pose, direction)]. A dead tail falls."""
        for b, end, d in chain:
            hd, par = self.bones[b]; R_ = self._rot3(self.world(p, [par])[par]).transposed(); q = (V(end) - hd).rotation_difference(R_ @ V(d)); e = q.to_euler('XYZ')
            p[b] = between(p.get(b) or P(), P(rot=[math.degrees(a) for a in e]), k)
        return p

    def play(self, name, dur, fn, loop=True, hang=()):
        """m.clip, with the bones in hang kept upright whatever their parents do, a little forward of it when the neck goes down, clear of the brisket (then they swing: m.spring)."""
        def go(t):
            p = fn(t); q = p.pop('lids', None)                          # 'lids' shuts both eyes, each round its own corner
            for b, ax in self.eyes.items():
                if q:
                    p[b] = P(rot=spin(ax, q[3]))
            if 'collar' in self.bones and 'neck2' in p:                     # a stiff band on a joint: it takes half the bend
                p['collar'] = P(loc=[x / 2 for x in p['neck2'][0:3]], rot=[x / 2 for x in p['neck2'][3:6]])
            for b in hang:
                par = self.bones[b][1]; R_ = self._rot3(self.world({k: v for k, v in p.items() if k[0] != '#'}, [par])[par]).transposed()
                e = [math.degrees(a) for a in R_.to_euler('XYZ')]; e[0] *= 1.45 if e[0] < 0 else 1; p = merge(p, {b: P(rot=e)})
            return p
        self.clip(name, dur, go, loop)


def stock(name, tris, size):
    def wrap(fn):
        def go(m):
            m.__class__ = Stock; m._init_a(); fn(m)
        REG[name] = (go, tris, size)
        return fn
    return wrap


# ------------------------------------------------------------------ skin

def cut(skin, field, col, mat=None):
    """Recolour the skin where field(p, w) < 0, splitting the triangles on the line: a patch with a clean edge. col(c) -> the new colour."""
    V_, F_, C_, W_, N_, T_, FM = [list(x) for x in skin]
    f = [field(V_[i], W_[i]) for i in range(len(V_))]; f = [x if abs(x) > 1e-5 else 1e-5 for x in f]; mids = {}

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in mids:
            a, b = k; t = f[a] / (f[a] - f[b]); w = {}
            for i, s in ((a, 1 - t), (b, t)):
                for n, x in W_[i].items():
                    w[n] = w.get(n, 0) + x * s
            w = {n: x for n, x in sorted(w.items(), key=lambda q: -q[1])[:4]}
            c = mix(C_[a], C_[b], t); at = len(V_)
            for _ in range(2):
                V_.append(V_[a].lerp(V_[b], t)); N_.append(N_[a].lerp(N_[b], t).normalized()); C_.append(c); W_.append(dict(w)); T_.append(lerp(T_[a], T_[b], t))
            f.extend((1.0, -1.0)); mids[k] = at
        return mids[k]
    F2, M2 = [], []
    for q, mt in zip(F_, FM):
        s = [f[i] < 0 for i in q]
        if sum(s) in (0, 3):
            F2.append(q); M2.append(mat if s[0] and mat else mt); continue
        o = s.index(sum(s) == 1); a, b, c = q[o], q[(o + 1) % 3], q[(o + 2) % 3]; x, y = mid(a, b), mid(a, c); i_ = 1 if s[o] else 0; j_ = 1 - i_
        F2 += [[a, x + i_, y + i_], [x + j_, b, c], [x + j_, c, y + j_]]; mi, mo = (mat or mt), mt; M2 += [mi, mo, mo] if s[o] else [mo, mi, mi]
    for i in range(len(V_)):
        if f[i] < 0:
            C_[i] = list(col(C_[i]))
    return V_, F2, C_, W_, N_, T_, M2


def near(V_, W_, p):
    """The weights of the skin next to p."""
    return dict(W_[min(range(len(V_)), key=lambda i: (V_[i] - p).length_squared)])


def lip(m, V_, F_, W_, c, tilt, span, r, col):
    """The mouth: a dark line laid on the finished skin round the muzzle, with the weights of the very spot it lies on, so it cannot leave the face."""
    bv = BVHTree.FromPolygons([tuple(v) for v in V_], F_); a = math.radians(tilt); fw, up = Vector((0, -math.cos(a), math.sin(a))), Vector((0, math.sin(a), math.cos(a))); n = 18; v, vw = [], []
    for k in range(n + 1):
        a = math.radians(lerp(-span, span, k / n)); d = Vector((1, 0, 0)) * math.sin(a) + fw * math.cos(a); h = r * (0.25 + 0.75 * math.sin(math.pi * k / n) ** 0.5)
        for s, o in ((-1, -0.5), (0, 0.8), (1, -0.5)):
            q, _, i, _ = bv.ray_cast(V(c) + up * (s * h) + d * 0.25, -d); A, B, D = [V_[j] for j in F_[i]]; e, g, w = B - A, D - A, {}; x = q - A
            ee, eg, gg, xe, xg = e.dot(e), e.dot(g), g.dot(g), x.dot(e), x.dot(g); den = ee * gg - eg * eg or 1e-12; b1 = (gg * xe - eg * xg) / den; b2 = (ee * xg - eg * xe) / den
            for j, z in zip(F_[i], (1 - b1 - b2, b1, b2)):
                for b, y in W_[j].items():
                    w[b] = w.get(b, 0) + y * max(0.0, z)
            v.append(q + d * (h * o)); vw.append(w)
    m.mesh(v, [(k * 3 + j, k * 3 + j + 1, k * 3 + j + 4, k * 3 + j + 3) for k in range(n) for j in (0, 1)], col, 'jaw', 'skin' if m.name == 'mon_cow' else 'fur', 180, w=vw, fix=True, tint=0.0)


def eye(m, sx, c, r, d, **k):
    """An eye on the side of the head with lids of its own."""
    b = 'lidL' if sx > 0 else 'lidR'; d = V(d).normalized(); m.bone(b, c, 'head'); m.orb(c, r, d, 'head', lidbone=b, n=10, lid_mat='fur', **k); m.bones[b] = (V(c), 'head')
    m.eyes = {**getattr(m, 'eyes', {}), b: -d.cross(Vector((0, 0, 1))).normalized()}; return b


def hoof(m, bone, x, y, r, h, col, split=0.5):
    """Two toes, a pale worn rim at the ground, dewclaws behind."""
    for k in (-1, 1):
        pc = m.lathe([(0, 0.0), (r * 0.62, 0.0), (r * 0.66, h * 0.2), (r * 0.5, h * 0.96), (0, h * 1.02)], col, bone, base=(x + k * r * split, y - r * 0.2, 0), axis=(0, 0.2, 1), n=7, mat='gloss', scale=(0.84, 1.5, 1))
        pc['vc'] = [mix(light(col, 0.16), col, smooth01(v.z / (h * 0.5))) for v in pc['v']]
        m.ball((x + k * r * 0.45, y + r * 0.9, h * 1.12), r * 0.24, col, bone, mat='gloss', sub=1)


# ------------------------------------------------------------------ gaits

def herm(a, va, b, vb, s):
    return (2 * s ** 3 - 3 * s * s + 1) * a + (s ** 3 - 2 * s * s + s) * va + (3 * s * s - 2 * s ** 3) * b + (s ** 3 - s * s) * vb


def curve(s, keys):
    """A smooth line through (time, value) keys, level at both ends."""
    n = len(keys)
    for i in range(n - 1):
        (a, x), (b, y) = keys[i], keys[i + 1]
        if s <= b or i == n - 2:
            sl = lambda j: 0.0 if j in (0, n - 1) else (keys[j + 1][1] - keys[j - 1][1]) / (keys[j + 1][0] - keys[j - 1][0])
            return herm(x, sl(i) * (b - a), y, sl(i + 1) * (b - a), max(0.0, min(1.0, (s - a) / (b - a))))


def place(m, nm, y=0.0, z=0.0, cannon=0.0, pitch=0.0, x=0.0, glide=0.0, k=1.0):
    """Stand a hoof y back, z up and x left of its rest place, pitched (heel up +) about its toe, the cannon bone leaning (top forward +)."""
    K, F = m.bones[nm + '3'][0], m.bones[nm + '4'][0]; toe = Vector((F.x, F.y - m.toe, 0.0)); X = lambda a: Matrix.Rotation(math.radians(a), 3, 'X')
    f = toe + Vector((x, y, z)) + X(pitch) @ (F - toe); d = f + X(cannon) @ (K - F) - K
    return {'#' + nm: P(loc=d, rot=(cannon, 0, 0), s=(k, 1, 1)), nm + '4': P(rot=((pitch - cannon) * k, 0, 0)), nm: P(loc=(0, glide, 0))}


def trot(m, t, feet, duty, S, H, fold, reach, toe=34, gl=0.3):
    """Every hoof of a gait. feet: (leg, the moment it comes down). S = how far it is carried back on the ground, H = lift,
    fold = how far the cannon folds in the air (front, hind), reach = the height the leg swings from."""
    out = {}
    for nm, td in feet:
        fr = nm[3] == 'F'; u = (t - td) % 1.0; lean_ = lambda y: math.degrees(math.atan2(y, reach)) * (1.0 if fr else 0.85)
        if u < duty:
            s = u / duty; y = lerp(-S / 2, S / 2, s); z = 0.0; h = toe * smooth01((s - 0.72) / 0.28); c = lean_(y) + h * 0.12
        else:
            s = (u - duty) / (1 - duty); v = S * (1 - duty) / duty * 0.55; y = herm(S / 2, v, -S / 2, v, s); z = H * (1.0 if fr else 0.8) * math.sin(math.pi * s ** 0.82) ** 1.15
            c = curve(s, [(0, lean_(S / 2) + toe * 0.12), (0.36, fold[0 if fr else 1]), (0.8, lean_(-S / 2) * 0.9), (1, lean_(-S / 2))]); h = curve(s, [(0, toe), (0.26, toe + (46 if fr else 30)), (0.72, 4), (0.9, -9), (1, 0)])
        out = merge(out, place(m, nm, y, z, c, h, glide=gl * max(-S / 2, min(S / 2, y))))
    return out


def stride(m, clip, dur, duty, v):
    """Ground covered per step for a speed of v m/s; prints the number js/monanim.js wants."""
    print('MON stride %s %s %.2f m/s' % (m.name, clip, v)); return v * dur * duty


def lying(p, m, r, k, front=(-10, 14, -34), hind=(8, -10, 24), sag=24, tw=0.0, low=3, dr=1.0):
    """The legs of a beast going down on its left side: r = how far it has rolled, k = how far each pair has given way,
    low = how far the legs underneath drop to the ground once dr (0..1) lets them."""
    for nm in ('legFL', 'legFR', 'legBL', 'legBR'):
        fr = nm[3] == 'F'; up = nm[4] == 'R'; a = front if fr else hind; j = 0.7 if up else 1.0; w = tw * (1 if up else 0.25) * (1 if fr else -1)
        p = merge(p, place(m, nm, (0.1 if fr else -0.06) * k[0 if fr else 1] * m.size, k=1 - smooth01(r * 1.7)))
        p = merge(p, {nm: P(rot=((a[0] * j + w) * r, -sag * r if up else -low * dr * r, 0)), nm + '2': P(rot=(a[1] * j * r, 0, 0)), nm + '3': P(rot=((a[2] * j + w) * r, 0, 0)), nm + '4': P(rot=(16 * r, 0, 0))})
    return p


# ------------------------------------------------------------------ mon_cow
# Somebody's dairy cow, in the patches she always had. She is not cursed. She is chewing.

@stock('mon_cow', tris=9000, size=1.3)
def mon_cow(m):
    HIDE = C('#f0e6d0'); SPOT = C('#5f3f31'); PINK = C('#e39b8c'); HOOF = C('#33292a'); HORN = C('#e6d3a6'); RED_ = C('#c62a22'); BRASS_ = C('#dba63a')
    m.keep_col(PINK, HOOF); m.slim = True; m.rates = dict(idle=24, graze=20, move=30, run=30, attack=30); m.wsmooth = 9; m.toe = 0.07; m.ao = 0.5; m.planted = {'idle', 'graze', 'attack', 'hit'}
    m.bone('body', (0, 0.3, 1.0)); m.bone('chest', (0, -0.1, 1.02), 'body'); m.bone('neck', (0, -0.5, 1.04), 'chest'); m.bone('neck2', (0, -0.72, 1.17), 'neck'); m.bone('head', (0, -0.92, 1.29), 'neck2'); m.bone('collar', (0, -0.72, 1.17), 'neck')
    m.bone('jaw', (0, -1.0, 1.17), 'head'); m.bone('earL', (0.13, -0.93, 1.36), 'head'); m.bone('earR', (-0.13, -0.93, 1.36), 'head')
    TL = [(0, 0.78, 1.2), (0, 0.9, 1.1), (0, 0.945, 0.86), (0, 0.94, 0.62), (0, 0.935, 0.52)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2'); m.bone('tail4', TL[3], 'tail3')
    e = lambda c, r, b, col=HIDE, mat='fur', rot=None, sub=3: m.ell(c, r, col, b, mat=mat, rot=rot, sub=sub)
    # ---- trunk: a barrel on a frame: hooks, pins, spine and shoulder blades show
    e((0, 0.13, 0.885), (0.415, 0.52, 0.385), 'body'); e((0, 0.5, 0.99), (0.33, 0.34, 0.29), 'body'); e((0, -0.34, 0.96), (0.335, 0.37, 0.35), 'chest'); e((0, -0.58, 0.82), (0.17, 0.17, 0.2), 'chest')
    m.cap((0, -0.36, 1.235), (0, 0.1, 1.215), 0.095, 0.08, HIDE, 'chest', mat='fur'); m.cap((0, 0.05, 1.215), (0, 0.62, 1.235), 0.08, 0.075, HIDE, 'body', mat='fur'); m.cap((0, 0.62, 1.22), (0, 0.8, 1.17), 0.085, 0.05, HIDE, 'body', mat='fur')
    for sx in (1, -1):
        e((sx * 0.215, 0.38, 1.17), (0.085, 0.11, 0.075), 'body'); e((sx * 0.13, 0.76, 1.03), (0.09, 0.08, 0.09), 'body'); e((sx * 0.2, -0.36, 1.13), (0.1, 0.17, 0.16), 'chest', rot=(-18, 0, 0))
    # ---- neck, dewlap, head
    m.cap((0, -0.44, 1.05), (0, -0.72, 1.17), 0.24, 0.185, HIDE, 'neck', mat='fur'); m.cap((0, -0.72, 1.17), (0, -0.93, 1.29), 0.185, 0.145, HIDE, 'neck2', mat='fur')
    e((0, -0.63, 0.96), (0.055, 0.17, 0.15), 'neck', rot=(28, 0, 0), sub=2)
    e((0, -1.0, 1.32), (0.15, 0.155, 0.145), 'head'); m.cap((0, -1.06, 1.28), (0, -1.31, 1.075), 0.128, 0.102, HIDE, 'head', mat='fur'); e((0, -1.355, 1.045), (0.137, 0.1, 0.09), 'head', PINK, 'skin', (-35, 0, 0)); e((0, -0.945, 1.425), (0.085, 0.08, 0.06), 'head')
    m.cap((0, -1.04, 1.15), (0, -1.285, 0.975), 0.082, 0.082, HIDE, 'jaw', mat='fur')
    for sx in (1, -1):
        e((sx * 0.085, -1.02, 1.2), (0.065, 0.12, 0.1), 'head', rot=(-35, 0, 0), sub=2); e((sx * 0.1, -1.075, 1.395), (0.06, 0.07, 0.035), 'head', rot=(-20, sx * 24, 0), sub=2); e((sx * 0.07, -1.385, 1.065), (0.055, 0.055, 0.05), 'head', PINK, 'skin', sub=2)
    # ---- legs
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.225
        m.leg(f, (x, -0.47, 1.0), (x * 1.08, -0.24, 0.77), (x, -0.33, 0.43), 'chest', pole=(0, 1, 0)); m.bone(f + '4', (x, -0.33, 0.145), f + '3')
        m.leg(b, (x * 0.85, 0.52, 1.03), (x * 1.1, 0.42, 0.74), (x, 0.69, 0.49), 'body', pole=(0, -1, 0)); m.bone(b + '4', (x, 0.655, 0.145), b + '3')
        e((x * 1.02, -0.38, 0.88), (0.12, 0.17, 0.2), f, rot=(-30, 0, 0)); m.cap((x * 1.08, -0.255, 0.76), (x, -0.33, 0.45), 0.105, 0.066, HIDE, f + '2', mat='fur')
        e((x, -0.342, 0.425), (0.068, 0.07, 0.075), f + '3', sub=2); m.cap((x, -0.335, 0.41), (x, -0.33, 0.17), 0.052, 0.05, HIDE, f + '3', mat='fur'); e((x, -0.33, 0.135), (0.063, 0.066, 0.055), f + '4', sub=2); m.cap((x, -0.33, 0.13), (x, -0.355, 0.085), 0.06, 0.066, HIDE, f + '4', mat='fur')
        e((x * 0.98, 0.53, 0.86), (0.14, 0.23, 0.28), b, rot=(8, 0, 0)); m.cap((x * 1.05, 0.5, 0.74), (x, 0.67, 0.52), 0.145, 0.07, HIDE, b + '2', mat='fur')
        e((x, 0.69, 0.49), (0.058, 0.075, 0.075), b + '3', sub=2); m.cap((x, 0.685, 0.47), (x, 0.66, 0.17), 0.055, 0.051, HIDE, b + '3', mat='fur'); e((x, 0.655, 0.135), (0.063, 0.066, 0.055), b + '4', sub=2); m.cap((x, 0.655, 0.13), (x, 0.63, 0.085), 0.06, 0.066, HIDE, b + '4', mat='fur')
        hoof(m, f + '4', x, -0.36, 0.072, 0.105, HOOF); hoof(m, b + '4', x, 0.625, 0.072, 0.105, HOOF)
    # ---- udder
    e((0, 0.33, 0.61), (0.16, 0.18, 0.13), 'body', PINK, 'skin')
    for sx in (1, -1):
        for y in (0.25, 0.41):
            m.cap((sx * 0.075, y, 0.52), (sx * 0.085, y, 0.435), 0.028, 0.02, dark(PINK, 0.88), 'body', fuse=None, mat='skin', n=6)
    m.fuse_tris = {'a': 4250}
    # ---- paint
    WARM = C('#d9bb95'); m.paint((0, 0.1, 0.6), (0.4, 0.75, 0.16), WARM, 0.5); m.paint((0, -0.62, 0.8), (0.2, 0.3, 0.2), WARM, 0.4)
    for y in (-0.34, 0.6):
        for sx in (1, -1):
            m.paint((sx * 0.22, y, 0.08), (0.14, 0.16, 0.26), C('#a88a68'), 0.75, 0.2)
    SP = [((0.32, 0.48, 1.06), 0.3), ((-0.33, -0.26, 1.03), 0.3), ((0.41, -0.06, 0.75), 0.2), ((-0.24, 0.72, 0.92), 0.27), ((0.24, -0.53, 1.12), 0.21), ((-0.41, 0.24, 0.72), 0.2), ((0.07, 0.1, 1.27), 0.23), ((-0.13, 0.42, 1.28), 0.17), ((0.24, -0.36, 0.72), 0.13)]
    HB = ('head', 'jaw', 'earL', 'earR', 'lidL', 'lidR'); on = lambda w, bs: sum(w.get(b, 0) for b in bs)

    def patch(p, w):
        q = 0.055 * noise.noise(p * 4.3 + Vector((3, 1, 7))) + 0.03 * noise.noise(p * 11)
        f = min((p - V(c)).length - r for c, r in SP) + q
        d = p.y + 0.6 * (p.z - 1.3) + 0.93 + q * 0.5                                   # the face, with a blaze down it
        return min(max(f, on(w, HB) - 0.4), max(d, 0.034 + 0.05 * smooth01((p.z - 1.3) / 0.1) + 0.3 * q - abs(p.x) - 0.3 * (1 - smooth01(on(w, HB) / 0.15))))
    nose = lambda p, w: max((p - Vector((0, -1.385, 1.0))).length - 0.168 + 0.012 * noise.noise(p * 14), 0.5 - on(w, HB))

    def recut(g, *sk):
        if g != 'a':
            return sk
        sk = cut(sk, patch, lambda c: [min(1, SPOT[i] * (0.25 + 0.75 * c[i] / HIDE[i])) for i in range(3)])
        sk = cut(sk, nose, lambda c: mix(PINK, light(PINK, 0.3), 0.25), 'skin')
        collar(sk[0], sk[1]); lip(m, sk[0], sk[1], sk[3], (0, -1.3, 0.995), 3, 92, 0.0075, C('#8a4a44')); return sk

    def collar(V_, F_):                                                                 # fitted to the neck it goes round, on a bone of its own
        bv = BVHTree.FromPolygons([tuple(v) for v in V_], F_); o = Vector((0, -0.725, 1.165)); ax = Vector((0, -0.8, 0.6)).normalized(); up = Vector((0, 0.6, 0.8)); n = 22; v, vc = [], []
        for k in range(n):
            a = math.tau * k / n; d = Vector((1, 0, 0)) * math.cos(a) + up * math.sin(a)
            for j, (s, h) in enumerate(((-1, 0.0), (-0.85, 0.02), (0.85, 0.02), (1, 0.0))):
                p0 = o + ax * (0.036 * s); hit = bv.ray_cast(p0 + d * 0.6, -d); q = hit[0] or p0 + d * 0.19; v.append(q + d * h); vc.append(RED_ if j in (1, 2) else dark(RED_, 0.6))
        m.mesh(v, [(k * 4 + j, k * 4 + j + 1, (k + 1) % n * 4 + j + 1, (k + 1) % n * 4 + j) for k in range(n) for j in range(3)], vc, 'collar', 'leather', 40, fix=True, tint=0.0)
        d = (Vector((1, 0, 0)) * math.cos(0.9) + up * math.sin(0.9)); q = bv.ray_cast(o + d * 0.6, -d)[0] + d * 0.022; s_ = ax.cross(d).normalized()          # the buckle, where the camera sees it
        m.torus(q, 0.042, 0.009, BRASS_, 'collar', rot=Matrix((s_, ax, s_.cross(ax))).transposed(), n=8, m=4, mat='brass')
    m.recut = recut
    BL = Vector((0, -0.8, 0.982)); m.bone('bell', BL, 'collar')
    # ---- the bell: stamped brass, a waist, a rolled lip, a clapper
    with m.keep():
        m.torus(BL + Vector((0, 0, -0.015)), 0.028, 0.009, BRASS_, 'bell', rot=(90, 0, 0), n=9, m=5, mat='brass')
        pc = m.lathe([(0, 0.0), (0.035, -0.004), (0.058, -0.025), (0.066, -0.075), (0.085, -0.13), (0.096, -0.148), (0.088, -0.158), (0.066, -0.14), (0, -0.07)], BRASS_, 'bell', base=BL + Vector((0, 0, -0.04)), n=14, mat='brass', thr=60, scale=(1, 0.84, 1))
        pc['vc'] = [dark(BRASS_, 0.35) if (v - BL).z < -0.105 and (v - BL).xy.length < 0.07 else light(BRASS_, 0.25) if (v - BL).z < -0.18 else BRASS_ for v in pc['v']]
        m.ball(BL + Vector((0, 0, -0.195)), 0.024, dark(BRASS_, 0.55), 'bell', mat='brass', sub=1)
    # ---- face
    LASH = C('#1c1416')
    for sx in (1, -1):
        lb = eye(m, sx, (sx * 0.121, -1.095, 1.315), 0.05, (sx * 0.86, -0.62, 0.22), iris='#4a2a18', white=C('#e9dcc4'), pupil=0.62, iris_r=0.98, lid=dark(SPOT, 0.9), lid_open=42, lid_tilt=-10, low=-50)
        for k in range(4):
            a = math.radians(-34 + 26 * k); s = Vector((0.62 * sx, 0.86, 0)).normalized(); d = Vector((sx * 0.86, -0.62, 0.22)).normalized(); q = d * math.cos(a) + s * math.sin(a)
            m.shard(Vector((sx * 0.121, -1.095, 1.315)) + q * 0.043 + Vector((0, 0, 0.033)), q + Vector((0, 0, 0.55)), (0, 0, 1), 0.042, 0.008, 0.005, 'spine', LASH, lb, mat='fur', curl=-0.3, closed=True)
        m.ell((sx * 0.062, -1.447, 1.075), (0.027, 0.012, 0.019), C('#7a3a38'), 'head', fuse=None, mat='skin', rot=(-35, sx * 30, 0), sub=1)
        m.ctube([(sx * 0.085, -0.945, 1.425), (sx * 0.17, -0.955, 1.455), (sx * 0.232, -1.0, 1.53), (sx * 0.222, -1.05, 1.615)], [0.041, 0.037, 0.026, 0.004], [C('#a98f68'), HORN, HORN, C('#4a3a34')], 'head', n=7, sub=2, mat='gloss', tint=0.0)
        # ears: a leaf held out level, pink inside
        eb = 'earL' if sx > 0 else 'earR'; bs = Vector((sx * 0.125, -0.925, 1.355)); d = Vector((sx * 0.95, 0.1, -0.2))
        m.shard(bs, d, (0, 0.5, 1), 0.29, 0.082, 0.03, 'quill', (SPOT, SPOT, dark(SPOT, 0.75)), eb, closed=True, soft=0.3, curl=0.12)
        m.shard(bs + d.normalized() * 0.04 + Vector((0, -0.026, 0.002)), d, (0, -1, 0.25), 0.21, 0.056, 0.004, 'quill', (dark(PINK, 0.7), PINK, light(PINK, 0.2)), eb, mat='skin', tint=0.0, curl=-0.03)
        for k in range(2):
            m.shard(bs + d.normalized() * (0.06 + 0.05 * k) + Vector((0, -0.03, -0.01)), d + Vector((0, -0.5, -0.5 + 0.4 * k)), (0, -1, 0), 0.09, 0.018, 0.01, 'lock', (HIDE, HIDE, light(HIDE, 0.3)), eb, closed=True)
    for i, (x, y, L, a) in enumerate(((0, -1.0, 0.15, 0), (0.045, -0.99, 0.13, 0.4), (-0.045, -0.99, 0.13, -0.4), (0.02, -0.955, 0.12, 0.9), (-0.025, -0.955, 0.12, -0.8), (0.0, -0.96, 0.16, 0.15))):      # a forelock, slept on
        m.shard((x, y, 1.45), (a, -0.95, -0.12 + 0.16 * (i % 3)), (0, -0.3, 1), L, 0.036, 0.022, 'lock', (HIDE, light(HIDE, 0.1), light(HIDE, 0.35)), 'head', closed=True, soft=0.5, curl=0.3, bend=0.2 * (1 if i % 2 else -1), lift=0.35)
    with m.keep():                                                                       # a daisy, not finished yet
        a = Vector((-0.085, -1.33, 0.985)); m.bone('daisy', a, 'jaw'); b_ = a + Vector((-0.15, -0.09, -0.045)); d = (b_ - a).normalized(); s = d.orthogonal().normalized()
        m.ctube([a - d * 0.03, a + d * 0.09 + Vector((0, 0, 0.022)), b_], [0.008, 0.007, 0.006], C('#6fa03a'), 'daisy', n=4, sub=2, mat='fur')
        fd = (d + Vector((0, -0.3, 0.8))).normalized(); s = fd.orthogonal().normalized(); u = fd.cross(s)
        for k in range(8):
            q = s * math.cos(math.tau * k / 8) + u * math.sin(math.tau * k / 8); m.shard(b_ + q * 0.012, q + fd * 0.12, fd, 0.05, 0.017, 0.005, 'quill', (C('#f2ead8'), C('#fffaf0'), C('#ffffff')), 'daisy', mat='fur')
        m.ball(b_ + fd * 0.006, 0.021, C('#f0b01e'), 'daisy', sub=1)
    # ---- tail and the odd wisp of hair
    m.ctube(TL[:4], [0.05, 0.032, 0.024, 0.02], [HIDE, HIDE, dark(HIDE, 0.92), dark(HIDE, 0.85)], bones=['tail1', 'tail2', 'tail3', 'tail4'], n=6, sub=2, mat='fur')
    for k in range(9):
        a = k * 2.4; r = 0.35 if k else 0; m.shard((0, 0.94, 0.64 - 0.007 * k), (r * math.cos(a), r * math.sin(a), -1), (math.cos(a), math.sin(a), 0), 0.25 - 0.008 * k, 0.034, 0.026, 'lock', (SPOT, dark(SPOT, 0.85), light(SPOT, 0.12)), 'tail4', closed=True, soft=0.5, curl=0.12, bend=0.1 * (-1) ** k)
    for sx in (1, -1):
        for nm, y in (('legFL' if sx > 0 else 'legFR', -0.305), ('legBL' if sx > 0 else 'legBR', 0.68)):
            c = SPOT if y < 0 else mix(HIDE, C('#a88a68'), 0.5); m.shard((sx * 0.225, y, 0.185), (0, 0.42, -1), (0, 1, 0.3), 0.085, 0.045, 0.024, 'lock', (c, c, dark(c, 0.85)), nm + '4', closed=True)
    # ---------------------------------------------------------------- motion
    m.spring('bell', BL + Vector((0, 0, -0.2)), f=1.9, damp=0.16, limit=26, gain=0.7)
    for i, b in enumerate(('tail2', 'tail3', 'tail4')):
        m.spring(b, TL[i + 2], f=1.8 - 0.1 * i, damp=0.28, limit=34)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, (sx * 0.4, -0.9, 1.3), f=4.5, damp=0.25, limit=30)
    HG = ('bell',)

    def chew(t, n, k=1.0):                                                               # round, not up and down
        return {'jaw': P(loc=(0.016 * k * sn(t * n), 0, 0), rot=((4.5 + 4.5 * sn(t * n, 0.25)) * k, 0, 5 * k * sn(t * n)))}

    def flick(t, at, b, w=0.02):
        a = bump(t, at - w, at, at + w) + 0.7 * bump(t, at + w, at + 2 * w, at + 3.4 * w); s = 1 if b == 'earL' else -1
        return {b: P(rot=(-18 * a, s * -26 * a, s * 34 * a))}

    def idle(t):            # breathes, chews, shifts her weight, sees off a fly
        br = sn(t * 2); w = sn(t); k = pulse(t, 0.52, 0.6, 0.74, 0.84)
        return merge({'body': P(loc=(0.014 * w, 0, 0.004 * br), rot=(0, 0.7 * w, 0)), 'chest': P(s=(1 + 0.014 * br, 1, 1 + 0.008 * br)), 'neck': P(rot=(1.5 * br, 0, 5 * k)), 'neck2': P(rot=(1.2 * sn(t * 2, -0.12), 0, 7 * k)), 'head': P(rot=(2 * sn(t, 0.2) - 4 * k, 4 * k, 6 * k)),
                      'tail1': P(rot=(4, 0, 0)), 'tail2': P(rot=(0, 26 * sn(t * 2) * (0.35 + 0.65 * bump(t, 0.1, 0.35, 0.62)), 0)), 'tail3': P(rot=(0, 20 * sn(t * 2, -0.12), 0))},
                     chew(t, 6), flick(t, 0.3, 'earL'), flick(t, 0.46, 'earR', 0.016), flick(t, 0.88, 'earR'), lids(t, 0.22, 0.6, 0.93, w=0.022, deg=95))
    m.play('idle', 3.6, idle, True, HG)

    def graze(t):           # down, a step forward to reach, tear, tear, tear, up again with a mouthful
        g = smooth01(t / 0.17) * (1 - smooth01((t - 0.83) / 0.16)); f = pulse(t, 0.03, 0.13, 0.85, 0.95); n = 6; u = max(0.0, min(1.0, (t - 0.18) / 0.64)); on_ = pulse(t, 0.15, 0.2, 0.78, 0.84)
        c = u * n; j = c % 1.0; tug = on_ * bump(j, 0.5, 0.68, 0.98); op = on_ * bump(j, 0.04, 0.28, 0.5); sw = on_ * math.sin(u * math.tau)
        p = {'body': P(loc=(0, -0.03 * g, -0.045 * g), rot=(4 * g, 0, 0)), 'chest': P(rot=(9 * g, 0, 0), s=(1 + 0.01 * sn(t * 3), 1, 1)), 'neck': P(rot=(31 * g - 2.5 * tug, 0, 7 * sw)), 'neck2': P(rot=(38 * g, 0, 5 * sw), loc=(0, -0.03 * g, 0.015 * g)),
             'head': P(rot=(-42 * g - 11 * tug + 5 * op, 0, 5 * sw + 6 * tug)), 'jaw': P(rot=(16 * op, 0, 0)), 'tail1': P(rot=(4, 0, 0)), 'tail2': P(rot=(0, 24 * sn(t * 3) * (0.3 + 0.7 * bump(t, 0.3, 0.5, 0.75)), 0)), 'tail3': P(rot=(0, 16 * sn(t * 3, -0.12), 0))}
        lift = 0.07 * (bump(t, 0.03, 0.08, 0.13) + bump(t, 0.85, 0.9, 0.95)); l2 = 0.05 * (bump(t, 0.05, 0.1, 0.15) + bump(t, 0.83, 0.88, 0.93)); f2 = pulse(t, 0.05, 0.15, 0.83, 0.93)
        return merge(p, place(m, 'legFL', -0.2 * f, lift, -9 * f + 240 * lift, 200 * lift, glide=-0.05 * f), place(m, 'legFR', 0.12 * f2, l2, 6 * f2 + 200 * l2, 160 * l2, glide=0.03 * f2),
                     chew(t, 10, 1 - pulse(t, 0.1, 0.17, 0.82, 0.88)), flick(t, 0.33, 'earR', 0.013), flick(t, 0.58, 'earL', 0.013), flick(t, 0.72, 'earR', 0.012), lids(t, 0.12, 0.45, 0.78, w=0.015, deg=95))
    m.play('graze', 6.0, graze, True, HG)

    WD, WF = 1.1, 0.62; WS = stride(m, 'move', WD, WF, 1.2)

    def move(t):            # four beats: left hind, left fore, right hind, right fore; the head nods and the bell keeps time
        g = trot(m, t, (('legBL', 0.0), ('legFL', 0.25), ('legBR', 0.5), ('legFR', 0.75)), WF, WS, 0.1, (52, 40), 1.0, toe=30)
        return merge(g, {'body': P(loc=(0.018 * sn(t, 0.1), 0, -0.022 + 0.011 * sn(t * 2, 0.12)), rot=(0.9 * sn(t * 2, 0.3), 2.2 * sn(t, 0.18), 1.8 * sn(t, -0.05))), 'chest': P(rot=(0, -1.6 * sn(t, 0.05), -2.6 * sn(t, -0.05))),
                         'neck': P(rot=(5 + 3 * sn(t * 2, 0.02), 0, 1.4 * sn(t))), 'neck2': P(rot=(3 + 2.5 * sn(t * 2, -0.06), 0, 0)), 'head': P(rot=(-3 - 3.5 * sn(t * 2, -0.02), 0, 0)), 'tail1': P(rot=(5, 0, 0)), 'tail2': P(rot=(0, 11 * sn(t), 0)),
                         'earL': P(rot=(0, 5 * sn(t * 2), 0)), 'earR': P(rot=(0, -5 * sn(t * 2), 0))}, chew(t, 2, 0.7))
    m.play('move', WD, move, True, HG)

    RD, RF = 0.5, 0.3; RS = stride(m, 'run', RD, RF, 4.6)

    def run(t):             # everything a cow has, none of it practised: hind pair, fore pair, all four in the air, tail up like a pump handle
        g = trot(m, t, (('legBL', 0.0), ('legBR', 0.12), ('legFL', 0.44), ('legFR', 0.57)), RF, RS, 0.17, (84, 66), 0.95, toe=42, gl=0.42)
        a = sn(t, 0.0); q = math.cos((t - 0.2) * math.tau)
        return merge(g, {'body': P(loc=(0, 0, -0.035 - 0.045 * math.cos((t - 0.36) * 2 * math.tau) * 0.6 + 0.02 * math.cos((t - 0.94) * math.tau)), rot=(-6.5 * q, 2 * a, 0)), 'chest': P(rot=(-7 * math.cos((t - 0.14) * math.tau) - 2, 0, 1.5 * a)),
                         'neck': P(rot=(-6 + 9 * math.cos((t - 0.12) * math.tau), 0, 0)), 'neck2': P(rot=(-4 + 6 * math.cos((t - 0.06) * math.tau), 0, 0)), 'head': P(rot=(-7 + 4 * math.cos(t * math.tau), 3 * a, 0)), 'jaw': P(rot=(10 + 4 * a, 0, 0)), 'lids': P(rot=(-16, 0, 0)),
                         'tail1': P(rot=(88 + 8 * a, 0, 0)), 'tail2': P(rot=(28, 12 * a, 0)), 'tail3': P(rot=(-10, 14 * sn(t, -0.2), 0)), 'earL': P(rot=(0, 14 * a, 30)), 'earR': P(rot=(0, -14 * a, -30))})
    m.play('run', RD, run, True, HG)

    def attack(t):          # chin in, back a step, then the whole of her behind the forehead
        w = pulse(t, 0.0, 0.2, 0.26, 0.38); k = snap(t, 0.28, 0.42) * (1 - seg(t, 0.55, 1.0)); up = bump(t, 0.38, 0.5, 0.85)
        p = {'body': P(loc=(0, 0.13 * w - 0.3 * k, -0.05 * w - 0.02 * k), rot=(4 * w - 3 * up, 0, 0)), 'chest': P(rot=(9 * w + 2 * k - 6 * up, 0, 0)), 'neck': P(rot=(26 * w + 20 * k - 22 * up, 0, 0)), 'neck2': P(rot=(16 * w + 12 * k - 16 * up, 0, 0)),
             'head': P(rot=(12 * w + 18 * k - 14 * up, 5 * up, 0)), 'jaw': P(rot=(12 * up, 0, 0)), 'lids': P(rot=(40 * k * (1 - up), 0, 0)), 'earL': P(rot=(0, 0, 34 * max(w, k))), 'earR': P(rot=(0, 0, -34 * max(w, k))), 'tail1': P(rot=(30 * k, 0, 0)), 'tail2': P(rot=(20 * k, 0, 0))}
        s = seg(t, 0.24, 0.4) * (1 - seg(t, 0.7, 0.95)); l = 0.1 * bump(t, 0.22, 0.31, 0.41) + 0.06 * bump(t, 0.7, 0.82, 0.95)
        return merge(p, place(m, 'legFL', -0.32 * s, l, -8 * s + 300 * l, 200 * l), place(m, 'legFR', -0.03 * s, 0, 3 * s, 0), place(m, 'legBL', 0, 0, 9 * k, 14 * k), place(m, 'legBR', 0, 0, 9 * k, 14 * k))
    m.play('attack', 0.7, attack, False, HG)

    def hit(t):
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.32, 1.0))
        return {'body': P(loc=(0.03 * k, 0.07 * k, -0.045 * k), rot=(-2 * k, 3.5 * k, 3 * k)), 'chest': P(rot=(-4 * k, 0, 4 * k)), 'neck': P(rot=(-12 * k, 0, 8 * k)), 'neck2': P(rot=(-10 * k, 0, 8 * k)), 'head': P(rot=(-10 * k, 8 * k, 8 * k)), 'jaw': P(rot=(14 * k, 0, 0)), 'lids': P(rot=(72 * k, 0, 0)),
                'earL': P(rot=(0, 0, 32 * k)), 'earR': P(rot=(0, 0, -32 * k)), 'tail1': P(rot=(24 * k, 0, 0))}
    m.play('hit', 0.36, hit, False, HG)

    def death(t):           # the knees go, she leans, and the field shakes a little
        a = seg(t, 0.02, 0.24); r = max(0.0, min(1.0, (t - 0.18) / 0.36)) ** 1.9; bo = bump(t, 0.54, 0.62, 0.72); hd = seg(t, 0.4, 0.66); tw = math.sin((t - 0.6) * 34) * 9 * pulse(t, 0.58, 0.62, 0.64, 0.86); fl = seg(t, 0.42, 0.72)
        p = {'body': P(loc=(0.42 * r, 0.02 * a, -0.16 * a * (1 - r) - 0.615 * r + 0.035 * bo), rot=(7 * a * (1 - r), 84 * r - 4 * bo, 3 * r)), 'chest': P(rot=(5 * a * (1 - r), 2 * r, 0), s=(1, 1, 1)), 'neck': P(rot=(-12 * a * (1 - r) + 6 * hd, 9 * r, -9 * r + 14 * hd)), 'neck2': P(rot=(-10 * a * (1 - r) + 6 * hd, 0, -8 * r + 16 * hd)),
             'head': P(rot=(-14 * a * (1 - r) + 6 * hd, 0, 7 * hd)), 'jaw': P(rot=(12 * a - 6 * hd, 0, 3 * r)), 'lids': P(rot=(50 * a + 62 * seg(t, 0.62, 0.8), 0, 0)), 'earL': P(rot=(0, -14 * r, 0)), 'earR': P(rot=(0, -40 * r + 14 * bo, 0)), 'tail1': P(rot=(18 * r, 0, 0)), 'tail2': P(rot=(20 * r, -20 * r, 0)), 'tail3': P(rot=(12 * r, -16 * r, 0))}
        m.droop(p, (('tail1', TL[1], (-0.1, 0.55, -0.83)), ('tail2', TL[2], (-0.3, 0.4, -0.86)), ('tail3', TL[3], (-0.75, 0.62, -0.2)), ('tail4', TL[4], (-0.98, 0.15, -0.05))), fl)
        return lying(p, m, r, (a, a * 0.7), tw=tw)
    m.play('death', 1.35, death, False)


# ------------------------------------------------------------------ mon_sheep
# A till-roll fleece, curled in the wash. The end of the roll has come loose.

def curl(m, p, n, R_, turn, cols, w, rc=0.3, bone='body', turns=1.75, ph=0.0):
    """One curl of the fleece: a ribbon wound up like a till roll, domed over the skin. rc = how round the skin is under it."""
    n = n.normalized(); s = n.orthogonal().normalized(); u = n.cross(s); N = max(10, int(8.4 * turns)); wd = R_ / (turns + 0.62); v, vc, f = [], [], []
    for i in range(N + 1):
        k = i / N; a = ph + turn * math.tau * turns * k; r = (R_ - wd * 0.5) * (1 - k) + wd * 0.12 * k; d = s * math.cos(a) + u * math.sin(a); fat = min(1.0, 0.25 + k * 5)
        for off, h in ((0.56 * fat, -0.02), (0.06, 0.5 * fat), (-0.52 * fat, 0.0)):
            q = max(0.0, r + off * wd); v.append(p + d * q + n * (0.55 * R_ * (1 - (min(q, R_) / R_) ** 2) - q * q / (2 * rc) + h * wd * 0.95 - R_ * (0.12 + 0.42 * smooth01((q / R_ - 0.72) / 0.28)))); vc.append(cols[1] if h > 0.1 else cols[0])
    for i in range(N):
        a, b = i * 3, i * 3 + 3
        for j in (0, 1):
            q = (a + j, a + j + 1, b + j + 1, b + j); f.append(q if turn < 0 else q[::-1])
    k = len(v); v.append(v[N * 3 + 1] + n * wd * 0.12); vc.append(cols[1]); f += [(N * 3, N * 3 + 1, k)[::1 if turn < 0 else -1], (N * 3 + 1, N * 3 + 2, k)[::1 if turn < 0 else -1]]
    nn = (v[f[3][1]] - v[f[3][0]]).cross(v[f[3][2]] - v[f[3][0]])
    if nn.dot(n) < 0:
        f = [q[::-1] for q in f]
    return m.mesh(v, f, vc, bone, 'fur', 60, w=[w] * len(v), nb=(n, 0.3))


@stock('mon_sheep', tris=9000, size=0.8)
def mon_sheep(m):
    WOOL = C('#efe5cc'); WOOL2 = C('#fff8e6'); DEEP = C('#d8c8a4'); FACE = C('#4d4140'); FACE2 = C('#6d5c56'); HOOF = C('#241f22'); PINK = C('#c98a80'); YEL = C('#f6c21c')
    m.keep_col(HOOF, PINK); m.slim = True; m.rates = dict(idle=24, graze=20, move=30, run=30, attack=30); m.wsmooth = 6; m.toe = 0.035; m.ao = 0.5; m.planted = {'idle', 'graze', 'attack', 'hit'}
    m.bone('body', (0, 0.12, 0.47)); m.bone('chest', (0, -0.06, 0.48), 'body'); m.bone('neck', (0, -0.24, 0.52), 'chest'); m.bone('head', (0, -0.37, 0.63), 'neck'); m.bone('jaw', (0, -0.43, 0.575), 'head')
    m.bone('earL', (0.075, -0.4, 0.67), 'head'); m.bone('earR', (-0.075, -0.4, 0.67), 'head'); m.bone('tag', (0.215, -0.395, 0.615), 'earL'); m.bone('tail', (0, 0.4, 0.55), 'body')
    m.bone('woolL', (0, 0.05, 0.46), 'body'); m.bone('woolR', (0, 0.05, 0.46), 'body'); m.bone('woolT', (0, 0.12, 0.42), 'body'); m.bone('woolF', (0, -0.12, 0.45), 'chest'); m.ao_free = {'woolF': 0.95}
    d_ = lambda c, r, b, col=FACE, rot=None, sub=2: m.ell(c, r, col, b, mat='fur', rot=rot, sub=sub)
    # ---- what is under the wool: neck, head, legs
    m.cap((0, -0.2, 0.5), (0, -0.37, 0.62), 0.12, 0.085, FACE, 'neck', mat='fur'); d_((0, -0.405, 0.645), (0.088, 0.095, 0.085), 'head', sub=3); m.cap((0, -0.44, 0.632), (0, -0.565, 0.545), 0.075, 0.05, FACE, 'head', mat='fur'); d_((0, -0.58, 0.54), (0.055, 0.04, 0.042), 'head', FACE2)
    m.cap((0, -0.44, 0.575), (0, -0.55, 0.505), 0.045, 0.036, FACE, 'jaw', mat='fur'); m.ell((0, 0.05, 0.47), (0.15, 0.25, 0.13), FACE, 'body', mat='fur')
    for sx in (1, -1):
        d_((sx * 0.05, -0.43, 0.61), (0.04, 0.06, 0.05), 'head'); d_((sx * 0.055, -0.465, 0.685), (0.035, 0.04, 0.02), 'head', rot=(-20, sx * 20, 0))
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.125
        m.leg(f, (x, -0.235, 0.5), (x * 1.04, -0.13, 0.385), (x, -0.175, 0.205), 'chest', pole=(0, 1, 0)); m.bone(f + '4', (x, -0.175, 0.07), f + '3')
        m.leg(b, (x, 0.24, 0.52), (x * 1.06, 0.15, 0.375), (x, 0.305, 0.24), 'body', pole=(0, -1, 0)); m.bone(b + '4', (x, 0.275, 0.07), b + '3')
        d_((x, -0.18, 0.42), (0.05, 0.065, 0.075), f); m.cap((x * 1.04, -0.135, 0.38), (x, -0.175, 0.215), 0.055, 0.035, FACE, f + '2', mat='fur'); d_((x, -0.18, 0.205), (0.036, 0.037, 0.037), f + '3'); m.cap((x, -0.177, 0.195), (x, -0.175, 0.08), 0.028, 0.027, FACE, f + '3', mat='fur'); m.cap((x, -0.175, 0.07), (x, -0.187, 0.042), 0.033, 0.034, FACE, f + '4', mat='fur')
        d_((x, 0.22, 0.42), (0.058, 0.08, 0.1), b); m.cap((x * 1.06, 0.17, 0.37), (x, 0.295, 0.25), 0.062, 0.036, FACE, b + '2', mat='fur'); d_((x, 0.303, 0.24), (0.032, 0.04, 0.038), b + '3'); m.cap((x, 0.3, 0.23), (x, 0.277, 0.08), 0.029, 0.027, FACE, b + '3', mat='fur'); m.cap((x, 0.275, 0.07), (x, 0.263, 0.042), 0.033, 0.034, FACE, b + '4', mat='fur')
        hoof(m, f + '4', x, -0.19, 0.038, 0.055, HOOF); hoof(m, b + '4', x, 0.26, 0.038, 0.055, HOOF)
    # ---- the fleece: one soft loaf, then rolls all over it
    w_ = lambda c, r, b: m.ell(c, r, WOOL, b, fuse='w', mat='fur', sub=3)
    w_((0, 0.13, 0.475), (0.255, 0.3, 0.215), 'body'); w_((0, -0.12, 0.485), (0.235, 0.22, 0.205), 'chest'); w_((0, 0.3, 0.5), (0.2, 0.17, 0.175), 'body'); w_((0, -0.26, 0.55), (0.155, 0.1, 0.135), 'chest'); w_((0, 0.05, 0.4), (0.2, 0.3, 0.15), 'body')
    for sx in (1, -1):
        w_((sx * 0.125, 0.22, 0.385), (0.105, 0.14, 0.11), 'legBL' if sx > 0 else 'legBR'); w_((sx * 0.12, -0.175, 0.39), (0.1, 0.12, 0.105), 'legFL' if sx > 0 else 'legFR')
    m.ell((0, -0.355, 0.705), (0.1, 0.1, 0.06), WOOL, 'head', fuse='c', mat='fur'); m.ell((0, 0.44, 0.535), (0.06, 0.075, 0.06), WOOL, 'tail', fuse='t', mat='fur')
    m.fuse_tris = {'a': 1750, 'w': 760, 'c': 100, 't': 90}
    m.paint((0, -0.55, 0.56), (0.07, 0.09, 0.09), FACE2, 0.8, 0.3)

    def recut(g, V_, F_, C_, W_, N_, T_, FM):
        if g not in 'wct':
            lip(m, V_, F_, W_, (0, -0.56, 0.508), 18, 98, 0.0036, C('#1c1517')); return V_, F_, C_, W_, N_, T_, FM
        def loose(p, w):                                                                 # half of it hangs on the bones that swing late
            if g != 'w':
                return w
            q = smooth01(0.5 + p.x / 0.22); t = smooth01((p.z - 0.5) / 0.16); f = smooth01((-0.13 - p.y) / 0.12) * smooth01((p.z - 0.42) / 0.1); k = 0.55 + 0.35 * f
            o = {b: x * (1 - k) for b, x in w.items()}
            for b, x in (('woolF', f), ('woolT', t * (1 - f)), ('woolL', (1 - t) * q * (1 - f)), ('woolR', (1 - t) * (1 - q) * (1 - f))):
                if x > 0.03:
                    o[b] = o.get(b, 0) + k * x
            return o
        rnd = random.Random({'w': 11, 'c': 5, 't': 3}[g]); A = [((V_[f[1]] - V_[f[0]]).cross(V_[f[2]] - V_[f[0]])).length for f in F_]; pts = []
        lo, hi = {'w': (0.066, 0.108), 'c': (0.042, 0.052), 't': (0.04, 0.05)}[g]
        for go in range(4200 if g == 'w' else 500):
            f = rnd.choices(F_, A)[0]; a, b = rnd.random(), rnd.random()
            if a + b > 1:
                a, b = 1 - a, 1 - b
            p = V_[f[0]] * (1 - a - b) + V_[f[1]] * a + V_[f[2]] * b; n = (N_[f[0]] * (1 - a - b) + N_[f[1]] * a + N_[f[2]] * b).normalized()
            if n.z < (-0.45 if g == 'w' else -0.35) or (g == 'w' and p.y < -0.27 and abs(p.x) < 0.1 and p.z < 0.62) or (g == 'c' and (n.z < 0.0 or n.y > 0.35)):
                continue
            r = lerp(hi, lo, min(1.0, go / (900 if g == 'w' else 200))) * (0.92 + 0.16 * rnd.random())
            q = Vector((0, -0.2, 0.5)); s = (V((0, -0.37, 0.62)) - q); k = max(0.0, (p - q).dot(s) / s.dot(s))                # none half sunk in the neck: it would come loose when the neck stretches
            if g == 'w' and k > 0.2 and not (n.z > 0.5 and p.y > -0.31) and (p - q - s * k).length < 0.115 + 0.12 * r:
                continue
            if g == 'w' and go > 2000:                                                    # small ones for the gaps
                r = 0.046 + 0.01 * rnd.random()
            if any((p - q).length < (r + s) * ((0.6 if go > 2000 else 0.63) if g == 'w' else 0.74) for q, s in pts):
                continue
            pts.append((p, r)); w = near(V_, W_, p); warm = rnd.random()
            c1 = mix(WOOL, WOOL2, 0.35 + 0.65 * rnd.random()); c0 = mix(DEEP, C('#d6b9a0'), warm * 0.5)
            curl(m, p, n, r, 1 if rnd.random() < 0.5 else -1, (c0, c1), loose(p, w), rc=0.17 if g == 'w' else 0.07, ph=rnd.random() * 6.28, turns=1.9 if r > 0.075 else 1.6 if r > 0.062 else 1.3)
        C_ = [mix(c, DEEP, 0.55) for c in C_]; W_ = [loose(V_[i], w) for i, w in enumerate(W_)]; print('MON curls %s %d' % (g, len(pts)))
        return V_, F_, C_, W_, N_, T_, FM
    m.recut = recut; m.coat_tris = 3600
    # ---- face
    for sx in (1, -1):
        eye(m, sx, (sx * 0.071, -0.468, 0.65), 0.03, (sx * 0.84, -0.6, 0.18), iris='#e8bf4a', white=C('#f2e6c8'), pupil=0.3, iris_r=0.95, slit=-1.1, lid=FACE, lid_open=40, lid_tilt=-14, low=-48)
        m.ell((sx * 0.024, -0.617, 0.552), (0.011, 0.006, 0.008), C('#1b1517'), 'head', fuse=None, mat='fur', rot=(-30, sx * 30, 0), sub=1)
        eb = 'earL' if sx > 0 else 'earR'; bs = Vector((sx * 0.07, -0.395, 0.672)); d = Vector((sx * 0.95, 0.05, -0.32))
        m.shard(bs, d, (0, 0.5, 1), 0.185, 0.046, 0.018, 'quill', (FACE, FACE, dark(FACE, 0.8)), eb, closed=True, soft=0.3, curl=0.16)
        m.shard(bs + d.normalized() * 0.025 + Vector((0, -0.016, 0)), d, (0, -1, 0.25), 0.135, 0.031, 0.003, 'quill', (dark(PINK, 0.6), PINK, light(PINK, 0.15)), eb, mat='fur', tint=0.0, curl=-0.05)
    with m.keep():
        # ---- the ear tag, a price and a barcode on it
        q = m.bones['tag'][0]; m.box(q + Vector((0, -0.012, -0.03)), (0.052, 0.008, 0.066), YEL, 'tag', rot=(0, 0, 8), bevel=0.004, mat='paper')
        for k, wd in enumerate((0.005, 0.003, 0.007, 0.003, 0.005)):
            m.box(q + Vector((-0.017 + 0.0085 * k, -0.018, -0.042)), (wd, 0.003, 0.03), C('#2a2224'), 'tag', rot=(0, 0, 8), mat='paper')
        m.ball(q + Vector((0, -0.017, -0.006)), 0.0065, C('#c8281e'), 'tag', mat='paper', sub=1)
        # ---- the loose end of the roll: paper, print on it, and the pink stripe that says it is nearly finished
        m.bone('end', (-0.225, 0.2, 0.52), 'woolR'); m.bone('end2', (-0.262, 0.235, 0.41), 'end'); path = [(-0.2, 0.17, 0.565), (-0.243, 0.2, 0.52), (-0.262, 0.215, 0.46), (-0.262, 0.23, 0.4), (-0.268, 0.245, 0.345), (-0.29, 0.255, 0.305), (-0.312, 0.25, 0.29)]; v, vc, vw = [], [], []
        for i, p in enumerate(path):
            for j in range(4):
                v.append(V(p) + Vector((0.004, 0.062 * (j / 3 - 0.5), 0.01 * (j / 3 - 0.5)))); vc.append(C('#e8747c') if j == 2 and i > 1 else C('#fffaf0')); t = smooth01((i - 1.5) / 2); vw.append({'end': 1 - t, 'end2': t})
        m.sheet(v, [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(6) for j in range(3)], vc, 'end', 'paper', 0.004, w=vw)
    # ---------------------------------------------------------------- motion
    for b, tip in (('woolL', (0.28, 0.05, 0.5)), ('woolR', (-0.28, 0.05, 0.5)), ('woolT', (0, 0.12, 0.74)), ('woolF', (0, -0.3, 0.58))):
        m.spring(b, tip, f=3.6, damp=0.14, limit=8)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, (sx * 0.24, -0.39, 0.61), f=4.6, damp=0.22, limit=42)
    m.spring('tag', (0.215, -0.4, 0.55), f=3.2, damp=0.15, limit=50); m.spring('tail', (0, 0.52, 0.53), f=4.5, damp=0.2, limit=30); m.spring('end', (-0.262, 0.235, 0.41), f=2.4, damp=0.16, limit=40); m.spring('end2', (-0.31, 0.25, 0.29), f=2.8, damp=0.16, limit=45)
    HG = ('tag',)

    def chew(t, n, k=1.0):
        return {'jaw': P(loc=(0.008 * k * sn(t * n), 0, 0), rot=((5 + 5 * sn(t * n, 0.25)) * k, 0, 7 * k * sn(t * n)))}

    def flick(t, at, b, w=0.02):
        a = bump(t, at - w, at, at + w) + 0.7 * bump(t, at + w, at + 2 * w, at + 3.4 * w); s = 1 if b == 'earL' else -1
        return {b: P(rot=(-14 * a, s * -34 * a, s * 24 * a))}

    def idle(t):            # breathes quickly, chews quicker, looks at nothing
        br = sn(t * 3); k = pulse(t, 0.4, 0.46, 0.66, 0.74)
        return merge({'body': P(loc=(0.006 * sn(t), 0, 0.002 * br), rot=(0, 0.8 * sn(t), 0)), 'chest': P(s=(1 + 0.018 * br, 1, 1 + 0.01 * br)), 'neck': P(rot=(1.5 * sn(t * 2), 0, -10 * k)), 'head': P(rot=(2 * sn(t, 0.2) - 5 * k, -8 * k, -14 * k)), 'tail': P(rot=(0, 0, 26 * sn(t * 9) * bump(t, 0.7, 0.8, 0.94)))},
                     chew(t, 7), flick(t, 0.26, 'earR'), flick(t, 0.55, 'earL'), flick(t, 0.86, 'earR', 0.016), lids(t, 0.18, 0.43, 0.8, w=0.022, deg=95))
    m.play('idle', 3.0, idle, True, HG)

    def graze(t):           # nose down and steady: a sheep crops short and often
        g = smooth01(t / 0.14) * (1 - smooth01((t - 0.86) / 0.13)); f = pulse(t, 0.02, 0.11, 0.87, 0.96); n = 11; u = max(0.0, min(1.0, (t - 0.15) / 0.7)); on_ = pulse(t, 0.13, 0.17, 0.82, 0.87)
        j = (u * n) % 1.0; tug = on_ * bump(j, 0.45, 0.65, 0.98); op = on_ * bump(j, 0.04, 0.26, 0.48); sw = on_ * math.sin(u * math.tau)
        p = {'body': P(loc=(0, -0.012 * g, -0.03 * g), rot=(5 * g, 0, 0)), 'chest': P(rot=(9 * g, 0, 0)), 'neck': P(rot=(62 * g - 3 * tug, 0, 12 * sw), loc=(0, -0.025 * g, -0.02 * g)), 'head': P(rot=(-18 * g - 10 * tug + 4 * op, 0, 9 * sw), loc=(0, -0.025 * g, 0)), 'jaw': P(rot=(18 * op, 0, 0)), 'tail': P(rot=(0, 0, 24 * sn(t * 15) * bump(t, 0.4, 0.48, 0.6)))}
        l = 0.035 * (bump(t, 0.02, 0.065, 0.11) + bump(t, 0.87, 0.915, 0.96))
        return merge(p, place(m, 'legFL', -0.085 * f, l, -9 * f + 480 * l, 380 * l, glide=-0.02 * f), place(m, 'legFR', 0.03 * g, 0, 4 * g, 0), chew(t, 11, 1 - pulse(t, 0.08, 0.14, 0.85, 0.9)), flick(t, 0.31, 'earL', 0.014), flick(t, 0.6, 'earR', 0.014), flick(t, 0.74, 'earL', 0.013), lids(t, 0.1, 0.42, 0.7, w=0.016, deg=95))
    m.play('graze', 5.0, graze, True, HG)

    WD, WF = 0.6, 0.6; WS = stride(m, 'move', WD, WF, 1.1)

    def move(t):
        g = trot(m, t, (('legBL', 0.0), ('legFL', 0.25), ('legBR', 0.5), ('legFR', 0.75)), WF, WS, 0.055, (56, 42), 0.46, toe=30)
        return merge(g, {'body': P(loc=(0.008 * sn(t, 0.1), 0, -0.014 + 0.007 * sn(t * 2, 0.12)), rot=(1.2 * sn(t * 2, 0.3), 2.6 * sn(t, 0.18), 2.2 * sn(t, -0.05))), 'chest': P(rot=(0, -1.6 * sn(t, 0.05), -3 * sn(t, -0.05))),
                         'neck': P(rot=(4 + 5 * sn(t * 2, 0.02), 0, 2 * sn(t))), 'head': P(rot=(-3 - 5 * sn(t * 2, -0.02), 0, 0)), 'tail': P(rot=(0, 0, 9 * sn(t)))}, chew(t, 1, 0.5))
    m.play('move', WD, move, True, HG)

    RD, RF = 0.4, 0.25; RS = stride(m, 'run', RD, RF, 5.2)

    def run(t):             # bolts: all spring, ears flat, the roll coming off behind
        g = trot(m, t, (('legBL', 0.0), ('legBR', 1 / 12), ('legFL', 5 / 12), ('legFR', 0.5)), RF, RS, 0.12, (92, 70), 0.44, toe=44, gl=0.3)
        a = sn(t); q = math.cos((t - 0.17) * math.tau)
        return merge(g, {'body': P(loc=(0, 0, -0.012 + 0.03 * math.cos((t - 0.85) * math.tau) - 0.022 * math.cos((t - 0.33) * 2 * math.tau)), rot=(-10 * q, 2 * a, 0)), 'chest': P(rot=(-9 * math.cos((t - 0.1) * math.tau), 0, 0)),
                         'neck': P(rot=(-10 + 10 * math.cos((t - 0.1) * math.tau), 0, 0)), 'head': P(rot=(-6 + 8 * math.cos((t - 0.04) * math.tau), 0, 0)), 'jaw': P(rot=(13 + 5 * a, 0, 0)), 'lids': P(rot=(-16, 0, 0)), 'earL': P(rot=(0, 16 * a, 34)), 'earR': P(rot=(0, -16 * a, -34)), 'tail': P(rot=(30, 0, 20 * a)), 'end': P(rot=(34, 0, 0)), 'end2': P(rot=(16, 0, 0))})
    m.play('run', RD, run, True, HG)

    def attack(t):          # a stamp, a glare, and a small indignant butt
        w = pulse(t, 0.0, 0.2, 0.26, 0.38); k = snap(t, 0.3, 0.44) * (1 - seg(t, 0.55, 1.0)); up = bump(t, 0.44, 0.58, 0.9)
        p = {'body': P(loc=(0, 0.045 * w - 0.15 * k, -0.012 * w + 0.012 * bump(t, 0.28, 0.36, 0.46)), rot=(-5 * w + 5 * k - 2 * up, 0, 0)), 'chest': P(rot=(-6 * w + 7 * k - 4 * up, 0, 0)), 'neck': P(rot=(-18 * w + 34 * k - 22 * up, 0, 0)), 'head': P(rot=(34 * w + 34 * k - 26 * up, 0, 0)),
             'jaw': P(rot=(16 * up, 0, 0)), 'lids': P(rot=(26 * w + 40 * k * (1 - up), 0, 0)), 'earL': P(rot=(0, 0, 34 * max(w, k))), 'earR': P(rot=(0, 0, -34 * max(w, k))), 'tail': P(rot=(26 * k, 0, 0))}
        s = seg(t, 0.24, 0.42) * (1 - seg(t, 0.7, 0.95)); l = 0.04 * bump(t, 0.1, 0.24, 0.42) + 0.03 * bump(t, 0.7, 0.82, 0.95)
        return merge(p, place(m, 'legFL', -0.12 * s, l, -8 * s + 700 * l, 500 * l), place(m, 'legFR', -0.07 * s, 0.35 * l, -4 * s + 200 * l, 150 * l), place(m, 'legBL', 0, 0, 12 * k, 16 * k), place(m, 'legBR', 0, 0, 12 * k, 16 * k))
    m.play('attack', 0.6, attack, False, HG)

    def hit(t):
        k = snap(t, 0.0, 0.18) * (1 - seg(t, 0.32, 1.0))
        return {'body': P(loc=(0.018 * k, 0.045 * k, -0.03 * k), rot=(-3 * k, 6 * k, 5 * k)), 'chest': P(rot=(-6 * k, 0, 5 * k)), 'neck': P(rot=(-16 * k, 0, 10 * k)), 'head': P(rot=(-14 * k, 10 * k, 12 * k)), 'jaw': P(rot=(17 * k, 0, 0)), 'lids': P(rot=(76 * k, 0, 0)), 'earL': P(rot=(0, 0, 32 * k)), 'earR': P(rot=(0, 0, -32 * k)), 'tail': P(rot=(30 * k, 0, 0))}
    m.play('hit', 0.36, hit, False, HG)

    def death(t):           # goes over like a parcel, bounces once on the fleece
        a = seg(t, 0.02, 0.2); r = max(0.0, min(1.0, (t - 0.14) / 0.34)) ** 1.8; bo = bump(t, 0.48, 0.58, 0.7); hd = seg(t, 0.4, 0.66); tw = math.sin((t - 0.55) * 38) * 11 * pulse(t, 0.52, 0.57, 0.62, 0.86); fl = seg(t, 0.4, 0.66)
        p = {'body': P(loc=(0.2 * r, 0, 0.03 * a * (1 - r) - 0.235 * r + 0.035 * bo), rot=(-6 * a * (1 - r), 86 * r - 7 * bo, 6 * r)), 'neck': P(rot=(-16 * a * (1 - r) + 6 * hd, 10 * r, -10 * r + 45 * hd)), 'head': P(rot=(-16 * a * (1 - r), 0, -8 * r + 16 * hd)), 'jaw': P(rot=(14 * a - 7 * hd, 0, 0)),
             'lids': P(rot=(50 * a + 62 * seg(t, 0.62, 0.8), 0, 0)), 'earL': P(rot=(0, -10 * r, 70 * r)), 'earR': P(rot=(0, -46 * r + 20 * bo, 0)), 'tail': P(rot=(20 * r, 0, 0)), 'end': P(rot=(0, -24 * r, 0)), 'end2': P(rot=(0, -26 * r, 0))}
        return lying(p, m, r, (a * 0.6, a * 0.4), sag=18, tw=tw, low=14, dr=fl)
    m.play('death', 1.15, death, False)
