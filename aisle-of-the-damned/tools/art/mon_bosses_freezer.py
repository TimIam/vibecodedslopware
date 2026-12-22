"""The two lesser bosses of the Freezer Aisle (js/world.js dun_freezer_aisle): Rimejaw and Sister Slush.

Both are BModels (monlib_b.py). Two things are added here and switched on per model:
  m.seethru   {glass_ice: opacity}: pieces with that mat become a see-through material (nothing in the library is), so the
              shopping frozen into Rimejaw's plates and the slush in Sister Slush's drum can be seen
  m.dg        chains that hang are simulated with monlib_d.dangle and baked before the build
"""
import json, math, random, struct
import monlib, monlib_d
from monlib_b import *

GLASS = 'glass_ice'; monlib.MATS.setdefault(GLASS, (0.12, 0.0))


# ------------------------------------------------------------------ build wrapper
def _seethru(path, table):
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); rest = data[20 + jl:]
    for mt in js['materials']:
        for k, a in table.items():
            if mt['name'] == 'aotd_' + k:
                mt['alphaMode'] = 'BLEND'; pb = mt.setdefault('pbrMetallicRoughness', {}); pb['baseColorFactor'] = [1, 1, 1, a]; pb['metallicFactor'] = 0; pb['roughnessFactor'] = 0.12
    jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(jb) + len(rest)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + rest)


_before = monlib.build


def _build(m, out_dir=monlib.OUT, keep_scene=False):
    if getattr(m, 'dg', None):
        m.d = dict(dangles=[], post=[])
        for a, k in m.dg:
            monlib_d.dangle(m, *a, **k)
        monlib_d._bake_motion(m); del m.d
    st = _before(m, out_dir, keep_scene)
    if out_dir and getattr(m, 'seethru', None):
        _seethru(os.path.join(out_dir, m.name + '.glb'), m.seethru)
    return st


monlib.build = _build


# ------------------------------------------------------------------ shared bits
def icicle(m, p, d, L, r, bone, root, tip, n=5, mat='srfw_ice', sink=0.12, bend=None):
    """A lumpy icicle from p along d: snow-white at the root, clear blue in the middle, bright at the tip."""
    p, d = V(p), V(d).normalized(); p = p - d * L * sink; L = L * (1 + sink)
    pc = m.lathe([(r * 0.9, 0), (r, L * 0.1), (r * 0.72, L * 0.32), (r * 0.66, L * 0.42), (r * 0.36, L * 0.7), (0, L)], root, bone, base=p, axis=d, n=n, mat=mat, thr=45)
    pc['vc'] = [mix(root, tip, min(1, max(0, (v - p).dot(d) / L * 1.6))) for v in pc['v']]
    if bend:
        b_ = V(bend); pc['v'] = [v + b_ * L * max(0, (v - p).dot(d) / L) ** 2 for v in pc['v']]
    return pc


def mist(m, bone, at, seed, col=C('#e6f8ff'), n=5, glow=C('#58dcff'), mat=GLASS):
    """A small cloud and a few ice splinters, packed pea-sized at `at`: a clip blows the bone up to show it."""
    rnd = random.Random(seed); at = V(at)
    for i in range(n):
        o = V([rnd.uniform(-1, 1) for _ in range(3)]) * 0.016; m.ball(at + o, rnd.uniform(0.010, 0.017), col, bone, mat=mat, sub=1)
    for i in range(6):
        d = V([rnd.uniform(-1, 1) for _ in range(3)]).normalized(); m.cone(at + d * 0.012, at + d * 0.036, 0.0045, 0, glow, bone, n=3, mat='glow')


def carton(m, F, s, c, band, bone, mat='srfw_wax', lid=None):
    """A printed pack: box, a band round it, a pale label with a dot."""
    w, d, h = s; m.bx(F.p(0), s, c, bone, rot=F.R.to_4x4(), mat=mat, bevel=min(s) * 0.12)
    m.bx(F.p(0, 0, h * 0.22), (w * 1.03, d * 1.04, h * 0.2), band, bone, rot=F.R.to_4x4(), mat=mat, bevel=0)
    for y in (-1, 1):
        m.lathe([(w * 0.26, 0), (0, 0.004)], lid or C('#fff3d0'), bone, base=F.p(0, y * d * 0.52, -h * 0.14), axis=F.d(0, y, 0), n=8, mat=mat)


def turkey(m, F, s, bone, col=C('#f0a060'), mat='srfw_wax'):
    m.ball(F.p(0), 0.17 * s, col, bone, mat=mat, rot=F.R.to_4x4()); m.ball(F.p(0, -0.1 * s, 0.05 * s), 0.13 * s, light(col, 0.15), bone, mat=mat, sub=1)
    for sx in (1, -1):
        m.ball(F.p(sx * 0.13 * s, 0.05 * s, 0.05 * s), (0.07 * s, 0.09 * s, 0.07 * s), col, bone, mat=mat, sub=1); m.cone(F.p(sx * 0.14 * s, 0.1 * s, 0.07 * s), F.p(sx * 0.2 * s, 0.26 * s, 0.16 * s), 0.025 * s, 0.02 * s, C('#fff4dc'), bone, n=5, mat=mat)
        m.ball(F.p(sx * 0.205 * s, 0.27 * s, 0.17 * s), 0.035 * s, C('#fff4dc'), bone, mat=mat, sub=1)


def peas(m, F, s, bone, mat='srfw_wax'):
    G = C('#12a03a'); m.ell(F.p(0), (0.17 * s, 0.08 * s, 0.21 * s), G, bone, rot=F.R.to_4x4(), fuse=None, mat=mat, sub=2)
    m.bx(F.p(0, 0, 0.2 * s), (0.27 * s, 0.03 * s, 0.05 * s), light(G, 0.3), bone, rot=F.R.to_4x4(), mat=mat, bevel=0.006)
    for y in (-1, 1):
        for x, z in ((-0.05, 0.02), (0.05, 0.03), (0.0, -0.06)):
            m.ball(F.p(x * s, y * 0.075 * s, z * s), 0.036 * s, C('#a9e24c'), bone, mat=mat, sub=1)


def lolly(m, F, s, c1, c2, bone, mat='srfw_wax'):
    m.bx(F.p(0, 0, -0.17 * s), (0.04 * s, 0.022 * s, 0.2 * s), C('#dcb67c'), bone, rot=F.R.to_4x4(), mat=mat, bevel=0.004)
    pc = m.lathe([(0, 0), (0.075 * s, 0.01 * s), (0.08 * s, 0.17 * s), (0.055 * s, 0.25 * s), (0, 0.27 * s)], c1, bone, base=F.p(0, 0, -0.08 * s), axis=F.d(0, 0, 1), n=8, mat=mat, thr=60)
    pc['vc'] = [mix(c2, c1, 1.0 if (v - F.o).dot(F.d(0, 0, 1)) > 0.04 * s else 0.0) for v in pc['v']]


def cart(m, F, s, bone, wire=C('#c3ccd4'), red=C('#e2362e'), mat='srfw_wax'):
    """A shopping cart: tapered wire basket, chassis, four castors, a red handle and child-seat flap."""
    r = 0.014 * s; q = lambda x, y, z: F.p(x * s, y * s, z * s)
    def rod(a, b_, k=1.0, c=wire): m.cone(q(*a), q(*b_), r * k, r * k, c, bone, n=4, mat=mat, cap=False)
    def ring(z, w0, w1, y0, y1, k):
        P_ = [(-w0, y0, z), (w0, y0, z), (w1, y1, z), (-w1, y1, z)]
        for a, b_ in zip(P_, P_[1:] + P_[:1]): rod(a, b_, k)
        return P_
    top = ring(0.36, 0.2, 0.25, -0.42, 0.36, 1.7); mid = ring(0.2, 0.18, 0.22, -0.36, 0.33, 0.9); bot = ring(0.05, 0.16, 0.2, -0.3, 0.3, 1.3)
    for i in range(4):
        a, b_, c, d = top[i], top[(i + 1) % 4], bot[i], bot[(i + 1) % 4]; n = 4 if i % 2 == 0 else 6
        for k in range(n):
            u = k / n; rod([a[j] + (b_[j] - a[j]) * u for j in range(3)], [c[j] + (d[j] - c[j]) * u for j in range(3)], 0.8)
    for k in range(1, 5): rod((-0.17, -0.3 + 0.12 * k, 0.05), (0.17, -0.3 + 0.12 * k, 0.05), 0.8)
    for sx in (1, -1):
        rod((sx * 0.19, 0.3, 0.05), (sx * 0.2, 0.38, -0.22), 1.7); rod((sx * 0.2, 0.38, -0.22), (sx * 0.15, -0.36, -0.22), 1.7); rod((sx * 0.25, 0.36, 0.36), (sx * 0.24, 0.5, 0.42), 1.8)
        for y, x in ((0.34, 0.2), (-0.34, 0.15)):
            m.cyl(q(sx * x - 0.02, y, -0.29), q(sx * x + 0.02, y, -0.29), 0.06 * s, C('#26262c'), bone, n=8, mat=mat); rod((sx * x, y, -0.22), (sx * x, y, -0.29), 2.2)
    m.cone(q(-0.27, 0.5, 0.42), q(0.27, 0.5, 0.42), 0.032 * s, 0.032 * s, red, bone, n=6, mat=mat)
    m.bx(q(0, 0.35, 0.24), (0.4 * s, 0.02 * s, 0.2 * s), red, bone, rot=F.R.to_4x4(), mat=mat, bevel=0.006)


# ------------------------------------------------------------------ boss_rimejaw
QUAD = ('FL', 'FR', 'HL', 'HR')


@model('boss_rimejaw', tris=26500, size=2.6)
def boss_rimejaw(m):
    """Half bear, half walrus, all glacier. It has been grazing the frozen section so long that the section grew onto its back:
    turkeys, peas, lollies and somebody's whole cart, still in the ice. The jaw is a trap of icicles; it breathes frost."""
    b(m); m.seethru = {GLASS: 0.36}
    HIDE = C('#39436a'); HIDED = C('#1b2040'); BELLY = C('#77708f'); PAD = C('#a37a90'); PADD = C('#8f6584'); GUM = C('#8e2242'); MOUTH = C('#1a0c22')
    ICE = C('#4fb4ea'); ICED = C('#1c4c92'); ICEL = C('#d8f4ff'); SNOW = C('#f3f8fc'); SNOWD = C('#a9c8de'); FROST = C('#c3d6ea'); GLOW = C('#58dcff')
    m.keep_col(PAD, SNOW, ICE); m.wsmooth = 46; m.cavity = 0.5; m.hue = 0.07; m.noise = 0.12; m.ao = 0.42; m.cool = 0.16
    H_ = 'srfw_hide'; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    # ---- bones
    HD = V((0, -1.42, 1.36))
    m.bone('body', (0, 0.85, 0.92)); m.bone('chest', (0, 0.12, 1.12), 'body'); m.bone('neck', (0, -0.78, 1.36), 'chest'); m.bone('head', (0, -1.12, 1.36), 'neck'); m.bone('jaw', (0, -1.2, 1.14), 'head')
    m.bone('eyes', HD + V((0, -0.4, 0.2)), 'head'); m.bone('browL', HD + V((0.24, -0.36, 0.33)), 'head'); m.bone('browR', HD + V((-0.24, -0.36, 0.33)), 'head'); m.bone('throat', (0, -1.42, 1.08), 'head')
    m.bone('tail', (0, 1.55, 0.72), 'body'); m.bone('fluke', (0, 1.88, 0.5), 'tail'); m.bone('cart', (0.05, 0.02, 2.3), 'chest')
    for k in range(6): m.bone('br%d' % k, (0, -1.5, 1.1), 'head')
    pts = {}
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        for f, hp, kn, an in (('F', (0.66, -0.42, 1.16), (0.98, -0.16, 0.68), (0.95, -0.5, 0.2)), ('H', (0.5, 0.98, 0.86), (0.76, 0.66, 0.5), (0.7, 1.02, 0.15))):
            q = lambda p: V((sx * p[0], p[1], p[2])); nm = f + s_; m.bone('leg' + nm, q(hp), 'chest' if f == 'F' else 'body'); m.bone('shin' + nm, q(kn), 'leg' + nm); m.bone('foot' + nm, q(an), 'shin' + nm); pts[nm] = (q(hp), q(kn), q(an), sx)
    m.sole = (0.34, 0.12)
    # ---- the hide: a hump like a hill, a low heavy head, arms like a bear and a seal's behind
    g = m.group('hide', voxel=0.034, tris=6200, smooth=6)
    m.ell((0, -0.32, 1.42), (0.86, 0.72, 0.74), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.3, 1.16), (0.8, 0.86, 0.72), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.95, 0.94), (0.68, 0.76, 0.62), HIDE, 'body', fuse=g, mat=H_)
    m.ell((0, 1.45, 0.72), (0.36, 0.44, 0.34), HIDE, 'body', fuse=g, mat=H_); m.ell((0, 0.1, 0.78), (0.66, 0.9, 0.42), HIDE, 'chest', fuse=g, mat=H_)
    m.ell((0, -0.86, 1.32), (0.62, 0.46, 0.56), HIDE, 'neck', fuse=g, mat=H_); m.ell((0, -0.9, 1.02), (0.46, 0.4, 0.34), HIDE, 'neck', fuse=g, mat=H_)
    for nm in QUAD:
        hp, kn, an, sx = pts[nm]; F_ = nm[0] == 'F'; k = 1.0 if F_ else 0.86
        m.ell(hp + V((sx * 0.06, 0, 0)), (0.36 * k, 0.4 * k, 0.42 * k), HIDE, 'leg' + nm, fuse=g, mat=H_); m.tube([hp, hp.lerp(kn, 0.55) + V((sx * 0.05, 0, 0)), kn], [0.34 * k, 0.33 * k, 0.27 * k], HIDE, 'leg' + nm, fuse=g, mat=H_, n=12)
        m.tube([kn, kn.lerp(an, 0.5), an + V((0, 0, 0.02))], [0.27 * k, 0.27 * k, 0.24 * k], HIDE, 'shin' + nm, fuse=g, mat=H_, n=12)
        m.ell(an + V((sx * 0.02, -0.14, -0.04)), (0.31 * k, 0.36 * k, 0.17), HIDE, 'foot' + nm, fuse=g, mat=H_)
        for i in range(4):
            x = (-0.21 + 0.14 * i) * k; y = -0.4 * k - 0.05 * (1 - abs(i - 1.5) / 1.5); m.ell(an + V((x + sx * 0.02, y, -0.07)), (0.095 * k, 0.15 * k, 0.11), HIDE, 'foot' + nm, fuse=g, mat=H_, sub=1)
            c = an + V((x * 1.06 + sx * 0.02, y - 0.1, -0.06)); m.tube([c, c + V((0, -0.13, 0.03)), c + V((0, -0.27, -0.04)), c + V((0, -0.33, -0.115))], [0.058 * k, 0.052 * k, 0.03 * k, 0.004], ICEL if i % 2 else ICE, 'foot' + nm, fuse=None, mat=I_, n=5, sub=1, thr=50)
    m.tube([(0, 1.6, 0.66), (0, 1.8, 0.52), (0, 1.95, 0.44)], [0.26, 0.17, 0.12], HIDE, 'tail', fuse=g, mat=H_, n=10)
    for sx in (1, -1):                                                         # the tail flippers
        m.tube([(sx * 0.03, 1.9, 0.46), (sx * 0.2, 2.1, 0.38), (sx * 0.4, 2.28, 0.4)], [0.12, 0.15, 0.09], HIDE, 'fluke', fuse=g, mat=H_, n=10)
        m.tube([(sx * 0.12, 2.05, 0.38), (sx * 0.16, 2.28, 0.34), (sx * 0.2, 2.46, 0.36)], [0.1, 0.11, 0.06], HIDE, 'fluke', fuse=g, mat=H_, n=8)
    m.sculpt(g, s_ridge(3.2, 0.022, seed=4)); m.sculpt(g, s_lumps(2.0, 0.035, seed=9))
    for y, r_, a in ((-0.95, 0.5, 0.032), (0.55, 0.62, 0.022), (1.3, 0.5, 0.028)): m.sculpt(g, s_wrinkle((0, y, 1.0), (0, 1, 0.25), 0.15, a, r_))
    for nm in QUAD: m.sculpt(g, s_wrinkle(pts[nm][1], (0, 0, 1), 0.11, 0.02, 0.3)); m.sculpt(g, s_wrinkle(pts[nm][2] + V((0, 0, 0.08)), (0, 0, 1), 0.08, 0.018, 0.24))
    m.paint((0, 0.1, 0.55), (0.75, 1.4, 0.42), BELLY, 0.7, group=g); m.paint((0, -0.9, 0.86), (0.5, 0.5, 0.34), BELLY, 0.75, group=g)
    m.paint((0, 0.2, 2.0), (1.0, 1.6, 0.72), FROST, 0.55, hard=0.3, group=g)
    for nm in QUAD: m.paint(pts[nm][2] + V((0, -0.1, -0.1)), (0.5, 0.6, 0.3), HIDED, 0.75, group=g)
    m.paint((0, 2.2, 0.4), (0.6, 0.45, 0.3), HIDED, 0.7, group=g)
    for x, y, z, r_ in ((0.75, 0.35, 1.25, 0.16), (0.8, 0.1, 1.05, 0.1), (-0.78, 0.5, 1.1, 0.14), (-0.62, 1.1, 1.1, 0.12), (0.62, 1.0, 1.15, 0.1), (-0.85, -0.2, 1.3, 0.1)): m.paint((x, y, z), (r_,) * 3, C('#93b4e2'), 0.8, group=g)      # freezer burn
    # ---- the head
    g = m.group('head', voxel=0.022, tris=3000, smooth=5)
    m.ell(HD + V((0, 0.06, 0.04)), (0.46, 0.44, 0.4), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((0, 0.3, 0.02)), (0.44, 0.3, 0.42), HIDE, 'head', fuse=g, mat=H_); m.cap(HD + V((-0.28, -0.26, 0.24)), HD + V((0.28, -0.26, 0.24)), 0.13, 0.13, HIDE, 'head', fuse=g, mat=H_)
    m.ell(HD + V((0, -0.34, 0.02)), (0.24, 0.26, 0.2), HIDE, 'head', fuse=g, mat=H_)
    for sx in (1, -1):
        m.ell(HD + V((sx * 0.21, -0.46, -0.08)), (0.215, 0.2, 0.16), PAD, 'head', fuse=g, mat=H_); m.ell(HD + V((sx * 0.36, -0.2, -0.1)), (0.16, 0.24, 0.17), HIDE, 'head', fuse=g, mat=H_)
        m.ell(HD + V((sx * 0.43, 0.1, 0.32)), (0.13, 0.07, 0.15), HIDE, 'head', rot=(0, sx * 28, 0), fuse=g, mat=H_)
    m.ell(HD + V((0, -0.58, 0.1)), (0.13, 0.09, 0.085), C('#33203c'), 'head', fuse=g, mat=H_)
    m.sculpt(g, s_wrinkle(HD + V((0, -0.3, 0.36)), (0, 0.4, 1), 0.075, 0.016, 0.3)); m.sculpt(g, s_lumps(6, 0.012, seed=3))
    m.paint(HD + V((0, -0.6, 0.1)), (0.16, 0.12, 0.1), C('#33203c'), 0.95, group=g); m.paint(HD + V((0, -0.2, -0.32)), (0.5, 0.5, 0.16), MOUTH, 0.9, group=g); m.paint(HD + V((0, -0.3, 0.3)), (0.2, 0.3, 0.14), HIDED, 0.6, group=g); m.paint(HD + V((0, 0.1, 0.45)), (0.6, 0.5, 0.2), FROST, 0.6, group=g)
    for sx in (1, -1):
        m.paint(HD + V((sx * 0.43, 0.05, 0.36)), (0.08, 0.06, 0.09), PAD, 0.8, group=g); m.paint(HD + V((sx * 0.22, -0.4, 0.17)), (0.16, 0.12, 0.13), C('#191c40'), 0.92, group=g)
        for i in range(7): a = rad(20 + 47 * i); m.paint(HD + V((sx * 0.22 + 0.11 * math.cos(a), -0.68, -0.06 + 0.08 * math.sin(a))), (0.022, 0.05, 0.022), PADD, 1.0, group=g)
    # eyes: small, deep, lit from inside; frozen eyebrows that act
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        eyeball(m, HD + V((sx * 0.22, -0.4, 0.165)), 0.078, (sx * 0.28, -1, 0.42), 'eyes', glow=GLOW, lid=HIDED, lid_ang=sx * 26, lid_drop=0.42, lidmat=H_, bag=0.14); rivet(m, HD + V((sx * 0.24, -0.483, 0.196)), (sx * 0.28, -1, 0.42), 0.022, MOUTH, 'eyes', mat=H_)
        bp = HD + V((sx * 0.24, -0.38, 0.33))
        for i in range(6):
            u = i / 5; icicle(m, bp + V((sx * (-0.16 + 0.34 * u), 0.02, -0.03 + 0.05 * u)), (sx * (0.35 + 0.9 * u), -0.62, 0.35 + 0.35 * u), 0.2 + 0.08 * (i % 2) + 0.06 * u, 0.055, 'brow' + s_, SNOW, ICEL, mat=S_)
    # icicle whiskers: a frozen walrus moustache
    rnd = random.Random(11)
    for sx in (1, -1):
        for i in range(9):
            u = i / 8; a = rad(-78 + 150 * u); p = HD + V((sx * (0.22 + 0.21 * math.sin(a)), -0.5 - 0.17 * math.cos(a), -0.2 + 0.05 * abs(u - 0.4)))
            icicle(m, p, (sx * math.sin(a) * 0.32, -0.2 * math.cos(a) - 0.05, -1), 0.13 + 0.1 * (i % 2) + rnd.uniform(0, 0.05) + 0.12 * (u > 0.75), 0.042, 'head', SNOW, ICE)
        with m.paintfn(lambda v, c: mix(mix(PAD, ICEL, 0.7), ICE, min(1, max(0, (1.2 - v.z) * 1.4))) if v.z > 0.42 else SNOW):                    # the tusks
            m.tube([HD + V((sx * 0.4, -0.42, -0.1)), HD + V((sx * 0.45, -0.56, -0.42)), HD + V((sx * 0.45, -0.72, -0.76)), HD + V((sx * 0.38, -0.94, -1.02 if sx > 0 else -0.92))], [0.105, 0.115, 0.085, 0.012 if sx > 0 else 0.05], ICE, 'head', fuse=None, mat=I_, n=7, sub=3, thr=40)
        m.lathe([(0.12, 0), (0.155, 0.02), (0.15, 0.09), (0.11, 0.12)], SNOW, 'head', base=HD + V((sx * 0.4, -0.42, -0.1)), axis=(sx * 0.1, -0.4, -1), n=8, mat=S_, thr=180)
    # ---- the jaw: a shovel of dark gum set all round with icicles
    J = V((0, -1.2, 1.09)); g = m.group('jaw', voxel=0.022, tris=900, smooth=4)
    m.ell(J + V((0, -0.3, -0.2)), (0.35, 0.46, 0.13), HIDE, 'jaw', fuse=g, mat=H_); m.ell(J + V((0, -0.62, -0.17)), (0.27, 0.17, 0.13), HIDE, 'jaw', fuse=g, mat=H_)
    m.sculpt(g, s_bulge(J + V((0, -0.35, -0.04)), (0.24, 0.34, 0.1), -0.08)); m.paint(J + V((0, -0.35, -0.06)), (0.3, 0.42, 0.09), GUM, 0.95, group=g); m.paint(J + V((0, -0.4, -0.34)), (0.4, 0.5, 0.12), BELLY, 0.8, group=g)
    for i in range(13):
        a = rad(-118 + 236 * i / 12); p = J + V((0.31 * math.sin(a), -0.34 - 0.4 * math.cos(a), -0.12)); L = (0.36, 0.22, 0.3, 0.18)[i % 4] * (0.7 if abs(i - 6) > 4 else 1.0)
        icicle(m, p, (0.75 * math.sin(a), -0.75 * math.cos(a), 1), L, 0.06, 'jaw', SNOW, ICEL if i % 2 else ICE)
    for i in range(6): a = rad(-75 + 30 * i); icicle(m, J + V((0.27 * math.sin(a), -0.38 - 0.36 * math.cos(a), -0.26)), (0.1 * math.sin(a), -0.1, -1), 0.2 + 0.13 * ((i * 5) % 3) / 2, 0.045, 'jaw', SNOW, ICE)      # a beard of them
    m.tube([J + V((0, -0.12, -0.1)), J + V((0, -0.4, -0.02)), J + V((0.03, -0.62, -0.04)), J + V((0.07, -0.76, -0.12))], [0.11, 0.13, 0.11, 0.05], C('#5a86d8'), 'jaw', fuse=None, mat=W_, n=8, sub=2)      # blue from all the slush
    m.ball((0, -1.27, 1.1), (0.19, 0.12, 0.12), GLOW, 'throat', mat='glow', sub=2)
    # ---- the coat: a frosted ruff round neck and shoulders
    FURC = C('#2c3458')
    def flow(p, n): return V((p.x * 0.7, 0.55 if p.y > -0.6 else 0.25, -0.8))
    def region(p, n):
        if n.z < -0.35: return 0
        a = 1.0 if -1.12 < p.y < -0.42 else 0.55 if -0.42 <= p.y < 0.1 and p.z > 0.9 else 0.0
        return a if p.z > 0.72 else 0
    m.scatter('hide', 300, 0.4, 0.085, flow, region=region, lift=0.34, bend=0.55, seed=5, spacing=0.12, col=FURC, tip=C('#b4cbe2'), root=0.6, soft=0.45, mat=H_, vary=0.35)
    m.scatter('hide', 110, 0.24, 0.06, lambda p, n: V((p.x * 0.3, 0.2, -1)), region=lambda p, n: 1.0 if 0.3 < p.z < 0.62 and p.y < 1.3 else 0, lift=0.25, bend=0.4, seed=8, spacing=0.11, col=FURC, tip=C('#9fb8dc'), mat=H_)
    m.scatter('head', 60, 0.2, 0.05, lambda p, n: V((p.x, 0.9, -0.2)), region=lambda p, n: 1.0 if p.y > HD.y + 0.02 and p.z > HD.z else 0, lift=0.4, bend=0.4, seed=9, spacing=0.09, col=FURC, tip=C('#dcebf8'), mat=H_)
    # ---- the glacier on its back
    def slab(c, s, rot, bone, seed, low=ICED, hot=True, n=6):
        F = Fr(c, rot); w, d, h = s
        cuts = [((0, -d * 0.5, h * 0.12), (0, -0.9, 0.5)), ((w * 0.4, 0, h * 0.18), (0.85, 0, 0.55)), ((-w * 0.32, 0, h * 0.26), (-0.72, 0, 0.72))]
        m.chunk(c, s, ICE, bone, rot=F.R.to_4x4(), cuts=cuts, n=n, seed=seed, mat=GLASS, bevel=0.022, low=low, edge=1.9, depth=(0.05, 0.14))
        for j in range(5):                                                     # rooted in a broken collar of darker ice
            u = (j - 2) / 2; m.chunk(F.p(u * w * 0.46, (0.1 if j % 2 else -0.16) * d, -h * (0.4 + 0.05 * (j % 2))), (w * 0.34, d * 1.05, h * (0.42 - 0.12 * abs(u))), mix(ICED, ICE, 0.25 * (j % 2)), bone, rot=(F.R @ Euler((0, u * 0.5, 0.3 * (j % 2))).to_matrix()).to_4x4(), n=5, seed=seed + 50 + j, mat=I_, bevel=0.016, low=dark(ICED, 0.4), edge=1.7)
        return F
    A = slab((0.03, -0.36, 2.32), (0.95, 0.52, 1.08), (-20, 4, 6), 'chest', 3); turkey(m, Fr(A.p(-0.16, -0.12, 0.06), A.R @ Euler((0.4, 0.3, 0.5)).to_matrix()), 1.05, 'chest'); lolly(m, Fr(A.p(0.24, -0.16, 0.3), A.R @ Euler((0, 0.5, 0)).to_matrix()), 1.5, C('#ff2a50'), C('#ffd23a'), 'chest')
    B = slab((-0.08, 0.34, 2.12), (1.0, 0.5, 0.98), (-26, -6, -5), 'chest', 14); carton(m, Fr(B.p(-0.26, 0.06, 0.2), B.R @ Euler((0, -0.35, 0.3)).to_matrix()), (0.32, 0.15, 0.46), C('#ff7a10'), C('#1c56b8'), 'chest'); peas(m, Fr(B.p(0.24, 0.06, 0.12), B.R @ Euler((0, 0.4, 0)).to_matrix()), 1.2, 'chest')
    D_ = slab((0.05, 0.98, 1.72), (0.8, 0.42, 0.74), (-34, 5, 8), 'body', 25); carton(m, Fr(D_.p(0.0, 0.03, 0.14), D_.R @ Euler((0, 0.25, 0)).to_matrix()), (0.46, 0.13, 0.38), C('#e01828'), C('#f6e6a0'), 'body')
    E_ = slab((0.0, 1.42, 1.28), (0.5, 0.3, 0.46), (-46, -4, 0), 'body', 31, n=5); lolly(m, Fr(E_.p(0, 0, 0.0), E_.R @ Euler((0, -0.4, 0)).to_matrix()), 0.8, C('#38c46a'), C('#ff9a2a'), 'body')
    for sx in (1, -1):
        a = slab((sx * 0.62, -0.2, 1.92), (0.56, 0.4, 0.66), (-16, sx * 38, sx * 10), 'chest', 40 + sx, n=5)
        if sx > 0: lolly(m, Fr(a.p(0, 0, 0.02), a.R), 0.95, C('#8a4ae0'), C('#ff7ac0'), 'chest')
        else: carton(m, Fr(a.p(0, 0, 0.02), a.R), (0.2, 0.2, 0.24), C('#f7efe0'), C('#ff6aa0'), 'chest')
        a = slab((sx * 0.6, 0.5, 1.62), (0.48, 0.34, 0.54), (-24, sx * 42, sx * 4), 'chest', 60 + sx, n=5)
        if sx > 0: carton(m, Fr(a.p(0, 0, 0.0), a.R), (0.2, 0.12, 0.26), C('#28a0d8'), C('#fff0c0'), 'chest')
        else: turkey(m, Fr(a.p(0, 0, 0.0), a.R), 0.7, 'chest')
        for i, (x, y, z, L, t) in enumerate(((0.84, -0.42, 1.62, 0.42, 60), (0.8, 0.12, 1.5, 0.36, 66), (0.68, 0.86, 1.28, 0.34, 58), (0.46, 1.22, 1.22, 0.26, 40))):
            d = V((sx * math.sin(rad(t)), 0.35, math.cos(rad(t)))); crystalish(m, (sx * x, y, z), d, L, 0.12, 'chest' if y < 0.7 else 'body', ICED, ICE, ICEL, I_, 5)
    cart(m, Fr((0.1, 0.0, 2.86), (-34, 14, 24)), 1.02, 'cart')
    # ---- snow in every hollow
    g = m.group('snow', voxel=0.032, tris=2000, smooth=5)
    for x, y, z, r_, bn in ((0.4, -0.55, 2.02, (0.26, 0.24, 0.13), 'chest'), (-0.42, -0.52, 2.04, (0.24, 0.26, 0.14), 'chest'), (0, -0.72, 1.94, (0.32, 0.2, 0.14), 'chest'), (0.35, 0.05, 1.96, (0.28, 0.24, 0.12), 'chest'), (-0.4, 0.05, 1.92, (0.24, 0.26, 0.13), 'chest'), (0.1, 0.72, 1.7, (0.42, 0.2, 0.12), 'chest'), (-0.36, 0.98, 1.44, (0.2, 0.28, 0.1), 'body'), (0.42, 1.0, 1.42, (0.18, 0.26, 0.1), 'body'), (0, 1.26, 1.42, (0.26, 0.16, 0.09), 'body')):
        m.ell((x, y, z), r_, SNOW, bn, fuse=g, mat=S_)
    for q, w in ((A, 0.24), (B, 0.26), (D_, 0.2)):                               # a cap on each peak
        h = {id(A): 0.44, id(B): 0.41, id(D_): 0.31}[id(q)]; bn = 'body' if q is D_ else 'chest'
        m.ell(q.p(0.03, 0, h), (w, 0.17, 0.09), SNOW, bn, rot=q.R.to_4x4(), fuse=g, mat=S_); m.ell(q.p(-0.16, -0.06, h - 0.07), (w * 0.6, 0.15, 0.08), SNOW, bn, rot=q.R.to_4x4(), fuse=g, mat=S_)
    m.ell(HD + V((0.0, 0.04, 0.42)), (0.3, 0.24, 0.1), SNOW, 'head', fuse=g, mat=S_); m.ell(HD + V((0.12, -0.12, 0.39)), (0.18, 0.12, 0.07), SNOW, 'head', fuse=g, mat=S_)
    m.sculpt(g, s_lumps(5, 0.03, seed=6)); m.paint((0, 0.2, 1.2), (1.5, 2.5, 0.62), SNOWD, 0.7, group=g)
    # a yellow markdown sticker nobody dared to peel off
    m.stud('hide', (0.7, 0.75, 1.1), (1, 0.15, 0.35), lambda p, n: burst(m, p + n * 0.02, n, 0.2, C('#ffd42a'), C('#d3202c'), 'body', k=10, th=0.02, mat=W_))
    for k in range(6): mist(m, 'br%d' % k, (0, -1.4, 1.1), 70 + k, col=C('#ffffff'), n=4, mat=S_)

    # ---- motion
    small = {'br%d' % k: P(s=0.3) for k in range(6)}
    L4 = lambda p: legs(m, merge(small, p), sides=QUAD)
    def breath(t, n=6, reach=2.7, wide=19, aim=0.0):
        out = {}
        for k in range(n):
            u = (t + k / n) % 1.0; s = max(0.02, (4 + wide * u ** 0.7) * (1 - seg(u, 0.72, 1.0)))
            out['br%d' % k] = P(loc=(0.14 * math.sin(k * 2.4) * u, -0.1 - reach * u, -(0.3 + aim) * u), rot=(200 * u, 90 * k, 140 * u), s=s)
        return out
    def idle(t):
        return L4({'body': T(0.03 * sn(t), 0, -0.02 + 0.02 * sn(t * 2), 0.8 * sn(t * 2, 0.1), 1.2 * sn(t), 0), 'chest': P(rot=(1.4 * sn(t * 2, 0.05), 0.8 * sn(t), 2 * sn(t, 0.2)), s=(1 + 0.02 * sn(t * 2), 1, 1 + 0.022 * sn(t * 2))),
            'neck': R(-3 * sn(t * 2, 0.12), 0, 6 * sn(t, 0.1)), 'head': R(2 * sn(t * 2, 0.3), 5 * sn(t, 0.3), 8 * sn(t, 0.15)), 'jaw': R(15 + 6 * sn(t * 2, 0.2), 0, 3 * sn(t * 3)), 'throat': P(s=1 + 0.2 * sn(t * 2, 0.2)),
            'browL': R(-7 * sn(t, 0.4), 0, 0), 'browR': R(9 * sn(t, 0.1), 0, 0), 'tail': R(5 * sn(t * 2, 0.3), 0, 14 * sn(t * 2)), 'fluke': R(8 * sn(t * 2, 0.1), 0, 12 * sn(t * 2, -0.2)), 'cart': R(1.2 * sn(t * 2, 0.4), 1.5 * sn(t * 2), 0)})
    m.clip('idle', 3.2, idle)
    PH = {'HL': 0.0, 'FL': 0.22, 'HR': 0.5, 'FR': 0.72}
    def move(t):
        p = {'body': T(0.05 * sn(t, 0.1), 0, -0.05 + 0.045 * sn(t * 2, 0.1), 3 * sn(t * 2, 0.3), 4 * sn(t, 0.1), -4 * sn(t)), 'chest': R(-3 * sn(t * 2, 0.15), -5 * sn(t, 0.35), 8 * sn(t, 0.2)), 'neck': R(5 + 5 * sn(t * 2, 0.35), 0, -5 * sn(t, 0.25)),
             'head': R(-4 - 5 * sn(t * 2, 0.45), 4 * sn(t), -5 * sn(t, 0.2)), 'jaw': R(18 + 8 * sn(t * 2, 0.2), 0, 0), 'tail': R(6 * sn(t * 2), 0, 20 * sn(t, 0.4)), 'fluke': R(10 * sn(t * 2, -0.2), 0, 22 * sn(t, 0.2)), 'cart': R(3 * sn(t * 2, 0.1), 4 * sn(t, 0.2), 0)}
        for k, ph in PH.items():
            p['@' + k] = feet_at(t + ph, 0.95 if k[0] == 'F' else 0.85, 0.24 if k[0] == 'F' else 0.17, 0.58, 12, 26)
        return L4(p)
    m.clip('move', 0.86, move)
    # rears up on its behind, then the whole freezer section comes down tusks first
    UP_ = {'body': T(0, 0.2, 0.08, -20, 0, 0), 'chest': R(-22, 0, 0), 'neck': R(-12, 0, 0), 'head': R(-8, 0, 0), 'jaw': R(34, 0, 0), '@FL': T(0.12, -0.35, 0.95, 40, 0, 0), '@FR': T(-0.12, -0.35, 0.85, 40, 0, 0), 'tail': R(20, 0, 0), 'browL': R(-14, 0, 0), 'browR': R(-14, 0, 0), 'cart': R(-8, 0, 0)}
    DN_ = {'body': T(0, -0.2, -0.1, 10, 0, 0), 'chest': R(13, 0, 0), 'neck': R(12, 0, 0), 'head': R(-4, 0, 0), 'jaw': R(20, 0, 0), '@FL': T(0.08, -0.32, 0, 0, 0, 0), '@FR': T(-0.08, -0.32, 0, 0, 0, 0), 'tail': R(-16, 0, 0), 'fluke': R(-14, 0, 0), 'browL': R(10, 0, 0), 'browR': R(10, 0, 0), 'cart': R(12, 0, 0)}
    def attack(t):
        p = seq(t, [(0, {}), (0.34, UP_, 'o'), (0.5, DN_, 'I'), (0.58, {**DN_, 'chest': R(9, 0, 0), 'cart': R(-6, 0, 0), 'jaw': R(4, 0, 0)}, 'o'), (0.68, DN_, 's'), (1, {})])
        u = seg(t, 0.44, 0.78)
        if 0 < u < 1: p = merge(p, {'br%d' % k: P(loc=((k - 2.5) * 0.45 * u, -0.5 - 0.5 * u, -0.72 + 0.2 * u), s=(4 + 15 * u) * (1 - u) + 0.03) for k in range(6)})
        return L4(p)
    m.clip('attack', 0.86, attack, False)
    m.clip('hit', 0.38, lambda t: L4(seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.03, -4, -3, 5), 'chest': R(-6, 0, 6), 'neck': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(26, 0, 0), 'cart': R(-12, 8, 0), 'tail': R(18, 0, 0), 'browL': R(-16, 0, 0), 'browR': R(-16, 0, 0)}, 'o'), (1, {})])), False)
    def roar(t, wild=1.0):
        q = sn(t * 6) * 1.4 * wild
        return L4(merge({'body': T(0, 0.12, -0.06, -4, q * 0.4, 0), 'chest': R(-7 + q * 0.5, 0, 6 * sn(t) * wild), 'neck': R(-4, 0, 10 * sn(t)), 'head': R(-8 + q, 6 * sn(t, 0.2), 8 * sn(t, 0.05)), 'jaw': R(38 + 2 * q, 0, 0), 'throat': P(s=1.35 + 0.15 * sn(t * 6)), 'browL': R(12, 0, 0), 'browR': R(12, 0, 0),
            'tail': R(22 + 3 * q, 0, 8 * sn(t * 2)), 'cart': R(3 * sn(t * 6), 4 * sn(t * 6, 0.25), 0), '@FL': T(0.14, -0.1, 0), '@FR': T(-0.14, -0.1, 0)}, breath(t, aim=1.25)))
    m.clip('cast', 1.5, roar)
    m.clip('rage', 2.0, lambda t: merge(idle(t), {'jaw': R(16, 0, 0), 'head': R(3 * sn(t * 8), 0, 0), 'chest': R(2 * sn(t * 4), 0, 0), 'throat': P(s=1.3), 'browL': R(14, 0, 0), 'browR': R(14, 0, 0), 'cart': R(3 * sn(t * 8), 0, 0)}))
    # the front goes first, the behind stays up a moment out of habit, then the cart gets out of the ice
    KN = {'body': T(0, -0.1, -0.04, 14, 0, 0), 'chest': R(10, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-16, 10, 8), 'jaw': R(22, 0, 0), 'legFL': R(-34, -30, 0), 'shinFL': R(-40, 0, 0), 'legFR': R(-30, 30, 0), 'shinFR': R(-44, 0, 0), 'footFL': R(60, 0, 0), 'footFR': R(60, 0, 0), 'tail': R(30, 0, 0)}
    FL_ = {'body': T(0.1, 0.0, -0.5, 1, 7, 3), 'chest': R(3, 5, -3), 'neck': R(14, 0, 8), 'head': R(-8, 24, 12), 'jaw': R(24, 0, 10), 'legFL': R(-50, -34, 0), 'shinFL': R(-28, 0, 0), 'legFR': R(-46, 34, 0), 'shinFR': R(-34, 0, 0), 'footFL': R(74, 0, 0), 'footFR': R(76, 0, 0), 'legHL': R(-40, -30, 0), 'shinHL': R(70, 0, 0), 'legHR': R(-38, 30, 0), 'shinHR': R(70, 0, 0), 'footHL': R(-30, 0, 0), 'footHR': R(-30, 0, 0), 'tail': R(-14, 0, 14), 'fluke': R(6, 0, 14), 'browL': R(-20, 0, 0), 'browR': R(-20, 0, 0)}
    def death(t):
        p = seq(t, [(0, {}), (0.1, {'body': T(0, 0.08, 0.02, -5, 0, 0), 'neck': R(-16, 0, 0), 'head': R(-16, 0, 0), 'jaw': R(38, 0, 0)}, 'o'), (0.34, KN, 'I'), (0.42, {**KN, 'body': T(0, -0.1, 0.0, 12, 0, 0)}, 'o'), (0.62, FL_, 'I'), (0.68, {**FL_, 'head': R(-14, 20, 12), 'body': T(0.1, 0, -0.46, 0, 6, 3)}, 'o'), (0.76, FL_, 'I'), (1, FL_)])
        d = seg(t, 0.62, 0.86); p['eyes'] = P(s=(1, 1, 1 - 0.93 * d)); p['throat'] = P(s=1 - 0.97 * d)
        p = merge(small, p); u = max(0.0, min(1.0, (t - 0.66) / 0.24))
        if u > 0:
            p['cart'] = P(); a = _wm(m, p, 'cart').translation; h = 3.0 * u * (1 - u); w = V((1.75, -0.5, 0.33)); q = a.lerp(w, u); put(m, p, 'cart', (q.x, q.y, a.z + (w.z - a.z) * u * u + h * 0.45), (34 * min(1, u * 1.5) + 0, -14 * u + 360 * u, 40 * u), 1.0)
        return p
    m.clip('death', 1.9, death, False)
    m.planted = {'idle', 'hit', 'cast', 'rage'}


def crystalish(m, p, d, L, r, bone, low, col, tip, mat, n=5):
    p, d = V(p), V(d).normalized(); pc = m.lathe([(r * 0.7, -L * 0.2), (r, L * 0.25), (r * 0.8, L * 0.6), (0, L)], col, bone, base=p, axis=d, n=n, mat=mat, thr=20)
    pc['vc'] = [mix(low, col, min(1, 2 * k)) if k < 0.5 else mix(col, tip, 2 * k - 1) for k in [max(0, min(1, (v - p).dot(d) / L)) for v in pc['v']]]
    return pc


# ------------------------------------------------------------------ boss_sister_slush
def drum(m, top, bone, pad):
    """The censer: a slush machine's drum on chains. Chrome lid and tray, a clear barrel, cherry slush glowing in it, a tap."""
    CH = C('#c9d4dc'); CHD = C('#56636f'); RED = C('#e2203c'); W_ = 'srfw_wax'; q = lambda x, y, z: V(top) + V((x, y, z))
    m.lathe([(0.02, 0.0), (0.05, -0.02), (0.06, -0.06), (0.15, -0.1), (0.23, -0.16), (0.25, -0.2), (0.25, -0.24), (0.2, -0.25)], CH, bone, base=q(0, 0, 0), n=14, mat=W_, thr=35)
    m.lathe([(0.19, -0.24), (0.215, -0.28), (0.215, -0.5), (0.19, -0.55)], C('#d9f2ff'), bone, base=q(0, 0, 0), n=14, mat=GLASS, thr=60)
    m.lathe([(0, -0.27), (0.12, -0.3), (0.185, -0.36), (0.19, -0.5), (0.15, -0.55), (0, -0.55)], RED, bone, base=q(0, 0, 0), n=12, mat='lamp', thr=180)
    m.lathe([(0.19, -0.54), (0.25, -0.55), (0.26, -0.6), (0.21, -0.65), (0.1, -0.69), (0.06, -0.76), (0, -0.78)], CH, bone, base=q(0, 0, 0), n=14, mat=W_, thr=35)
    for a in (30, 150, 270):
        c, s = math.cos(rad(a)), math.sin(rad(a)); m.cone(q(0.235 * c, 0.235 * s, -0.2), q(0.235 * c, 0.235 * s, -0.58), 0.018, 0.018, CHD, bone, n=5, mat=W_); m.cone(q(0.21 * c, 0.21 * s, -0.17), q(0.0, 0.0, 0.18), 0.009, 0.009, CHD, bone, n=4, mat=W_)
        icicle(m, q(0.2 * math.cos(rad(a + 50)), 0.2 * math.sin(rad(a + 50)), -0.62), (0, 0, -1), 0.16 + 0.05 * (a == 30), 0.03, bone, C('#ff9aac'), C('#ffd6de'))
    m.bx(q(0, -0.27, -0.6), (0.07, 0.1, 0.06), CHD, bone, mat=W_); m.cone(q(0, -0.31, -0.6), q(0, -0.31, -0.7), 0.026, 0.02, CH, bone, n=6, mat=W_); m.cone(q(0, -0.3, -0.57), q(0, -0.37, -0.44), 0.014, 0.014, CHD, bone, n=5, mat=W_); m.ball(q(0, -0.375, -0.43), 0.032, C('#ffd02a'), bone, mat=W_, sub=1)
    for i in range(3):
        a = math.tau * i / 3; m.bx(q(0.1 * math.cos(a), 0.1 * math.sin(a), -0.4), (0.2, 0.02, 0.1), C('#ffe3e8'), pad, rot=(0, 25, math.degrees(a)), mat=W_, bevel=0.006)


@model('boss_sister_slush', tris=26500, size=3.1)
def boss_sister_slush(m):
    """The last sister of the Slush Chapel. Her habit is dark ice down to the knee and blue raspberry from there, and it never
    decides which. A starched cornette frozen mid-flap, a halo of shards, the big cup, and a slush machine for a censer."""
    b(m); m.seethru = {GLASS: 0.4}; m.floor = False
    NAVY = C('#161d3e'); NAVD = C('#090c20'); MID = C('#24489a'); SLUSH = C('#2aa0f2'); SLUL = C('#a6e8ff'); CHER = C('#c3122f'); CHEL = C('#ff8a9c'); WHITE_ = C('#f2f7fc'); SHD = C('#9db9d8'); FACE = C('#b4d6e6'); FACED = C('#3e5f8c'); BLUEB = C('#1c48d0'); RED = C('#e2203c'); GLOW = C('#6fe6ff'); ICE = C('#86cdf2'); ICEL = C('#e2f7ff')
    m.keep_col(WHITE_, FACE, RED); m.wsmooth = 40; m.cavity = 0.55; m.hue = 0.06; m.ao = 0.45; m.cool = 0.14; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    NS = 6; ang = [rad(-90 + 60 * i) for i in range(NS)]                    # 0 = the front
    m.bone('body', (0, 0.02, 1.5)); m.bone('chest', (0, 0.02, 1.78), 'body'); m.bone('neck', (0, 0.0, 2.2), 'chest'); m.bone('head', (0, -0.04, 2.42), 'neck'); m.bone('jaw', (0, -0.1, 2.52), 'head'); m.bone('pool', (0, 0, 0))
    for i, a in enumerate(ang):
        m.bone('sk%d' % i, (0.34 * math.cos(a), 0.3 * math.sin(a), 1.02), 'body'); m.bone('hm%d' % i, (0.62 * math.cos(a), 0.56 * math.sin(a), 0.48), 'sk%d' % i)
    m.bone('halo', (0, 0.3, 2.92), 'neck'); m.bone('ring', (0, 0.3, 2.92), 'halo')
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('wing' + s_, (sx * 0.12, 0.02, 2.98), 'head'); m.bone('tip' + s_, (sx * 0.56, 0.0, 3.2), 'wing' + s_)
    for i, p in enumerate(((0, 0.2, 2.7), (0, 0.34, 2.1), (0, 0.5, 1.5))): m.bone('veil%d' % i, p, 'head' if i == 0 else 'veil%d' % (i - 1))
    AR = {1: [V((0.3, 0.0, 2.02)), V((0.62, -0.02, 1.68)), V((0.5, -0.46, 1.78))], -1: [V((-0.3, 0.0, 2.02)), V((-0.66, -0.12, 1.86)), V((-0.7, -0.58, 2.1))]}
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('arm' + s_, AR[sx][0], 'chest'); m.bone('fore' + s_, AR[sx][1], 'arm' + s_); m.bone('hand' + s_, AR[sx][2], 'fore' + s_)
    HR = V((-0.72, -0.72, 2.08)); m.bone('ch1', HR, 'handR'); m.bone('ch2', HR + V((0, 0, -0.34)), 'ch1'); m.bone('cen', HR + V((0, 0, -0.68)), 'ch2'); m.bone('pad', HR + V((0, 0, -1.1)), 'cen')
    for k in range(3): m.bone('br%d' % k, HR + V((0, 0, -0.98)), 'cen')

    def w_hab(p):
        out = {}; a = (math.atan2(p.y, p.x) - ang[0]) / math.tau * NS % NS; i = int(a) % NS; f = a - int(a); f = f * f * (3 - 2 * f)
        t1 = 1 - seg(p.z, 0.8, 1.35); t2 = 1 - seg(p.z, 0.2, 0.7); up = seg(p.z, 1.5, 1.85)
        out['chest'] = up; out['body'] = (1 - up) * (1 - t1)
        for k, q in ((i, 1 - f), ((i + 1) % NS, f)):
            out['sk%d' % k] = t1 * (1 - t2) * q; out['hm%d' % k] = t1 * t2 * q
        return {k: v for k, v in out.items() if v > 0.01} or {'body': 1.0}
    # ---- the habit: one bell of black ice, folds running down into slush
    g = m.group('habit', voxel=0.026, tris=6200, smooth=4)
    with m.weights(w_hab):
        m.lathe([(0, 0.03), (0.86, 0.03), (0.88, 0.14), (0.74, 0.42), (0.58, 0.8), (0.44, 1.15), (0.32, 1.48), (0.265, 1.68), (0.3, 1.86), (0.33, 2.02), (0.24, 2.16), (0.1, 2.24), (0, 2.24)], NAVY, 'body', n=28, fuse=g, mat=I_, scale=(1, 0.9, 1))
    m.sculpt(g, s_folds((0, 0, 0), 13, 0.075, 1.6, 0.15, wob=0.9, seed=3)); m.sculpt(g, s_folds((0, 0, 0), 29, 0.02, 1.1, 0.1, wob=1.4, seed=8)); m.sculpt(g, s_planes(7, 0.012, seed=5)); m.sculpt(g, s_wrinkle((0, 0, 1.66), (0, 0, 1), 0.075, 0.014, 0.26))
    def melt(P_, C_):
        a = np.arctan2(P_[:, 1], P_[:, 0]); e = 0.62 + 0.2 * np.sin(a * 5 + 1) + 0.12 * np.sin(a * 11) + 0.1 * vnoise(P_, 5, 4)      # ragged tide line
        k = 1 - sstep(P_[:, 2], e - 0.3, e + 0.05); k2 = 1 - sstep(P_[:, 2], 0.05, 0.34); rim = np.exp(-((P_[:, 2] - e - 0.03) / 0.035) ** 2) * 0.7
        C_ = C_ + (np.array(SLUSH) - C_) * (k * 0.95)[:, None]; C_ = C_ + (np.array(SLUL) - C_) * (k2 * 0.6)[:, None]; C_ = C_ + (np.array(SLUL) - C_) * rim[:, None]
        up = sstep(P_[:, 2], 1.1, 0.7) * (1 - k); return C_ + (np.array(MID) - C_) * (up * 0.45)[:, None]
    m.pattern(g, melt)
    # ---- the slush it stands in: a swirl with crests
    g = m.group('pool', voxel=0.032, tris=2000, smooth=4); n = 26
    for i in range(n):
        a = math.tau * i / n; r_ = 0.93 + 0.1 * math.sin(3 * a + 1); h = 0.11 + 0.07 * max(0, math.sin(4 * a)); m.ell((r_ * math.cos(a), r_ * math.sin(a) * 0.94, h * 0.45), (0.19, 0.16, h), SLUSH, 'pool', rot=(0, 0, math.degrees(a) + 60), fuse=g, mat=S_)
    for k in range(4):
        a0 = math.tau * k / 4 + 0.4; m.tube([((1.0 + 0.13 * j) * math.cos(a0 + 0.24 * j), (1.0 + 0.13 * j) * math.sin(a0 + 0.24 * j) * 0.94, 0.05) for j in range(4)], [0.12, 0.1, 0.075, 0.03], SLUSH, 'pool', fuse=g, mat=S_, n=8)
    m.sculpt(g, s_lumps(8, 0.03, seed=2)); m.paint((0, 0, 0.32), (1.6, 1.6, 0.2), SLUL, 0.85, hard=0.2, group=g)
    rnd = random.Random(5)
    for i in range(20):                                                       # splashes caught in the air
        a = math.tau * (i + rnd.uniform(-0.25, 0.25)) / 20; c, s = math.cos(a), math.sin(a) * 0.94; L = (0.34, 0.2, 0.27, 0.46, 0.22)[i % 5]; r0 = 0.9; w = 0.06 + 0.05 * L
        i0 = int(round((a - ang[0]) / math.tau * NS)) % NS; p0 = V((c * r0, s * r0, 0.1)); o = V((c, s, 0))
        with m.paintfn(lambda v, col, L=L: mix(SLUSH, ICEL, min(1, max(0, (v.z - 0.1) / (L * 0.9))))):
            m.tube([p0, p0 + o * L * 0.42 + V((0, 0, L * 0.45)), p0 + o * L * 0.62 + V((0, 0, L * 0.95)), p0 + o * L * 0.5 + V((0, 0, L * 1.35))], [w, w * 0.8, w * 0.42, 0.004], SLUSH, 'hm%d' % i0, fuse=None, mat=I_, n=6, sub=1, thr=60)
        if i % 3 == 0: m.ball(p0 + o * L * 0.75 + V((0.03, 0, L * 1.2)), 0.034, SLUL, 'hm%d' % i0, mat=I_, sub=1)
    # ---- a scapular of paler ice down the front, frozen into drips; waist cord of ice cubes with a cross of bendy straws
    def scap(u, v):
        x = (u - 0.5) * 2; z = 2.06 - 1.32 * v; r_ = np.interp(z, [0.4, 0.8, 1.15, 1.48, 1.68, 1.86, 2.06], [0.78, 0.6, 0.47, 0.35, 0.3, 0.33, 0.33]); a = rad(-90) + x * (0.62 - 0.18 * v)
        return V((r_ * 1.09 * math.cos(a), r_ * 1.03 * math.sin(a) - 0.015, z - 0.05 * math.sin(u * 19) * v))
    m.sheet(scap, 8, 9, 0.03, MID, 'body', mat=I_, wfn=lambda u, v: w_hab(scap(u, v)), vc=lambda u, v: mix(mix(NAVY, CHER, min(1, 0.35 + v * 1.1)) if 0.1 < u < 0.9 else SLUL, CHEL, max(0, v - 0.62) * 2.2), flip=False, thr=70)
    for i in range(7):
        p = scap((i + 0.5) / 7, 1.0); pc = icicle(m, p, (0, -0.12, -1), 0.15 + 0.11 * (i % 3), 0.04, 'body', CHER, CHEL); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(15):
        a = math.tau * i / 15; p = V((0.31 * math.cos(a), 0.285 * math.sin(a) - 0.01, 1.64 - 0.05 * max(0, -math.sin(a)))); m.bx(p, (0.075, 0.075, 0.075), ICEL if i % 2 else ICE, 'body', rot=(20 * i, 33 * i, 47 * i), mat=I_, bevel=0.012)
    m.bone('ros', (0.12, -0.33, 1.58), 'body')
    for i in range(5): m.bx((0.13 + 0.012 * i, -0.385 - 0.02 * i, 1.5 - 0.085 * i), (0.055,) * 3, ICEL if i % 2 else ICE, 'ros', rot=(30 * i, 20, 40 * i), mat=I_, bevel=0.01)
    def straw3(a, b_, bone, r_=0.022, k=7):
        a, b_ = V(a), V(b_)
        for i in range(k): m.cone(a.lerp(b_, i / k), a.lerp(b_, (i + 1) / k), r_, r_, WHITE_ if i % 2 == 0 else RED, bone, n=6, mat=W_, cap=i in (0, k - 1))
    straw3((0.19, -0.52, 1.14), (0.2, -0.56, 0.78), 'ros'); straw3((0.07, -0.55, 1.02), (0.32, -0.55, 1.02), 'ros', k=5)
    # ---- sleeves like bells with the drip still on them; long ice hands
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        sh, el, wr = AR[sx]; g = m.group('slv' + s_, voxel=0.02, tris=1000, smooth=4); d2 = (wr - el).normalized()
        m.ell(sh, (0.16, 0.15, 0.17), NAVY, 'arm' + s_, fuse=g, mat=I_); m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.02, 0, 0.02)), el], [0.145, 0.125, 0.12], NAVY, 'arm' + s_, fuse=g, mat=I_, n=10)
        m.tube([el, el.lerp(wr, 0.45) + V((0, 0, -0.04)), wr + V((0, 0, -0.07))], [0.125, 0.155, 0.21], NAVY, 'fore' + s_, fuse=g, mat=I_, n=12); m.ell(el.lerp(wr, 0.75) + V((0, 0.02, -0.26)), (0.09, 0.17, 0.2), NAVY, 'fore' + s_, fuse=g, mat=I_)
        m.sculpt(g, s_wrinkle(el, d2, 0.07, 0.014, 0.2, seed=sx + 4)); m.sculpt(g, s_planes(8, 0.01, seed=7)); m.paint(wr + V((0, 0, -0.1)), (0.26, 0.2, 0.34), MID, 0.8, group=g); m.paint(wr + V((0, -0.02, -0.34)), (0.3, 0.3, 0.2), SLUSH, 0.95, group=g)
        for i in range(7):
            u = i / 6; p = el.lerp(wr, 0.45 + 0.62 * u) + V((sx * 0.05 * (-1) ** i, 0, -0.34 + 0.12 * abs(u - 0.4) + (0.08 if i == 6 else 0))); icicle(m, p, (0, -0.05, -1), 0.14 + 0.13 * ((i * 2) % 3) / 2, 0.034, 'fore' + s_, SLUSH, ICEL)
        h = wr + d2 * 0.1; m.tube([wr - d2 * 0.05, h], [0.055, 0.06], FACE, 'hand' + s_, fuse=None, mat=I_, n=7, sub=1); m.ball(h + d2 * 0.03, (0.07, 0.085, 0.06), FACE, 'hand' + s_, mat=I_, sub=1)
    # right hand: a fist over the chain, one finger out. left: wrapped round the cup
    for i in range(4):
        z = -0.045 + 0.034 * i; m.tube([HR + V((0.05, 0.08, z)), HR + V((0.065, -0.03, z)), HR + V((-0.005, -0.075, z)), HR + V((-0.065, -0.02, z))], [0.022, 0.021, 0.019, 0.01], FACE, 'handR', fuse=None, mat=I_, n=5, sub=1)
    CP = V((0.44, -0.72, 1.74)); m.bone('cup', CP + V((0, 0, -0.1)), 'handL')
    for i in range(4):
        z = -0.1 + 0.055 * i; r_ = 0.13 + 0.008 * i; m.tube([CP + V((0.1, 0.13, z)), CP + V((r_ + 0.03, 0.02, z)), CP + V((r_ * 0.8, -0.1, z + 0.01)), CP + V((0.02, -r_ - 0.025, z + 0.015))], [0.026, 0.024, 0.02, 0.006], FACE, 'handL', fuse=None, mat=I_, n=5, sub=1)
    pc = m.lathe([(0, -0.24), (0.095, -0.24), (0.1, -0.22), (0.118, -0.06), (0.121, -0.055), (0.135, 0.06), (0.138, 0.065), (0.155, 0.17), (0.17, 0.175), (0.17, 0.2), (0, 0.2)], WHITE_, 'cup', base=CP, n=14, mat=W_, thr=40); pc['vc'] = [RED if -0.07 < (v - CP).z < 0.062 else WHITE_ if (v - CP).z < 0.17 else C('#d4eefc') for v in pc['v']]
    m.lathe([(0.155, 0.2), (0.15, 0.27), (0.11, 0.35), (0.05, 0.385), (0, 0.39)], C('#e6f6ff'), 'cup', base=CP, n=12, mat=GLASS, thr=180); m.ball(CP + V((0, 0, 0.21)), (0.13, 0.13, 0.12), SLUSH, 'cup', mat=S_, sub=2)
    straw3(CP + V((0.02, 0, 0.2)), CP + V((0.06, 0.02, 0.56)), 'cup', 0.024, 8); straw3(CP + V((0.06, 0.02, 0.56)), CP + V((0.0, -0.17, 0.64)), 'cup', 0.024, 4)
    # ---- the censer
    chain(m, [HR + V((0, 0, 0.02)), HR + V((0, 0, -0.34))], 0.03, C('#b8c4cc'), 'ch1', mat=W_); chain(m, [HR + V((0, 0, -0.34)), HR + V((0, 0, -0.54))], 0.03, C('#b8c4cc'), 'ch2', mat=W_); drum(m, HR + V((0, 0, -0.7)), 'cen', 'pad')
    for k in range(3): mist(m, 'br%d' % k, HR + V((0, 0, -0.98)), 30 + k, col=C('#ffdfe6'), n=4, glow=GLOW)
    # ---- the face: a death mask with brain freeze
    HC = V((0, -0.1, 2.66)); g = m.group('face', voxel=0.0125, tris=2400, smooth=4, cavity=0.7)
    m.ell(HC, (0.215, 0.18, 0.275), FACE, 'head', fuse=g, mat=I_); m.ell(HC + V((0, -0.09, -0.17)), (0.13, 0.1, 0.11), FACE, 'jaw', fuse=g, mat=I_); m.cap(HC + V((-0.13, -0.14, 0.1)), HC + V((0.13, -0.14, 0.1)), 0.05, 0.05, FACE, 'head', fuse=g, mat=I_)
    m.tube([HC + V((0, -0.17, 0.08)), HC + V((0, -0.215, 0.0)), HC + V((0, -0.245, -0.055))], [0.03, 0.034, 0.042], FACE, 'head', fuse=g, mat=I_, n=8)
    for sx in (1, -1):
        m.ell(HC + V((sx * 0.125, -0.13, -0.05)), (0.065, 0.06, 0.05), FACE, 'head', fuse=g, mat=I_); m.sculpt(g, s_bulge(HC + V((sx * 0.092, -0.19, 0.035)), (0.062, 0.09, 0.052), -0.085)); m.paint(HC + V((sx * 0.092, -0.16, 0.035)), (0.088, 0.1, 0.075), C('#0d1230'), 0.97, hard=0.62, group=g)
        for i, (dx, L) in enumerate(((0.0, 0.2), (0.035, 0.11), (-0.03, 0.08))): m.paint(HC + V((sx * (0.095 + dx), -0.2, -0.04 - L / 2)), (0.02, 0.09, L * 0.62), BLUEB, 0.9, group=g)
    smile = [HC + V((x, -0.21 + 0.55 * abs(x), -0.145 + 3.4 * x * x)) for x in (-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15)]
    m.sculpt(g, s_groove(smile, 0.022, 0.03)); m.sculpt(g, s_planes(16, 0.005, seed=9))
    for p in smile: m.paint(p, (0.042, 0.07, 0.034), BLUEB, 0.95, hard=0.35, group=g)
    m.paint(HC + V((0, -0.2, -0.135)), (0.1, 0.09, 0.022), C('#0a1040'), 1.0, group=g)
    for i in range(9):
        x = -0.108 + 0.027 * i; icicle(m, HC + V((x, -0.222 + 0.5 * abs(x), -0.128 + 3.2 * x * x)), (0, 0, -1), 0.05 + 0.02 * (i % 2), 0.013, 'head', WHITE_, WHITE_, n=4)
    m.tube([HC + V((0.03, -0.17, -0.165)), HC + V((0.035, -0.245, -0.175)), HC + V((0.04, -0.275, -0.225)), HC + V((0.043, -0.27, -0.28))], [0.03, 0.034, 0.03, 0.014], C('#2f6cf0'), 'jaw', fuse=None, mat=W_, n=7, sub=2)      # blue raspberry tongue
    for sx in (1, -1): m.ball(HC + V((sx * 0.09, -0.158, 0.034)), (0.036, 0.03, 0.03), GLOW, 'head', mat='glow', sub=2); m.ball(HC + V((sx * 0.086, -0.187, 0.032)), (0.011, 0.008, 0.019), C('#06102a'), 'head', mat=I_, sub=1)
    # ---- coif, bib and the great cornette, stiff as a board
    g = m.group('coif', voxel=0.02, tris=2200, smooth=4)
    m.ell(HC + V((0, 0.15, 0.03)), (0.275, 0.2, 0.33), WHITE_, 'head', fuse=g, mat=S_)
    for i in range(16): a = math.tau * i / 16; m.ell(HC + V((0.235 * math.cos(a), -0.045 - 0.02 * math.sin(a), 0.01 + 0.3 * math.sin(a))), (0.055, 0.075, 0.055), WHITE_, 'head', fuse=g, mat=S_, sub=1)
    m.lathe([(0, 2.42), (0.2, 2.4), (0.27, 2.3), (0.37, 2.14), (0.4, 2.03), (0.33, 2.0), (0, 2.05)], WHITE_, 'chest', fuse=g, mat=S_, n=20, scale=(1, 0.95, 1))
    m.sculpt(g, s_folds((0, 0, 0), 22, 0.016, 2.36, 2.05, wob=0.5, seed=6), mask=lambda P_: 1.0 * (P_[:, 2] < 2.4)); m.paint((0, 0, 2.0), (0.6, 0.6, 0.13), SHD, 0.9, group=g)
    for i in range(11): a = rad(-90 + (i - 5) * 21); icicle(m, (0.385 * math.cos(a), 0.36 * math.sin(a), 2.05), (0.12 * math.cos(a), 0.12 * math.sin(a), -1), 0.12 + 0.08 * (i % 2), 0.032, 'chest', WHITE_, ICE)
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        def wing(u, v, sx=sx):                                               # u out along the wing, v front to back
            x = 0.02 + 0.98 * u; y = -0.3 + 0.62 * v * (1 - 0.35 * u) + 0.16 * u; z = 2.98 + 0.42 * math.sin(min(1.0, u * 1.12) * 2.1) - 0.2 * u ** 3 + (0.1 + 0.16 * u) * (2 * v - 1) ** 2 - 0.05 * v
            return V((sx * x, y, z))
        ww = lambda u, v, s_=s_: {'head': max(0, 1 - 4 * u), 'wing' + s_: min(1, 4 * u) * (1 - seg(u, 0.45, 0.8)), 'tip' + s_: seg(u, 0.45, 0.8)}
        m.sheet(wing, 9, 5, lambda u, v: 0.05 - 0.02 * u, WHITE_, 'head', mat=S_, wfn=ww, vc=lambda u, v: mix(WHITE_, SHD, 0.55 * abs(math.sin(u * 7 + v)) ** 3 + 0.5 * max(0, u - 0.75)), flip=sx < 0, back=0.72, thr=70)
        for i in range(6):
            u = 0.3 + 0.135 * i; p = wing(min(1, u), 0.02); icicle(m, p, (0, -0.1, -1), 0.13 + 0.14 * u + 0.07 * (i % 2), 0.03, ('tip' if u > 0.6 else 'wing') + s_, WHITE_, ICE)
    # ---- the veil: hangs dark, ends as a wave
    def veil(u, v):
        x = (u - 0.5) * 2; w = 0.3 + 0.5 * v ** 1.2; return V((x * w, 0.22 + 0.42 * v ** 1.3 + 0.2 * max(0, v - 0.75) * 4 * (0.6 + 0.4 * math.cos(x * 9)) - 0.17 * x * x * (1 - 0.3 * v) + 0.045 * math.sin(x * 9 + 2 * v) * v, 2.98 - 2.0 * v + 0.12 * max(0, v - 0.8) * 5 * math.sin(x * 11)))
    def vw(u, v): z = v * 3; i = min(2, int(z)); f = z - i; f = seg(f, 0.55, 1.0) if i < 2 else 0; return {'veil%d' % i: 1 - f, **({'veil%d' % (i + 1): f} if f > 0.01 else {})}
    m.sheet(veil, 14, 9, 0.032, NAVY, 'veil0', mat=I_, wfn=vw, vc=lambda u, v: mix(mix(NAVY, NAVD, abs(math.sin((u - 0.5) * 9))), SLUL if v > 0.93 else SLUSH, max(0, v - 0.62) * 2.3), flip=True, thr=80, back=0.6)
    for i in range(11): u = (i + 0.5) / 11; icicle(m, veil(u, 1.0), ((u - 0.5) * 0.5, 0.75, -0.35 - 0.3 * (i % 2)), 0.2 + 0.16 * (i % 3) / 2, 0.042, 'veil2', SLUSH, ICEL)
    # ---- the halo: a wheel of shards on a ring of cold light
    hc = V((0, 0.3, 2.92)); hn = V((0, -0.88, 0.48)).normalized(); F = frame_zy(hn, (0, 0, 1)); m.torus(hc, 0.6, 0.022, GLOW, 'halo', rot=F, mat='glow', n=30, m=5)
    for i in range(12):
        a = math.tau * i / 12; d = F @ V((math.sin(a), math.cos(a), 0)); L = 0.46 if i % 2 == 0 else 0.26
        pc = m.lathe([(0.0, -0.13), (0.075 if i % 2 == 0 else 0.055, 0.04), (0.05 if i % 2 == 0 else 0.036, L * 0.6), (0, L)], ICE, 'ring', base=hc + d * 0.66, axis=d, n=4, mat=I_, thr=20); pc['vc'] = [mix(C('#4fa4e6'), ICEL, min(1, max(0, (v - hc).dot(d) - 0.6) / L * 1.3)) for v in pc['v']]
        if i % 2: m.ball(hc + d * 0.6, 0.042, GLOW, 'ring', mat='glow', sub=1)
    m.dg = [((['ch1', 'ch2'], HR + V((0, 0, -0.68))), dict(freq=0.95, damp=0.16, lim=110, floor=0.1)), ((['cen'], HR + V((0, 0, -1.4))), dict(freq=1.3, damp=0.2, lim=60, floor=0.2)), ((['ros'], (0.2, -0.56, 0.85)), dict(freq=1.2, damp=0.25, lim=30))]

    # ---- motion. The habit moves in surges and stops dead between them: it flows, then it freezes
    def surge(t, k=2): x = t * k; i = math.floor(x); return (i + ease(min(1.0, (x - i) * 1.5))) / k
    def skirt(t, amp=1.0, back=0.0, turns=1, flare=0.0):
        s = surge(t); out = {}
        for i, a in enumerate(ang):
            w = math.sin(math.tau * (s * turns - i / NS)); w2 = math.sin(math.tau * (s * turns - i / NS - 0.16)); c, d = math.cos(a), math.sin(a); k = amp * 5 * w + flare * 13; k2 = amp * 9 * w2 + flare * 20
            out['sk%d' % i] = P(loc=(0, back * 0.05, 0), rot=(d * k + back * 9, -c * k, 0)); out['hm%d' % i] = P(loc=(c * 0.03 * w2 * amp, d * 0.03 * w2 * amp + back * 0.08, 0.05 * max(0, w2) * amp + 0.06 * flare), rot=(d * k2 + back * 12, -c * k2, 0), s=(1, 1, 1 + 0.07 * w2 * amp + 0.25 * flare))
        out['pool'] = P(rot=(0, 0, -90 * s * turns), s=(1 + 0.03 * sn(s, 0.2) + 0.1 * flare, 1 + 0.03 * sn(s, 0.2) + 0.1 * flare, 1 + 0.18 * sn(s * 2) * amp + 0.5 * flare))
        return out
    def veils(t, amp=1.0, back=0.0): return {'veil%d' % i: R(amp * (3 + 2 * i) * sn(t, -0.17 * i) + back * (8 + 4 * i), 0, amp * 3 * sn(t, 0.3 - 0.15 * i)) for i in range(3)}
    HAX = hn
    def halo(t, deg=60, s=1.0): return {'ring': spin(m, 'ring', HAX, deg * t), 'halo': P(loc=(0, 0, 0.035 * sn(t)), s=s)}
    def smoke(t, n=3, k=1.0):
        out = {}
        for i in range(n):
            u = (t + i / n) % 1.0; sc = max(0.02, k * (2 + 7 * u ** 0.7) * (1 - seg(u, 0.6, 1.0))); out['br%d' % i] = P(loc=(0.12 * math.sin(u * 6 + i), 0.1 * u, 0.25 + 0.95 * u), rot=(0, 0, 160 * u), s=sc)
        return out
    def base(t, **k):
        return merge({'body': T(0.035 * sn(t), 0, 0.02 * sn(t * 2), 0, 1.6 * sn(t), 0), 'chest': P(rot=(4 + 1.5 * sn(t * 2), 1.5 * sn(t, 0.1), 3 * sn(t)), s=(1 + 0.012 * sn(t * 2),) * 3), 'neck': R(6 + 2 * sn(t * 2, 0.2), 0, 0), 'head': R(-7 + 2 * sn(t, 0.2), 11 * sn(t, 0.15), 7 * sn(t, 0.05)), 'jaw': R(2 + 3 * max(0, sn(t * 2)), 0, 0),
            'armL': R(2 * sn(t, 0.3), 0, 2 * sn(t)), 'foreL': R(3 * sn(t * 2, 0.2), 0, 0), 'cup': R(0, 3 * sn(t, 0.1), 0), 'armR': R(7 * sn(t, 0.1), 0, 6 * sn(t, 0.25)), 'foreR': R(6 * sn(t, 0.05), 0, 0), 'wingL': R(0, -4 * sn(t * 2), 0), 'wingR': R(0, 4 * sn(t * 2), 0), 'tipL': R(0, -5 * sn(t * 2, -0.15), 0), 'tipR': R(0, 5 * sn(t * 2, -0.15), 0),
            'pad': spin(m, 'pad', (0, 0, 1), 240 * t)}, halo(t), smoke(t))
    m.clip('idle', 3.4, lambda t: merge(base(t), skirt(t), veils(t)))
    m.clip('move', 1.3, lambda t: merge(base(t), {'body': T(0, 0, 0.05 + 0.03 * sn(t * 2), 9, 3 * sn(t), 3 * sn(t)), 'neck': R(-3, 0, 0), 'head': R(-3, 0, 0), 'armR': R(14 * sn(t), 0, 0), 'wingL': R(0, 12, 0), 'wingR': R(0, -12, 0)}, skirt(t, 1.25, back=1.0), veils(t, 1.6, back=1.0)))
    # swings the machine back over her shoulder and brings it round
    WU = {'body': T(0, 0.12, 0.08, -10, 0, 12), 'chest': R(-12, 0, -30), 'neck': R(6, 0, 10), 'head': R(-6, -10, 14), 'armR': R(-52, 20, -20), 'foreR': R(-36, 0, 0), 'ch1': R(120, 0, 0), 'ch2': R(130, 0, 0), 'cen': R(120, 0, 0), 'armL': R(20, -22, 0), 'wingL': R(0, -14, 0), 'wingR': R(0, 14, 0)}
    ST = {'body': T(0, -0.3, -0.06, 20, 0, -10), 'chest': R(20, 0, 30), 'neck': R(-8, 0, -6), 'head': R(-14, 8, -8), 'jaw': R(16, 0, 0), 'armR': R(8, -4, 10), 'foreR': R(20, 0, 0), 'ch1': R(-78, 0, 0), 'ch2': R(-72, 0, 0), 'cen': R(-60, 0, 0), 'armL': R(-10, -34, 0), 'wingL': R(0, 14, 0), 'wingR': R(0, -14, 0)}
    REST = {'ch1': R(), 'ch2': R(), 'cen': R()}
    m.clip('attack', 0.86, lambda t: merge(seq(t, [(0, REST), (0.34, WU, 'o'), (0.52, ST, 'I'), (0.62, {**ST, 'ch1': R(-96, 0, 0), 'ch2': R(-100, 0, 0)}, 'o'), (1, REST)]), skirt(t, 0.8, flare=0.8 * bump(t, 0.3, 0.52, 0.95), back=-0.8 * bump(t, 0.35, 0.55, 1.0)), veils(t, 0.5, back=1.4 * bump(t, 0.35, 0.55, 1.0) - 0.6 * bump(t, 0, 0.3, 0.5)), {'ring': spin(m, 'ring', HAX, 60 * ease(t)), 'halo': P(s=1 + 0.12 * bump(t, 0.2, 0.5, 1)), 'neck': R(6, 0, 0), 'head': R(-7, 0, 0), 'chest': R(4, 0, 0)}, smoke(t, k=0.6)), False)
    m.clip('hit', 0.38, lambda t: merge(seq(t, [(0, {}), (0.25, {'body': T(0, 0.12, 0, -9, 4, 8), 'chest': R(-10, 0, 10), 'head': R(-18, 18, 12), 'jaw': R(18, 0, 0), 'armL': R(-18, -20, 0), 'armR': R(-20, 18, 0), 'cup': R(-14, 10, 0), 'wingL': R(0, -26, 0), 'wingR': R(0, 26, 0), 'tipL': R(0, -20, 0), 'tipR': R(0, 20, 0), 'halo': T(0, 0.06, 0.05, -14, 0, 0)}, 'o'), (1, {})]), {'neck': R(6, 0, 0), 'chest': R(4, 0, 0), 'head': R(-7, 0, 0)}, skirt(0, flare=0.3 * bump(t, 0, 0.25, 1)), {k: P(s=0.02) for k in ('br0', 'br1', 'br2')}), False)
    def pray(t):
        q = sn(t * 7) * 0.7
        return merge({'body': T(0, 0, 0.16 + 0.03 * sn(t * 2), -5, 0, 0), 'chest': R(-10 + q, 0, 0), 'neck': R(-4, 0, 0), 'head': R(2 + q, 7 * sn(t), 0), 'jaw': R(20, 0, 0), 'armL': R(-34, -46 + 3 * sn(t * 2), -14), 'foreL': R(-8, 0, 0), 'armR': R(-30, 30 - 3 * sn(t * 2), 0), 'foreR': R(-14, 0, 0), 'cup': R(26, 0, 0), 'wingL': R(0, -16 - 9 * sn(t * 4), 0), 'wingR': R(0, 16 + 9 * sn(t * 4), 0), 'tipL': R(0, -10 * sn(t * 4, -0.15), 0), 'tipR': R(0, 10 * sn(t * 4, -0.15), 0), 'pad': spin(m, 'pad', (0, 0, 1), 480 * t)},
            halo(t, 180, 1.22), smoke(t, k=1.8), skirt(t, 1.2, flare=0.75, turns=1), veils(t, 1.6, back=0.6))
    m.clip('cast', 1.6, pray)
    m.clip('rage', 2.2, lambda t: merge(base(t), {'chest': R(4, 0, 2 * sn(t * 7)), 'head': R(0, 8 * sn(t * 3), 0), 'jaw': R(14, 0, 0), 'halo': P(s=1.12)}, skirt(t, 1.6, flare=0.3), veils(t, 1.5)))
    # she melts: the habit spreads, the bust sinks into it, the halo drops round her like a hoop
    def death(t):
        k = seg(t, 0.16, 0.72); j = bump(t, 0.0, 0.1, 0.24); z = 1 - 0.62 * k; w = 1 + 0.42 * k
        p = {'body': P(loc=(0, 0.05 * k, 0.07 * j - 1.2 * k), rot=(-8 * j + 4 * k, 6 * k, 0), s=(w, w, z)), 'chest': P(rot=(-10 * j + 5 * k, 8 * k, 6 * sn(t * 3) * k * (1 - k)), s=(1 / w, 1 / w, 1 / z)), 'neck': P(loc=(0, 0, -0.07 * k), rot=(10 * k, 0, 0)), 'head': R(-16 * j - 4 * k, 6 * sn(t * 4) * (1 - k) + 22 * seg(t, 0.62, 0.8), 0), 'jaw': R(26 * j + 12 * k, 0, 0),
             'armL': R(-30 * j - 32 * k, -26 * k, 0), 'foreL': R(20 * k, 0, 0), 'armR': R(-50 * j - 20 * k, 26 * k, 0), 'foreR': R(24 * k, 0, 0), 'wingL': R(0, -24 * j + 34 * k, 0), 'wingR': R(0, 24 * j - 34 * k, 0), 'tipL': R(0, 26 * k, 0), 'tipR': R(0, -26 * k, 0), 'pool': P(rot=(0, 0, -70 * k), s=(1 + 0.45 * k, 1 + 0.45 * k, 1 + 0.6 * bump(t, 0.2, 0.5, 0.9)))}
        for i, a in enumerate(ang):
            c, d = math.cos(a), math.sin(a); p['sk%d' % i] = P(loc=(c * 0.16 * k, d * 0.16 * k, -0.5 * k), rot=(d * 34 * k, -c * 34 * k, 0)); p['hm%d' % i] = P(rot=(d * 20 * k, -c * 20 * k, 0), s=(1, 1, 1 - 0.3 * k))
        for i in range(3): p['veil%d' % i] = R((26, 18, 14)[i] * k, 0, 0); p['br%d' % i] = P(s=0.02)
        u = max(0.0, min(1.0, (t - 0.3) / 0.38)); q = 90 - math.degrees(math.asin(0.48))
        p['halo'] = P()
        put(m, p, 'halo', (0.05, 0.0, 0.62 - 0.02 * k), (-q + 4, 5, 0), u * u, 1.0); p['ring'] = spin(m, 'ring', HAX, 300 * ease(min(1, t / 0.9)))
        h = m.bones['cen'][0]
        for bn in ('ch1', 'ch2', 'cen'): p[bn] = R()
        u = max(0.0, min(1.0, (t - 0.4) / 0.3)); put(m, p, 'ch1', (-1.25, -0.55, 0.3), (0, 0, 0), u * u); p['ch1'][4] += 100 * u; p['cen'][4] = -8 * u
        return p
    m.clip('death', 1.9, death, False)
