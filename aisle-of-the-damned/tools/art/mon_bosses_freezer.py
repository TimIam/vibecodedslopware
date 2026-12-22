"""The two lesser bosses of the Freezer Aisle (js/world.js dun_freezer_aisle): Rimejaw and Sister Slush.

Both are BModels (monlib_b.py). Added here and switched on per model:
  m.seethru   {glass_ice: roughness}: pieces with that mat become a see-through material (nothing in the library is).
              How clear is painted per vertex: clear(m, piece, alpha or fn(point) -> alpha), so a slab of ice can be
              nearly solid at its foot and a breath can fade to nothing. Glass is drawn in the order it was made.
  m.dg        things that hang are simulated with monlib_d.dangle and baked before the build
"""
import json, math, random, struct
from mathutils.kdtree import KDTree
import monlib, monlib_d
from monlib_b import *

GLASS = 'glass_ice'; monlib.MATS.setdefault(GLASS, (0.12, 0.0))


# ------------------------------------------------------------------ build wrapper
def clear(m, pc, a, gain=1.0):
    """Alpha of a glass piece: a number, or fn(rest point) -> number. gain > 1: brighter than white paint (mist lights itself a little)."""
    m.al = getattr(m, 'al', []); m.al.append((pc, a, gain)); return pc


def _seethru(path, m):
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); binb = bytearray(data[28 + jl:])
    pts = [(v, (a(v) if callable(a) else a, g)) for pc, a, g in getattr(m, 'al', []) + [(q, q['al'], 1.0) for q in m.pieces if 'al' in q] for v in pc['v']]; kd = KDTree(max(1, len(pts)))
    for i, (v, _) in enumerate(pts): kd.insert(v, i)
    kd.balance()
    for me in js['meshes']:
        for pr in me['primitives']:
            mt = js['materials'][pr['material']]; key = mt['name'].replace('aotd_', '', 1)
            if key not in m.seethru: continue
            mt['alphaMode'] = 'BLEND'; mt.setdefault('pbrMetallicRoughness', {}).update(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=m.seethru[key])
            def rd(k):
                a = js['accessors'][pr['attributes'][k]]; bv = js['bufferViews'][a['bufferView']]; return np.frombuffer(bytes(binb), '<f4', a['count'] * 3, bv.get('byteOffset', 0)).reshape(-1, 3)
            Q, col = rd('POSITION'), rd('COLOR_0'); out = np.ones((len(Q), 4), np.float32); out[:, :3] = col
            for i, q in enumerate(Q):
                a, g = pts[kd.find((q[0], -q[2], q[1]))[1]][1]; out[i, :3] *= g; out[i, 3] = a
            while len(binb) % 4: binb.append(0)
            js['bufferViews'].append(dict(buffer=0, byteOffset=len(binb), byteLength=out.nbytes)); binb += out.tobytes()
            js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=5126, count=len(Q), type='VEC4')); pr['attributes']['COLOR_0'] = len(js['accessors']) - 1
    js['buffers'][0]['byteLength'] = len(binb); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(binb)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb))


_before = monlib.build


def _build(m, out_dir=monlib.OUT, keep_scene=False):
    if getattr(m, 'dg', None):
        m.d = dict(dangles=[], post=[])
        for a, k in m.dg:
            monlib_d.dangle(m, *a, **k)
        monlib_d._bake_motion(m); del m.d
    st = _before(m, out_dir, keep_scene)
    if out_dir and getattr(m, 'seethru', None):
        _seethru(os.path.join(out_dir, m.name + '.glb'), m); st['kb'] = os.path.getsize(os.path.join(out_dir, m.name + '.glb')) // 1024
    return st


monlib.build = _build


# ------------------------------------------------------------------ posing by world place
def blend(a, b_, k):
    """Bone poses a -> b by k, turning the short way round."""
    q = Euler([rad(x) for x in a[3:6]], 'XYZ').to_quaternion().slerp(Euler([rad(x) for x in b_[3:6]], 'XYZ').to_quaternion(), k); e = _eul(q.to_matrix())
    return [x + (y - x) * k for x, y in zip(a[:3], b_[:3])] + list(e) + [x + (y - x) * k for x, y in zip(a[6:], b_[6:])]


def arm_to(m, p, s_, tgt, rot=(0, 0, 0), k=1.0, pole=(0, 0.4, -1)):
    """Put hand s_ at a world place, turned rot from its rest attitude, by bending arm and fore; k blends from pose p."""
    if k <= 0: return p
    q = {b_: v for b_, v in p.items() if b_ not in ('arm' + s_, 'fore' + s_, 'hand' + s_)}; H = m.bones['hand' + s_][0]; m.sole = (0, 0)
    piv = Vector((0, 0, -H.z)); Rf = Euler([rad(a) for a in rot], 'XYZ').to_matrix(); g = V(tgt) - H - (piv - Rf @ piv)
    out = legs(m, {**q, '@' + s_: [g.x, g.y, g.z, *rot, 1, 1, 1], '@pole': [*pole]}, sides=(s_,), up='arm', lo='fore', ft='hand')
    for b_ in ('arm' + s_, 'fore' + s_, 'hand' + s_): p[b_] = blend(p.get(b_, P()), out[b_], k)
    return p


def aim(m, p, bone, d, loc=(0, 0, 0)):
    """Turn a hanging bone so that what hangs under it at rest points along world direction d."""
    Rp = _wm(m, p, m.bones[bone][1]).to_3x3().normalized(); p[bone] = P(loc=loc, rot=_eul(Rp.transposed() @ Vector((0, 0, -1)).rotation_difference(V(d).normalized()).to_matrix())); return p


def track(t, keys):
    """Smooth path through [(time, vector)]: Catmull-Rom, still at both ends."""
    if t <= keys[0][0]: return V(keys[0][1])
    for i in range(len(keys) - 1):
        (a, p1), (b_, p2) = keys[i], keys[i + 1]
        if t <= b_:
            p0, p3 = keys[max(0, i - 1)], keys[min(len(keys) - 1, i + 2)]; u = (t - a) / (b_ - a); p1, p2 = V(p1), V(p2); h = b_ - a
            m1 = (p2 - V(p0[1])) * h / max(1e-6, b_ - p0[0]) if i else V((0, 0, 0)); m2 = (V(p3[1]) - p1) * h / max(1e-6, p3[0] - a) if i + 2 < len(keys) else V((0, 0, 0))
            return p1 * (2 * u ** 3 - 3 * u * u + 1) + m1 * (u ** 3 - 2 * u * u + u) + p2 * (3 * u * u - 2 * u ** 3) + m2 * (u ** 3 - u * u)
    return V(keys[-1][1])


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
        o = V([rnd.uniform(-1, 1) for _ in range(3)]) * 0.016; m.ball(at + o, rnd.uniform(0.012, 0.022), col, bone, mat=mat, sub=1)
    for i in range(8):
        d = V([rnd.uniform(-1, 1) for _ in range(3)]).normalized(); m.cone(at + d * 0.012, at + d * 0.036, 0.0045, 0, glow, bone, n=3, mat='glow')


def puff(m, bone, at, r, seed, col, a, glow=None, shards=0, n=4):
    """Breath: overlapping balls, each inside a thinner one, so the edge is soft; splinters fly in it. Made small at `at`, a clip blows the bone up."""
    rnd = random.Random(seed); at = V(at)
    for i in range(n):
        o = V([rnd.uniform(-1, 1) for _ in range(3)]) * r * 0.62; q = r * rnd.uniform(0.42, 0.72)
        for k, f in ((0.45, 1.0), (0.75, 0.72)): clear(m, m.ball(at + o, q * f, col, bone, mat=GLASS, sub=1), a * k, 2.2)
    for i in range(shards):
        d = V([rnd.uniform(-1, 1) for _ in range(3)]).normalized(); s = at + d * r * rnd.uniform(0.3, 1.1); e = (d * 0.5 + V((0, -1.5, 0))).normalized(); m.cone(s - e * r * 0.1, s + e * r * 0.17, r * 0.028, 0, glow, bone, n=3, mat='glow')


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


@model('boss_rimejaw', tris=28000, size=2.6)
def boss_rimejaw(m):
    """Half bear, half walrus, all glacier. It has been grazing the frozen section so long that the section grew onto its back:
    turkeys, peas, lollies and somebody's whole cart, still in the ice. The jaw is a trap of icicles; it breathes frost."""
    b(m); m.seethru = {GLASS: 0.34}
    HIDE = C('#39436a'); HIDED = C('#1b2040'); BELLY = C('#77708f'); PAD = C('#a37a90'); PADD = C('#8f6584'); GUM = C('#8e2242'); MOUTH = C('#1a0c22')
    ICE = C('#4fb4ea'); ICED = C('#1c4c92'); ICEL = C('#d8f4ff'); SNOW = C('#f3f8fc'); SNOWD = C('#a9c8de'); FROST = C('#c3d6ea'); GLOW = C('#58dcff')
    m.keep_col(PAD, SNOW, ICE); m.wsmooth = 46; m.cavity = 0.5; m.hue = 0.07; m.noise = 0.12; m.ao = 0.42; m.cool = 0.16
    H_ = 'srfw_fur'; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    # ---- bones
    HD = V((0, -1.42, 1.36))
    m.bone('body', (0, 0.85, 0.92)); m.bone('chest', (0, 0.12, 1.12), 'body'); m.bone('neck', (0, -0.78, 1.36), 'chest'); m.bone('head', (0, -1.12, 1.36), 'neck'); m.bone('jaw', (0, -1.2, 1.14), 'head')
    m.bone('eyes', HD + V((0, -0.4, 0.2)), 'head'); m.bone('browL', HD + V((0.24, -0.36, 0.33)), 'head'); m.bone('browR', HD + V((-0.24, -0.36, 0.33)), 'head'); m.bone('throat', (0, -1.42, 1.08), 'head')
    m.bone('tail', (0, 1.55, 0.72), 'body'); m.bone('fluke', (0, 1.88, 0.5), 'tail'); m.bone('cart', (0.05, 0.02, 2.3), 'chest')
    m.bone('belly', (0, 0.1, 1.0), 'chest'); m.bone('ruff', (0, -0.4, 1.3), 'chest'); m.bone('ruffn', (0, -0.9, 1.3), 'neck')           # what hangs and lags
    MT = V((0, -1.5, 1.1)); BD = V((0, -1, -0.5)).normalized()                # the mouth, and the way it breathes
    for k in range(6): m.bone('br%d' % k, MT, 'head')
    for k in range(2): m.bone('cn%d' % k, MT, 'head')
    pts = {}
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        for f, hp, kn, an in (('F', (0.66, -0.42, 1.16), (0.98, -0.16, 0.68), (0.95, -0.5, 0.2)), ('H', (0.5, 0.98, 0.86), (0.76, 0.66, 0.5), (0.7, 1.02, 0.15))):
            q = lambda p: V((sx * p[0], p[1], p[2])); nm = f + s_; m.bone('leg' + nm, q(hp), 'chest' if f == 'F' else 'body'); m.bone('shin' + nm, q(kn), 'leg' + nm); m.bone('foot' + nm, q(an), 'shin' + nm); pts[nm] = (q(hp), q(kn), q(an), sx)
    m.sole = (0.34, 0.12)
    # ---- the hide: a hump like a hill, a low heavy head, arms like a bear and a seal's behind
    g = m.group('hide', voxel=0.034, tris=6200, smooth=6)
    m.ell((0, -0.32, 1.42), (0.86, 0.72, 0.74), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.3, 1.16), (0.8, 0.86, 0.72), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.95, 0.94), (0.68, 0.76, 0.62), HIDE, 'body', fuse=g, mat=H_)
    m.ell((0, 1.45, 0.72), (0.36, 0.44, 0.34), HIDE, 'body', fuse=g, mat=H_); m.ell((0, 0.1, 0.78), (0.66, 0.9, 0.42), HIDE, 'belly', fuse=g, mat=H_)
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
    m.sculpt(g, s_lumps(2.0, 0.045, seed=9))
    for y, r_, a in ((-0.95, 0.5, 0.026), (1.38, 0.4, 0.03)): m.sculpt(g, s_wrinkle((0, y, 1.0), (0, 1, 0.25), 0.15, a, r_))
    for nm in QUAD: m.sculpt(g, s_wrinkle(pts[nm][1], (0, 0, 1), 0.11, 0.02, 0.3)); m.sculpt(g, s_wrinkle(pts[nm][2] + V((0, 0, 0.08)), (0, 0, 1), 0.08, 0.018, 0.24))
    SCARS = [[(0.82, 0.42, 1.32), (0.84, 0.62, 1.12), (0.74, 0.86, 0.98)], [(0.86, 0.3, 1.2), (0.86, 0.5, 1.0), (0.76, 0.72, 0.88)], [(-0.7, 0.75, 1.3), (-0.72, 0.98, 1.12), (-0.6, 1.24, 1.0)]]      # another walrus, long ago
    for q in SCARS: m.sculpt(g, s_groove(q, 0.035, 0.028))
    def coat(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; x, y, z = P_[:, 0], P_[:, 1], P_[:, 2]; n = vnoise(P_, 3.4, 3); n2 = vnoise(P_, 9, 6)
        C_ = up_(HIDED, sstep(z, 0.85, 0.25) * 0.92); C_ = up_(C('#5c77a6'), sstep(z + 0.16 * n, 1.05, 1.55) * 0.75); C_ = up_(FROST, sstep(z + 0.2 * n + 0.1 * n2, 1.5, 1.85) * 0.8)       # near black in the legs, frosted along the back
        C_ = up_(C('#a9c6ea'), 0.7 * sstep(n + 0.4 * n2, 0.42, 0.62) * sstep(z, 0.5, 0.9)); C_ = up_(BELLY, 0.6 * sstep(z, 0.72, 0.5) * sstep(np.abs(x), 0.5, 0.25) * sstep(np.abs(y), 1.1, 0.8))      # rime where it lay down
        C_ = up_(HIDED, sstep(y + 0.1 * n, 1.75, 2.1) * 0.8)
        for q in SCARS:
            d = np.full(len(P_), 9.0)
            for a, b__ in zip(q, q[1:]):
                a, b__ = np.array(a), np.array(b__); ab = b__ - a; t = np.clip(((P_ - a) @ ab) / (ab @ ab), 0, 1); d = np.minimum(d, np.linalg.norm(P_ - (a + np.outer(t, ab)), axis=1))
            C_ = up_(C('#c79aa8'), np.exp(-(d / 0.045) ** 2) * 0.9)
        return C_
    m.pattern(g, coat)
    # ---- the head
    g = m.group('head', voxel=0.022, tris=3000, smooth=5)
    m.ell(HD + V((0, 0.06, 0.04)), (0.46, 0.44, 0.4), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((0, 0.3, 0.02)), (0.44, 0.3, 0.42), HIDE, 'head', fuse=g, mat=H_); m.cap(HD + V((-0.28, -0.26, 0.24)), HD + V((0.28, -0.26, 0.24)), 0.13, 0.13, HIDE, 'head', fuse=g, mat=H_)
    m.ell(HD + V((0, -0.34, 0.02)), (0.24, 0.26, 0.2), HIDE, 'head', fuse=g, mat=H_)
    for sx in (1, -1):
        m.ell(HD + V((sx * 0.21, -0.42, -0.08)), (0.2, 0.18, 0.15), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((sx * 0.36, -0.2, -0.1)), (0.16, 0.24, 0.17), HIDE, 'head', fuse=g, mat=H_)
        m.ell(HD + V((sx * 0.43, 0.1, 0.32)), (0.13, 0.07, 0.15), HIDE, 'head', rot=(0, sx * 28, 0), fuse=g, mat=H_)
    m.sculpt(g, s_wrinkle(HD + V((0, -0.3, 0.36)), (0, 0.4, 1), 0.075, 0.016, 0.3)); m.sculpt(g, s_lumps(6, 0.012, seed=3))
    m.paint(HD + V((0, -0.2, -0.32)), (0.5, 0.5, 0.16), MOUTH, 0.9, group=g); m.paint(HD + V((0, -0.3, 0.3)), (0.2, 0.3, 0.14), HIDED, 0.6, group=g); m.paint(HD + V((0, 0.1, 0.45)), (0.6, 0.5, 0.2), FROST, 0.6, group=g)
    for sx in (1, -1):
        m.paint(HD + V((sx * 0.43, 0.05, 0.36)), (0.08, 0.06, 0.09), PAD, 0.8, group=g); m.paint(HD + V((sx * 0.22, -0.4, 0.17)), (0.16, 0.12, 0.13), C('#191c40'), 0.92, group=g)
    g = m.group('muzzle', voxel=0.02, tris=800, smooth=6); NOSE = C('#1d1430')
    for sx in (1, -1): m.ell(HD + V((sx * 0.2, -0.47, -0.08)), (0.21, 0.2, 0.155), PAD, 'head', fuse=g, mat=S_)
    m.ell(HD + V((0, -0.5, 0.04)), (0.12, 0.13, 0.1), PAD, 'head', fuse=g, mat=W_); m.sculpt(g, s_groove([HD + V((0, -0.72, 0.05)), HD + V((0, -0.68, -0.22))], 0.028, 0.04))
    m.paint(HD + V((0, -0.62, 0.08)), (0.2, 0.2, 0.09), C('#6d4468'), 0.7, group=g); m.paint(HD + V((0, -0.45, -0.26)), (0.5, 0.4, 0.1), C('#5b2c4c'), 0.8, group=g)
    m.ell(HD + V((0, -0.63, 0.115)), (0.115, 0.075, 0.07), NOSE, 'head', fuse=None, mat=W_)
    for sx in (1, -1):
        m.ball(HD + V((sx * 0.05, -0.698, 0.1)), (0.024, 0.012, 0.02), C('#07040c'), 'head', mat=W_, sub=1)
        for i, (dx, dz) in enumerate(((-0.06, 0.02), (0.03, 0.045), (0.11, 0.01), (-0.02, -0.045), (0.07, -0.055))): m.stud('muzzle', HD + V((sx * (0.21 + dx), -0.8, -0.07 + dz)), (0, 1, 0), lambda p, n: m.ball(p, 0.013, PADD, 'head', mat=W_, sub=1))
    # eyes: small, deep, lit from inside, both on you; frozen eyebrows that act
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        ec = HD + V((sx * 0.215, -0.43, 0.175)); ed = V((sx * 0.1, -1, 0.3)).normalized(); up = (V((0, 0, 1)) - ed * ed.z).normalized(); sd = ed.cross(up)
        eyeball(m, ec, 0.085, ed, 'eyes', glow=GLOW, lid=HIDED, lid_ang=sx * 22, lid_drop=0.46, lidmat=H_, bag=0.16)
        m.torus(ec + ed * 0.05, 0.068, 0.012, C('#0b3a72'), 'eyes', rot=frame_zy(ed, up), mat=W_, n=14, m=4); m.ball(ec + ed * 0.076, (0.031, 0.016, 0.04), C('#04060f'), 'eyes', mat=W_, sub=1); m.ball(ec + ed * 0.09 + up * 0.026 + sd * 0.02, 0.014, (1, 1, 1), 'eyes', mat=S_, sub=1)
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
    m.ball((0, -1.27, 1.1), (0.13, 0.12, 0.1), GLOW, 'throat', mat='glow', sub=2)
    # ---- the coat: a frosted ruff round neck and shoulders
    FURC = C('#2c3458')
    def flow(p, n): return V((p.x * 0.7, 0.55 if p.y > -0.6 else 0.25, -0.8))
    def region(p, n):
        if n.z < -0.35: return 0
        a = 1.0 if -1.12 < p.y < -0.42 else 0.55 if -0.42 <= p.y < 0.1 and p.z > 0.9 else 0.0
        return a if p.z > 0.72 else 0
    m.scatter('hide', 90, 0.4, 0.085, flow, region=lambda p, n: region(p, n) if p.y <= -0.74 else 0, bone='ruffn', lift=0.34, bend=0.55, seed=6, spacing=0.12, col=FURC, tip=C('#b4cbe2'), root=0.6, soft=0.45, mat=H_, vary=0.35)
    m.scatter('hide', 220, 0.42, 0.085, flow, region=lambda p, n: region(p, n) if p.y > -0.74 else 0, bone='ruff', lift=0.34, bend=0.55, seed=5, spacing=0.12, col=FURC, tip=C('#b4cbe2'), root=0.6, soft=0.45, mat=H_, vary=0.35)
    m.scatter('hide', 110, 0.24, 0.06, lambda p, n: V((p.x * 0.3, 0.2, -1)), region=lambda p, n: 1.0 if 0.3 < p.z < 0.62 and p.y < 1.3 else 0, lift=0.25, bend=0.4, seed=8, spacing=0.11, col=FURC, tip=C('#9fb8dc'), mat=H_)
    m.scatter('head', 60, 0.2, 0.05, lambda p, n: V((p.x, 0.9, -0.2)), region=lambda p, n: 1.0 if p.y > HD.y + 0.02 and p.z > HD.z else 0, lift=0.4, bend=0.4, seed=9, spacing=0.09, col=FURC, tip=C('#dcebf8'), mat=H_)
    # ---- the glacier on its back: four slabs down the spine, big, bigger, middling, small, and one off each shoulder.
    # ---- Drawn tail first: glass has no depth of its own, and he is mostly seen from the front
    TOPS = []; DEEP = C('#0d3f86'); BODY = C('#1b62c6')
    def slab(c, s, rot, bone, seed, L=1, gl=None, hot=0.56):
        F = Fr(c, rot); w, d, h = s
        cuts = [((-w * 0.06 * L, 0, h * 0.5), (0.8 * L, 0, 0.6)), ((-w * 0.2 * L, 0, h * 0.5), (-0.7 * L, 0, 0.71)), ((0, -d * 0.1, h * 0.5), (0, -0.92, 0.4)), ((w * 0.33, -d * 0.5, 0), (0.75, -0.66, 0)), ((-w * 0.36, -d * 0.5, 0), (-0.6, -0.8, 0)),
                ((w * 0.36, d * 0.5, 0), (0.6, 0.8, 0)), ((-w * 0.32, d * 0.5, 0), (-0.76, 0.65, 0)), ((w * 0.5, 0, -h * 0.1), (1, 0, 0.3)), ((-w * 0.5, 0, -h * 0.1), (-1, 0, 0.22))]
        pc = m.chunk(c, s, BODY, bone, rot=F.R.to_4x4(), cuts=cuts, n=1, seed=seed, mat=GLASS, bevel=0.03, low=DEEP, edge=2.6, depth=(0.04, 0.08)); up = F.d(0, 0, 1)
        pc['vc'] = [mix(DEEP, mix(BODY, C('#6cc2f6'), max(0, q - 0.55) * 1.3), min(1, 1.5 * q)) for q in [(v - F.o).dot(up) / h + 0.5 for v in pc['v']]]; clear(m, pc, lambda v: 0.97 - (0.97 - hot) * seg((v - F.o).dot(up) / h + 0.5, 0.12, 0.72))
        for j in range(4):                                                     # rooted in a broken collar of dark ice
            u = (j - 1.5) / 1.5; m.chunk(F.p(u * w * 0.46, (0.22 if j % 2 else -0.26) * d, -h * (0.34 + 0.05 * (j % 2))), (w * 0.4, d * 0.85, h * (0.46 - 0.14 * abs(u))), mix(DEEP, BODY, 0.35 + 0.4 * (j % 2)), bone, rot=(F.R @ Euler((0.2 * (-1) ** j, u * 0.5, 0.3 * (j % 2))).to_matrix()).to_4x4(), n=5, seed=seed + 50 + j, mat=I_, bevel=0.024, low=C('#0a2a60'), edge=1.9)
        for x0, x1, z0, z1, y in ((-0.42, -0.1, -0.1, 0.3, 0.3), (0.44, 0.2, -0.28, 0.12, -0.28)):                      # white planes where it cracked and held
            m.fin([F.p(x0 * w, y * d * 0.7, z0 * h), F.p((x0 + x1) * 0.5 * w, y * d * 0.2, (z0 - 0.08) * h), F.p(x1 * w, -y * d * 0.3, z1 * h), F.p((x0 * 0.7 + x1 * 0.3) * w, y * d * 0.5, (z1 + 0.02) * h)], 0.006, C('#e4f6ff'), bone, mat=S_)
        if gl:                                                                  # the light that comes up in it when he is angry
            m.bone(gl, F.p(0, 0, -h * 0.2), bone); rnd = random.Random(seed)
            for j in range(4):
                x = (j - 1.5) * 0.2 * w; q = [F.p(x * (1 + 0.45 * i) + rnd.uniform(-0.06, 0.06) * w, rnd.uniform(-0.44, -0.05) * d, (-0.3 + 0.2 * i) * h) for i in range(4 if j in (1, 2) else 3)]; m.tube(q, [0.05 * h ** 0.5, 0.042 * h ** 0.5, 0.03 * h ** 0.5, 0.005][-len(q):], GLOW, gl, fuse=None, mat='glow', n=4, sub=1)
        TOPS.append((F, w, d, h, L, bone)); return F
    E_ = slab((0.0, 1.4, 1.42), (0.52, 0.34, 0.68), (-44, -4, 0), 'body', 31, -1, 'gl3')
    with m.st(aok=0.0): lolly(m, Fr(E_.p(0, 0, 0.06), E_.R @ Euler((0, -0.2, 0)).to_matrix()), 1.15, C('#38c46a'), C('#ff9a2a'), 'body')
    D_ = slab((-0.06, 0.96, 1.92), (0.86, 0.48, 1.04), (-28, 5, 8), 'body', 25, -1, 'gl2')
    with m.st(aok=0.0): carton(m, Fr(D_.p(-0.02, 0.0, 0.08), D_.R @ Euler((0, 0.3, 0)).to_matrix()), (0.44, 0.22, 0.54), C('#ff8a20'), C('#1c56b8'), 'body')
    B = slab((0.02, 0.26, 2.42), (1.2, 0.62, 1.5), (-13, 3, 6), 'chest', 14, 1, 'gl1', hot=0.6)
    for sx in (1, -1):
        a = slab((sx * 0.72, -0.12, 1.94), (0.6, 0.42, 0.9), (-10, sx * 34, sx * 10), 'chest', 40 + sx, -sx, 'gl%d' % (4 + (sx < 0)))
        with m.st(aok=0.0):
            if sx > 0: lolly(m, Fr(a.p(0, -0.04, 0.1), a.R), 1.5, C('#a860ff'), C('#ff8ad0'), 'chest')
            else: peas(m, Fr(a.p(0, -0.04, 0.06), a.R), 1.1, 'chest')
        for i, (x, y, z, L, t) in enumerate(((0.84, -0.42, 1.62, 0.42, 60), (0.84, 0.3, 1.5, 0.4, 62), (0.72, 0.8, 1.3, 0.34, 58), (0.46, 1.22, 1.22, 0.26, 40))):
            d = V((sx * math.sin(rad(t)), 0.35, math.cos(rad(t)))); crystalish(m, (sx * x, y, z), d, L, 0.12, 'chest' if y < 0.7 else 'body', ICED, ICE, ICEL, I_, 5)
    A = slab((0.08, -0.42, 2.2), (0.92, 0.5, 1.06), (-17, 4, -6), 'chest', 3, -1, 'gl0')
    with m.st(aok=0.0): turkey(m, Fr(A.p(-0.04, -0.03, 0.02), A.R @ Euler((0.4, 0.3, 0.5)).to_matrix()), 1.35, 'chest', C('#ffb070'))
    # somebody's whole trolley, nose down in the biggest one: the handle and a wheel still stick out
    m.bones['cart'] = (B.p(0.05, 0, 0.45), 'chest'); cy = V((0.5, 0, 0.87)); cz = V((-0.87, 0, 0.5)); 
    with m.st(aok=0.0): cart(m, Fr(B.p(0.02, 0, 0.4), B.R @ Matrix((cy.cross(cz), cy, cz)).transposed()), 1.0, 'cart', wire=C('#f0f6fa'))
    # ---- snow in every hollow
    g = m.group('snow', voxel=0.032, tris=2000, smooth=5)
    for x, y, z, r_, bn in ((0.4, -0.55, 2.02, (0.26, 0.24, 0.13), 'chest'), (-0.42, -0.52, 2.04, (0.24, 0.26, 0.14), 'chest'), (0, -0.72, 1.94, (0.32, 0.2, 0.14), 'chest'), (0.35, 0.05, 1.96, (0.28, 0.24, 0.12), 'chest'), (-0.4, 0.05, 1.92, (0.24, 0.26, 0.13), 'chest'), (0.1, 0.72, 1.7, (0.42, 0.2, 0.12), 'chest'), (-0.36, 0.98, 1.44, (0.2, 0.28, 0.1), 'body'), (0.42, 1.0, 1.42, (0.18, 0.26, 0.1), 'body'), (0, 1.26, 1.42, (0.26, 0.16, 0.09), 'body')):
        m.ell((x, y, z), r_, SNOW, bn, fuse=g, mat=S_)
    for F, w, d, h, L, bn in TOPS:                                              # a drift on every ledge
        m.ell(F.p(-0.14 * w * L, 0.08 * d, 0.47 * h), (w * 0.16, d * 0.32, 0.075), SNOW, bn, rot=F.R.to_4x4(), fuse=g, mat=S_)
        m.ell(F.p(-0.31 * w * L, 0.02 * d, 0.38 * h), (w * 0.18, d * 0.32, 0.055), SNOW, bn, rot=(F.R @ Euler((0, -0.78 * L, 0)).to_matrix()).to_4x4(), fuse=g, mat=S_)
    m.ell(HD + V((0.0, 0.04, 0.42)), (0.3, 0.24, 0.1), SNOW, 'head', fuse=g, mat=S_); m.ell(HD + V((0.12, -0.12, 0.39)), (0.18, 0.12, 0.07), SNOW, 'head', fuse=g, mat=S_)
    m.sculpt(g, s_lumps(5, 0.03, seed=6)); m.paint((0, 0.2, 1.2), (1.5, 2.5, 0.62), SNOWD, 0.7, group=g)
    # a yellow markdown sticker nobody dared to peel off
    m.stud('hide', (0.7, 0.75, 1.1), (1, 0.15, 0.35), lambda p, n: burst(m, p + n * 0.02, n, 0.2, C('#ffd42a'), C('#d3202c'), 'body', k=10, th=0.02, mat=W_))
    # the breath: two ragged cones of cold that thin away to nothing, and puffs with splinters in them, all kept pea-sized in the mouth
    KB = 0.03; bx_ = V((1, 0, 0)); bz_ = bx_.cross(BD)
    for k, (r1, L, a0) in enumerate(((0.95, 3.1, 0.5), (0.5, 2.7, 0.7))):
        def cone(u, v, k=k, r1=r1, L=L): a = math.tau * u; r_ = (0.07 + r1 * v ** 0.9) * (1 + (0.05 + 0.17 * v) * math.sin(5 * a + 5 * v + k * 2)); return MT + (BD * L * v + bx_ * r_ * math.cos(a) + bz_ * r_ * math.sin(a)) * KB
        pc = m.sheet(cone, 15, 6, 0.004 * KB, C('#dff5ff'), 'cn%d' % k, mat=GLASS, closed=True, vc=lambda u, v, k=k: mix(C('#a5e6ff'), C('#ffffff'), 0.5 + 0.5 * math.sin(math.tau * u * 5 + k)), thr=180); clear(m, pc, lambda p, L=L, a0=a0: a0 * max(0.0, 1 - (p - MT).dot(BD) / KB / L * 1.02) ** 1.1, 2.2)
    for k in range(6): puff(m, 'br%d' % k, MT, 0.03, 70 + k, C('#f4fbff'), 0.36, GLOW, 5, n=3)

    # ---- motion
    small = {**{'br%d' % k: P(s=0.02) for k in range(6)}, 'cn0': P(s=0.02), 'cn1': P(s=0.02), **{'gl%d' % k: P(s=0.01) for k in range(6)}}
    def L4(p):
        for k, v in small.items(): p.setdefault(k, list(v))
        return legs(m, p, sides=QUAD)
    def lit(t, k=1.0, f=6): return {'gl%d' % i: P(s=k * (0.94 + 0.08 * sn(t * f, i * 0.23))) for i in range(6)}
    def breath(t, n=6, k=1.0):
        out = {}
        for i in range(n):
            u = (t + i / n) % 1.0; o = BD * (2.6 * u) + V((0.16 * math.sin(i * 2.4) * u, 0, 0.12 * math.cos(i * 1.7) * u)); out['br%d' % i] = P(loc=tuple(o), rot=(160 * u, 90 * i, 110 * u), s=max(0.02, k * (3 + 19 * u ** 0.8) * (1 - seg(u, 0.78, 1.0))))
        for i in range(2): q = spin(m, 'cn%d' % i, BD, (72 if i else -72) * t * 2)[:6]; z = k / KB * (1 + 0.07 * sn(t * 5, i * 0.4)); out['cn%d' % i] = [*q, z, z, z]
        return out
    def idle(t):
        return L4({'body': T(0.03 * sn(t), 0, -0.02 + 0.02 * sn(t * 2), 0.8 * sn(t * 2, 0.1), 1.2 * sn(t), 0), 'chest': P(rot=(1.4 * sn(t * 2, 0.05), 0.8 * sn(t), 2 * sn(t, 0.2)), s=(1 + 0.02 * sn(t * 2), 1, 1 + 0.022 * sn(t * 2))),
            'neck': R(-3 * sn(t * 2, 0.12), 0, 6 * sn(t, 0.1)), 'head': R(2 * sn(t * 2, 0.3), 5 * sn(t, 0.3), 8 * sn(t, 0.15)), 'jaw': R(15 + 6 * sn(t * 2, 0.2), 0, 3 * sn(t * 3)), 'throat': P(s=1 + 0.2 * sn(t * 2, 0.2)),
            'browL': R(-7 * sn(t, 0.4), 0, 0), 'browR': R(9 * sn(t, 0.1), 0, 0), 'belly': P(s=(1, 1, 1 + 0.03 * sn(t * 2, -0.1))), 'ruff': P(rot=(1.5 * sn(t * 2, -0.1), 0, 1.5 * sn(t)), s=1 + 0.012 * sn(t * 2)), 'tail': R(5 * sn(t * 2, 0.3), 0, 14 * sn(t * 2)), 'fluke': R(8 * sn(t * 2, 0.1), 0, 12 * sn(t * 2, -0.2)), })
    m.clip('idle', 3.2, idle)
    # a heavy lope: hinds shove together, the front comes down on both paws and the whole hill drops onto them. Ground covered in the
    # clip is what he really does (4.4 m/s at scale 1.3), so nothing skates
    PH = {'HL': 0.0, 'HR': 0.9, 'FL': 0.5, 'FR': 0.38}; DUR, ST_ = 0.78, 0.41; STEP = 4.4 * DUR * ST_ / 1.3
    def move(t):
        c = lambda at, k=1: math.cos(math.tau * k * (t - at)); q = c(0.74); dip = max(0, c(0.66)) ** 3
        p = {'body': T(0.03 * sn(t), 0, 0.0 + 0.06 * c(0.4) - 0.07 * dip, 8.5 * q, 2.5 * sn(t), 0), 'chest': R(6 * c(0.8), 0, 4 * sn(t)), 'neck': R(-7 * c(0.76) + 6 * dip, 0, -2 * sn(t)), 'head': R(-6 * c(0.84), 3 * sn(t), -3 * sn(t)), 'jaw': R(17 + 9 * c(0.86), 0, 0),
             'belly': P(loc=(0, 0, -0.05 * c(0.82) - 0.01), rot=(4 * c(0.9), 0, 0), s=(1 + 0.05 * c(0.84), 1, 1)), 'ruff': P(loc=(0, 0.02, -0.03 * c(0.84)), rot=(-7 * c(0.92) + 3, 0, 0), s=1.03 + 0.03 * c(0.95)), 'ruffn': P(rot=(-6 * c(0.95), 0, 0), s=1.03 + 0.03 * c(0.98)), 'tail': R(16 * c(0.95), 0, 6 * sn(t)), 'fluke': R(20 * c(0.08), 0, 8 * sn(t, -0.1)), 'browL': R(8, 0, 0), 'browR': R(8, 0, 0)}
        for k, ph in PH.items(): p['@' + k] = feet_at(t + ph, STEP, 0.34 if k[0] == 'F' else 0.24, ST_, 10, 30)
        return L4(p)
    m.clip('move', DUR, move)
    # rears up on its behind, then the whole freezer section comes down tusks first
    UP_ = {'body': T(0, 0.2, 0.08, -20, 0, 0), 'chest': R(-22, 0, 0), 'neck': R(-12, 0, 0), 'head': R(-8, 0, 0), 'jaw': R(34, 0, 0), '@FL': T(0.12, -0.35, 0.95, 40, 0, 0), '@FR': T(-0.12, -0.35, 0.85, 40, 0, 0), 'tail': R(20, 0, 0), 'browL': R(-14, 0, 0), 'browR': R(-14, 0, 0)}
    DN_ = {'body': T(0, -0.2, -0.1, 10, 0, 0), 'chest': R(13, 0, 0), 'neck': R(12, 0, 0), 'head': R(-4, 0, 0), 'jaw': R(20, 0, 0), '@FL': T(0.08, -0.32, 0, 0, 0, 0), '@FR': T(-0.08, -0.32, 0, 0, 0, 0), 'tail': R(-16, 0, 0), 'fluke': R(-14, 0, 0), 'browL': R(10, 0, 0), 'browR': R(10, 0, 0)}
    def attack(t):
        p = seq(t, [(0, {}), (0.34, UP_, 'o'), (0.5, DN_, 'I'), (0.58, {**DN_, 'chest': R(9, 0, 0), 'jaw': R(4, 0, 0)}, 'o'), (0.68, DN_, 's'), (1, {})])
        u = seg(t, 0.44, 0.78)
        if 0 < u < 1: p = merge(p, {'br%d' % k: P(loc=((k - 2.5) * 0.45 * u, -0.5 - 0.5 * u, -0.72 + 0.2 * u), s=(4 + 15 * u) * (1 - u) + 0.03) for k in range(6)})
        p = merge(p, {'ruff': P(rot=(10 * bump(t, 0.4, 0.56, 0.9), 0, 0), s=1 + 0.12 * bump(t, 0.1, 0.34, 0.6) + 0.08 * bump(t, 0.5, 0.6, 0.9)), 'belly': T(0, 0, -0.07 * bump(t, 0.46, 0.58, 0.8))})
        return L4(p)
    m.clip('attack', 0.86, attack, False)
    m.clip('hit', 0.38, lambda t: L4(seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.03, -4, -3, 5), 'chest': R(-6, 0, 6), 'neck': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(26, 0, 0), 'ruff': P(s=1.1), 'tail': R(18, 0, 0), 'browL': R(-16, 0, 0), 'browR': R(-16, 0, 0)}, 'o'), (1, {})])), False)
    def roar(t, wild=1.0):                                                      # braced low behind an open mouth, the cold coming out of it in one long cone
        q = sn(t * 6) * 1.4 * wild
        return L4(merge({'body': T(0, 0.16, -0.06, -3, q * 0.4, 0), 'chest': R(-5 + q * 0.5, 0, 6 * sn(t) * wild), 'neck': R(-2, 0, 8 * sn(t)), 'head': R(-12 + q, 4 * sn(t, 0.2), 6 * sn(t, 0.05)), 'jaw': R(36 + 2 * q, 0, 0), 'throat': P(loc=(0, -0.08, 0.02), s=1.9 + 0.2 * sn(t * 6)), 'browL': R(12, 0, 0), 'browR': R(12, 0, 0),
            'ruff': P(rot=(5 + q, 0, 0), s=1.1 + 0.015 * q), 'ruffn': P(rot=(4 + q, 0, 0), s=1.08), 'tail': R(22 + 3 * q, 0, 8 * sn(t * 2)), '@FL': T(0.16, -0.16, 0), '@FR': T(-0.16, -0.16, 0)}, breath(t), lit(t, 0.8)))
    m.clip('cast', 1.5, roar)
    # up on his behind, mane on end, the ice lit from inside, both paws raking, cold running off the tusks
    def rage(t):
        q = sn(t * 8); p = {'body': T(0.03 * sn(t * 2), 0.14, 0.02, -13 + 0.8 * q, 2 * sn(t), 0), 'chest': R(-12 + 1.5 * sn(t * 2), 0, 7 * sn(t)), 'neck': R(8, 0, 8 * sn(t, 0.1)), 'head': R(9 + 2.5 * q, 6 * sn(t * 2), 7 * sn(t, 0.15)), 'jaw': R(40 + 3 * q, 0, 0), 'throat': P(loc=(0, -0.08, 0.02), s=1.9 + 0.2 * q), 'browL': R(16, 0, 0), 'browR': R(16, 0, 0),
             'ruff': P(rot=(8 + 1.5 * q, 0, 0), s=1.25 + 0.03 * q), 'ruffn': P(rot=(6, 0, 0), s=1.2 + 0.03 * q), 'belly': P(s=(1.04, 1, 1.05)), 'tail': R(24 + 6 * sn(t * 4), 0, 10 * sn(t * 2)), 'fluke': R(12 * sn(t * 4, -0.1), 0, 0), '@FL': T(0.5, -0.42 - 0.12 * sn(t * 2), 1.2 + 0.2 * sn(t * 2, 0.2), -18, 24, 0), '@FR': T(-0.5, -0.42 - 0.12 * sn(t * 2, 0.5), 1.2 + 0.2 * sn(t * 2, 0.7), -18, -24, 0), '@HL': T(0.08, 0.05, 0), '@HR': T(-0.08, 0.05, 0)}
        for i in range(6):
            u = (t * 2 + i / 6) % 1.0; sx = 1 if i % 2 else -1; tip = HD + V((sx * 0.4, -0.9, -0.92)) - MT; p['br%d' % i] = P(loc=(tip.x + 0.1 * u * sx, tip.y - 0.12 * u, tip.z - 1.0 * u * u), rot=(120 * u, 70 * i, 0), s=(3 + 6 * u) * (1 - seg(u, 0.7, 1)) + 0.02)
        return L4(merge(p, lit(t, 1.05, 4)))
    m.clip('rage', 2.0, rage)
    # the front goes first, the behind stays up a moment out of habit, then the cart gets out of the ice
    KN = {'body': T(0, -0.1, -0.04, 14, 0, 0), 'chest': R(10, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-16, 10, 8), 'jaw': R(22, 0, 0), 'legFL': R(-34, -30, 0), 'shinFL': R(-40, 0, 0), 'legFR': R(-30, 30, 0), 'shinFR': R(-44, 0, 0), 'footFL': R(60, 0, 0), 'footFR': R(60, 0, 0), 'tail': R(30, 0, 0)}
    FL_ = {'body': T(0.1, 0.0, -0.5, 1, 7, 3), 'chest': R(3, 5, -3), 'neck': R(14, 0, 8), 'head': R(-8, 24, 12), 'jaw': R(24, 0, 10), 'legFL': R(-50, -34, 0), 'shinFL': R(-28, 0, 0), 'legFR': R(-46, 34, 0), 'shinFR': R(-34, 0, 0), 'footFL': R(74, 0, 0), 'footFR': R(76, 0, 0), 'legHL': R(-40, -30, 0), 'shinHL': R(70, 0, 0), 'legHR': R(-38, 30, 0), 'shinHR': R(70, 0, 0), 'footHL': R(-30, 0, 0), 'footHR': R(-30, 0, 0), 'tail': R(-14, 0, 14), 'fluke': R(6, 0, 14), 'browL': R(-20, 0, 0), 'browR': R(-20, 0, 0)}
    def death(t):
        p = seq(t, [(0, {}), (0.1, {'body': T(0, 0.08, 0.02, -5, 0, 0), 'neck': R(-16, 0, 0), 'head': R(-16, 0, 0), 'jaw': R(38, 0, 0)}, 'o'), (0.34, KN, 'I'), (0.42, {**KN, 'body': T(0, -0.1, 0.0, 12, 0, 0)}, 'o'), (0.62, FL_, 'I'), (0.68, {**FL_, 'head': R(-14, 20, 12), 'body': T(0.1, 0, -0.46, 0, 6, 3)}, 'o'), (0.76, FL_, 'I'), (1, FL_)])
        d = seg(t, 0.62, 0.86); p['eyes'] = P(s=(1, 1, 1 - 0.93 * d)); p['throat'] = P(s=1 - 0.97 * d)
        p = merge(small, p); p['ruff'] = P(rot=(6 * d, 0, 0), s=1 + 0.1 * bump(t, 0.3, 0.38, 0.5) + 0.1 * bump(t, 0.6, 0.66, 0.8)); u = max(0.0, min(1.0, (t - 0.66) / 0.24))
        if u > 0:
            p['cart'] = P(); a = _wm(m, p, 'cart').translation; h = 3.0 * u * (1 - u); w = V((1.45, -1.5, 0.33)); q = a.lerp(w, u); put(m, p, 'cart', (q.x, q.y, a.z + (w.z - a.z) * u * u + h * 0.45), (34 * min(1, u * 1.5) + 0, -14 * u + 360 * u, 40 * u), 1.0)
        return p
    m.clip('death', 1.9, death, False)
    m.planted = {'idle', 'hit', 'cast'}


def crystalish(m, p, d, L, r, bone, low, col, tip, mat, n=5):
    p, d = V(p), V(d).normalized(); pc = m.lathe([(r * 0.7, -L * 0.2), (r, L * 0.25), (r * 0.8, L * 0.6), (0, L)], col, bone, base=p, axis=d, n=n, mat=mat, thr=20)
    pc['vc'] = [mix(low, col, min(1, 2 * k)) if k < 0.5 else mix(col, tip, 2 * k - 1) for k in [max(0, min(1, (v - p).dot(d) / L)) for v in pc['v']]]
    return pc


# ------------------------------------------------------------------ boss_sister_slush
def drum(m, top, bone, pad):
    """The censer: a slush machine's drum on chains. Chrome lid and tray, a clear barrel, cherry slush glowing in it, a tap."""
    CH = C('#c9d4dc'); CHD = C('#56636f'); RED = C('#e2203c'); W_ = 'srfw_wax'; q = lambda x, y, z: V(top) + V((x, y, z))
    m.lathe([(0.02, 0.0), (0.05, -0.02), (0.06, -0.06), (0.15, -0.1), (0.23, -0.16), (0.25, -0.2), (0.25, -0.24), (0.2, -0.25)], CH, bone, base=q(0, 0, 0), n=14, mat=W_, thr=35)
    m.lathe([(0.19, -0.24), (0.215, -0.28), (0.215, -0.5), (0.19, -0.55)], C('#d9f2ff'), bone, base=q(0, 0, 0), n=14, mat=GLASS, thr=60)['al'] = 0.3
    m.lathe([(0, -0.27), (0.12, -0.3), (0.185, -0.36), (0.19, -0.5), (0.15, -0.55), (0, -0.55)], RED, bone, base=q(0, 0, 0), n=12, mat='lamp', thr=180)
    m.lathe([(0.19, -0.54), (0.25, -0.55), (0.26, -0.6), (0.21, -0.65), (0.1, -0.69), (0.06, -0.76), (0, -0.78)], CH, bone, base=q(0, 0, 0), n=14, mat=W_, thr=35)
    for a in (30, 150, 270):
        c, s = math.cos(rad(a)), math.sin(rad(a)); m.cone(q(0.235 * c, 0.235 * s, -0.2), q(0.235 * c, 0.235 * s, -0.58), 0.018, 0.018, CHD, bone, n=5, mat=W_); m.cone(q(0.21 * c, 0.21 * s, -0.17), q(0.0, 0.0, 0.18), 0.009, 0.009, CHD, bone, n=4, mat=W_)
        icicle(m, q(0.2 * math.cos(rad(a + 50)), 0.2 * math.sin(rad(a + 50)), -0.62), (0, 0, -1), 0.16 + 0.05 * (a == 30), 0.03, bone, C('#ff9aac'), C('#ffd6de'))
    m.bx(q(0, -0.27, -0.6), (0.07, 0.1, 0.06), CHD, bone, mat=W_); m.cone(q(0, -0.31, -0.6), q(0, -0.31, -0.7), 0.026, 0.02, CH, bone, n=6, mat=W_); m.cone(q(0, -0.3, -0.57), q(0, -0.37, -0.44), 0.014, 0.014, CHD, bone, n=5, mat=W_); m.ball(q(0, -0.375, -0.43), 0.032, C('#ffd02a'), bone, mat=W_, sub=1)
    for i in range(3):
        a = math.tau * i / 3; m.bx(q(0.1 * math.cos(a), 0.1 * math.sin(a), -0.4), (0.2, 0.02, 0.1), C('#ffe3e8'), pad, rot=(0, 25, math.degrees(a)), mat=W_, bevel=0.006)


@model('boss_sister_slush', tris=27500, size=3.1)
def boss_sister_slush(m):
    """The last sister of the Slush Chapel. Her habit is black ice, frosted dull, down to the knee and blue raspberry from there,
    and it never decides which. A starched cornette frozen mid-flap, a wheel of shards, the big cup, and a slush machine for a censer."""
    b(m); m.seethru = {GLASS: 0.3}; m.floor = False; m.gmat = {}
    NAVY = C('#161d3e'); NAVD = C('#090c20'); MID = C('#24489a'); SLUSH = C('#2aa0f2'); SLUL = C('#a6e8ff'); CHER = C('#c3122f'); CHED = C('#7a0a26'); CHEL = C('#ff8a9c'); WHITE_ = C('#f2f7fc'); SHD = C('#9db9d8'); FACE = C('#b4d6e6'); BLUEB = C('#1c48d0'); RED = C('#e2203c'); GLOW = C('#6fe6ff'); ICE = C('#86cdf2'); ICEL = C('#e2f7ff'); FROST = C('#8fb0d6'); STARCH = C('#7f9fce'); STARCHD = C('#3d5a92')
    m.keep_col(WHITE_, FACE, RED); m.wsmooth = 40; m.cavity = 0.55; m.hue = 0.06; m.ao = 0.45; m.cool = 0.14; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    NS = 6; ang = [rad(-90 + 60 * i) for i in range(NS)]                    # 0 = the front
    m.bone('base', (0, 0.02, 1.5)); m.bone('body', (0, 0.02, 1.5), 'base'); m.bone('chest', (0, 0.02, 1.78), 'body'); m.bone('neck', (0, 0.0, 2.2), 'chest'); m.bone('head', (0, -0.04, 2.42), 'neck'); m.bone('jaw', (0, -0.1, 2.52), 'head'); m.bone('pool', (0, 0, 0))
    for i, a in enumerate(ang):
        m.bone('sk%d' % i, (0.34 * math.cos(a), 0.3 * math.sin(a), 1.02), 'base'); m.bone('hm%d' % i, (0.62 * math.cos(a), 0.56 * math.sin(a), 0.48), 'sk%d' % i)
    HB = V((0, 0.68, 3.2)); m.bone('halo', HB, 'neck'); m.bone('ring', HB, 'halo')
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('wing' + s_, (sx * 0.12, 0.02, 2.98), 'head'); m.bone('tip' + s_, (sx * 0.56, 0.0, 3.2), 'wing' + s_)
    for i, p in enumerate(((0, 0.2, 2.7), (0, 0.34, 2.1), (0, 0.5, 1.5))): m.bone('veil%d' % i, p, 'head' if i == 0 else 'veil%d' % (i - 1))
    AR = {1: [V((0.3, 0.0, 2.02)), V((0.62, -0.02, 1.68)), V((0.5, -0.46, 1.78))], -1: [V((-0.3, 0.0, 2.02)), V((-0.66, -0.12, 1.86)), V((-0.7, -0.58, 2.1))]}
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('arm' + s_, AR[sx][0], 'chest'); m.bone('fore' + s_, AR[sx][1], 'arm' + s_); m.bone('hand' + s_, AR[sx][2], 'fore' + s_)
    HR = V((-0.72, -0.72, 2.08)); LK = 0.34; m.bone('ch1', HR, 'handR'); m.bone('ch2', HR + V((0, 0, -LK)), 'ch1'); m.bone('cen', HR + V((0, 0, -2 * LK)), 'ch2'); m.bone('pad', HR + V((0, 0, -1.1)), 'cen')
    m.bone('ln1', HR, 'ch1'); m.bone('ln2', HR + V((0, 0, -LK)), 'ch2')         # the links alone: they stretch, what hangs on them does not
    for k in range(3): m.bone('br%d' % k, HR + V((0, 0, -0.98)), 'cen')
    PK = V((0, 0.05, 1.32)); m.bone('arc', PK); m.bone('pour', PK)              # the swing's smear and the poured slush wait pea-sized inside the habit

    def w_hab(p):
        out = {}; a = (math.atan2(p.y, p.x) - ang[0]) / math.tau * NS % NS; i = int(a) % NS; f = a - int(a); f = f * f * (3 - 2 * f)
        t1 = 1 - seg(p.z, 0.8, 1.35); t2 = 1 - seg(p.z, 0.2, 0.7); up = seg(p.z, 1.5, 1.85); bs = 1 - seg(p.z, 1.15, 1.6)
        out['chest'] = up; out['body'] = (1 - up) * (1 - t1) * (1 - bs); out['base'] = (1 - up) * (1 - t1) * bs
        for k, q in ((i, 1 - f), ((i + 1) % NS, f)):
            out['sk%d' % k] = t1 * (1 - t2) * q; out['hm%d' % k] = t1 * t2 * q
        return {k: v for k, v in out.items() if v > 0.01} or {'body': 1.0}
    # ---- the habit: one bell of black ice, dull with frost, whose folds run down into wet slush
    tide = lambda x, y: 0.66 + 0.2 * np.sin(np.arctan2(y, x) * 5 + 1) + 0.12 * np.sin(np.arctan2(y, x) * 11)      # where it melts, ragged
    g = m.group('habit', voxel=0.026, tris=6400, smooth=4); m.gmat[g] = lambda p: S_ if p.z > tide(p.x, p.y) else I_
    with m.weights(w_hab):
        m.lathe([(0, 0.03), (0.86, 0.03), (0.88, 0.12), (0.74, 0.42), (0.58, 0.8), (0.44, 1.15), (0.32, 1.48), (0.265, 1.68), (0.3, 1.86), (0.33, 2.02), (0.24, 2.16), (0.1, 2.24), (0, 2.24)], NAVY, 'body', n=28, fuse=g, mat=I_, scale=(1, 0.9, 1))
    big = s_folds((0, 0, 0), 13, 1.0, 1.75, 0.5, wob=0.9, seed=3)
    m.sculpt(g, s_folds((0, 0, 0), 13, 0.085, 1.6, 0.15, wob=0.9, seed=3)); m.sculpt(g, s_folds((0, 0, 0), 29, 0.02, 1.1, 0.1, wob=1.4, seed=8)); m.sculpt(g, s_planes(7, 0.014, seed=5)); m.sculpt(g, s_wrinkle((0, 0, 1.66), (0, 0, 1), 0.075, 0.014, 0.26))
    def melt(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]
        e = tide(P_[:, 0], P_[:, 1]) + 0.06 * vnoise(P_, 5, 4); dry = sstep(P_[:, 2], e - 0.04, e + 0.1); Nh = np.zeros_like(P_); Nh[:, 0] = 1; n = vnoise(P_, 14, 9)
        C_ = up_(MID, sstep(P_[:, 2], 1.25, 0.7) * 0.35); C_ = up_(NAVD, dry * np.clip(-big(P_, Nh), 0, 1) * 0.8)
        C_ = up_(FROST, dry * (0.62 * np.clip(big(P_, Nh) - 0.05, 0, 1) ** 1.5 * (0.75 + 0.5 * n) + 0.3 * np.clip(fbm(P_, 6, 2, 12) - 0.12, 0, 1) * 2))                   # rime on the ridges and in patches
        crack = np.minimum(np.abs(vnoise(P_ * (1, 1, 0.6), 2.6, 41)) / 0.035, np.abs(vnoise(P_, 4.3, 47)) / 0.03); C_ = up_(C('#bcdcf4'), dry * 0.75 * np.exp(-crack ** 2) * (vnoise(P_, 1.7, 51) > -0.1))   # frozen through, and cracked
        k = 1 - sstep(P_[:, 2], e - 0.3, e + 0.05); k2 = 1 - sstep(P_[:, 2], 0.05, 0.34); C_ = up_(SLUSH, k * 0.95); C_ = up_(SLUL, k2 * 0.6 + 0.25 * k * (n > 0.35))
        return up_(SLUL, np.exp(-((P_[:, 2] - e - 0.03) / 0.035) ** 2) * 0.8)
    m.pattern(g, melt)
    # ---- the slush it stands in: a wide thin puddle, crushed ice all through it, foam at the rim, cherry stirred in
    g = m.group('pool', voxel=0.026, tris=2400, smooth=2); rim = lambda a: 1.17 + 0.07 * math.sin(3 * a + 1) + 0.05 * math.sin(7 * a) + 0.03 * math.sin(13 * a + 2)
    m.fin([(rim(math.tau * i / 40) * math.cos(math.tau * i / 40), rim(math.tau * i / 40) * math.sin(math.tau * i / 40) * 0.95, 0.03) for i in range(40)], 0.075, SLUSH, 'pool', fuse=g, mat=S_); m.ell((0, 0, 0.02), (1.02, 0.96, 0.11), SLUSH, 'pool', fuse=g, mat=S_)
    m.sculpt(g, s_lumps(13, 0.035, seed=2)); m.sculpt(g, s_planes(19, 0.02, seed=3))
    def stir(P_, C_):
        r = np.hypot(P_[:, 0], P_[:, 1] / 0.95); a = np.arctan2(P_[:, 1], P_[:, 0]); up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; g_ = vnoise(P_, 24, 5)
        C_ = up_(C('#1468c0'), 0.7 * sstep(r, 1.05, 0.8)); C_ = up_(SLUL, 0.55 * sstep(g_, 0.1, 0.6)); C_ = up_(MID, 0.45 * sstep(-g_, 0.2, 0.7))
        C_ = up_(C('#e23a5c'), 0.85 * sstep(np.sin(3 * a + 9 * r + 1.2 * vnoise(P_, 3, 8)), 0.72, 0.95) * sstep(r, 0.82, 0.92) * sstep(r, 1.15, 1.08)); return up_(C('#e9f8ff'), sstep(r + 0.05 * g_, 1.06, 1.15))
    m.pattern(g, stir); rnd = random.Random(5)
    for i in range(30):                                                       # cubes nobody finished
        a = math.tau * (i + rnd.random()) / 30; r_ = rnd.uniform(0.93, 1.16); s = rnd.uniform(0.05, 0.1); m.bx((r_ * math.cos(a), r_ * math.sin(a) * 0.95, 0.07 + s * 0.3), (s, s, s * 0.9), (ICEL, ICE, C('#5fb8f0'), CHEL)[(i * 5) % 7 % 4], 'pool', rot=(rnd.uniform(0, 90), rnd.uniform(0, 90), rnd.uniform(0, 90)), mat=I_, bevel=0)
    for k, (deg, H_) in enumerate(((-32, 0.95), (100, 1.15), (208, 0.85))):       # three waves that froze as they broke: sharp, clear, leaning out
        a0 = rad(deg); m.bone('cr%d' % k, (0.84 * math.cos(a0), 0.8 * math.sin(a0), 0.03), 'hm%d' % (int(round((a0 - ang[0]) / math.tau * NS)) % NS))
        for j in range(5):
            a = a0 + (j - 2) * 0.17; c, s = math.cos(a), math.sin(a) * 0.95; h = H_ * (0.5, 0.82, 1.0, 0.7, 0.42)[j]; o = V((c, s, 0)); p0 = o * 0.86 + V((0, 0, 0.0)); w = 0.12 + 0.03 * h
            pts = [p0, p0 + o * h * 0.14 + V((0, 0, h * 0.42)), p0 + o * h * 0.3 + V((0, 0, h * 0.8)), p0 + o * h * 0.62 + V((0, 0, h))]; sd = V((-s, c, 0)).normalized(); bm_ = []
            pc = m.tube(pts, [w, w * 0.85, w * 0.5, 0.004], ICE, 'cr%d' % k, fuse=None, mat=I_, n=5, sub=1, thr=15); pc['vc'] = [mix(mix(C('#1f77cc'), ICE, min(1, v.z / (h * 0.5))), WHITE_, max(0, v.z / h - 0.55) * 2.0) for v in pc['v']]
    for i in range(13):                                                       # and small wet splashes between them
        a = math.tau * (i + rnd.uniform(-0.25, 0.25)) / 13; c, s = math.cos(a), math.sin(a) * 0.94; L = (0.26, 0.16, 0.21)[i % 3]; w = 0.075; i0 = int(round((a - ang[0]) / math.tau * NS)) % NS; p0 = V((c * 0.87, s * 0.87, 0.05)); o = V((c, s, 0))
        with m.paintfn(lambda v, col, L=L: mix(SLUSH, ICEL, min(1, max(0, (v.z - 0.1) / (L * 0.9))))):
            m.tube([p0, p0 + o * L * 0.42 + V((0, 0, L * 0.5)), p0 + o * L * 0.5 + V((0, 0, L * 1.2))], [w, w * 0.6, 0.006], SLUSH, 'hm%d' % i0, fuse=None, mat=I_, n=6, sub=2, thr=60)
    # ---- a scapular of cherry slush down the front, frozen in folds, frosted at the edge, bubbles still in it
    def scap(u, v):
        x = (u - 0.5) * 2; z = 2.06 - 1.36 * v; r_ = np.interp(z, [0.4, 0.8, 1.15, 1.48, 1.68, 1.86, 2.06], [0.8, 0.62, 0.485, 0.36, 0.31, 0.34, 0.335]); a = rad(-90) + x * (0.62 - 0.18 * v); r_ += (0.012 + 0.05 * v) * math.cos(x * 8.2 + 0.7 * math.sin(3 * v)) + 0.02 * v
        return V((r_ * 1.09 * math.cos(a), r_ * 1.03 * math.sin(a) - 0.02, z - 0.07 * math.sin(u * 19) * v))
    def scol(u, v):
        x = (u - 0.5) * 2; f = math.cos(x * 8.2 + 0.7 * math.sin(3 * v)); c = mix(mix(CHED, CHER, min(1, v * 1.7)), CHEL, max(0, v - 0.55) * 1.7); c = mix(dark(c, 0.6), c, 0.5 + 0.5 * f)
        return mix(c, C('#ffe3ea'), 0.85 if u < 0.05 or u > 0.95 else 0.35 * max(0, math.sin(v * 21 + x * 5)) ** 6 * (1 - v))
    m.sheet(scap, 14, 9, 0.055, CHER, 'body', mat=S_, wfn=lambda u, v: w_hab(scap(u, v)), vc=scol, flip=False, thr=70)
    for i in range(16):
        u, v = 0.14 + 0.72 * rnd.random(), 0.3 + 0.66 * rnd.random(); p = scap(u, v); q = V((p.x, p.y, 0.15)).normalized(); r_ = rnd.uniform(0.014, 0.03); pc = m.lathe([(r_, 0), (r_ * 0.7, r_ * 0.7), (0, r_)], C('#ffc4ce'), 'body', base=p + q * 0.024, axis=q, n=6, mat=I_, thr=180); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(7):
        p = scap((i + 0.5) / 7, 1.0); pc = icicle(m, p, (0, -0.12, -1), 0.13 + 0.1 * (i % 3), 0.045, 'body', CHER, CHEL); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(15):
        a = math.tau * i / 15; p = V((0.31 * math.cos(a), 0.285 * math.sin(a) - 0.01, 1.64 - 0.05 * max(0, -math.sin(a)))); m.bx(p, (0.075, 0.075, 0.075), ICEL if i % 2 else ICE, 'body', rot=(20 * i, 33 * i, 47 * i), mat=I_, bevel=0.012)
    m.bone('ros', (0.12, -0.33, 1.58), 'body')
    for i in range(5): m.bx((0.13 + 0.012 * i, -0.405 - 0.02 * i, 1.5 - 0.085 * i), (0.055,) * 3, ICEL if i % 2 else ICE, 'ros', rot=(30 * i, 20, 40 * i), mat=I_, bevel=0.01)
    def straw3(a, b_, bone, r_=0.022, k=7):
        a, b_ = V(a), V(b_)
        for i in range(k): m.cone(a.lerp(b_, i / k), a.lerp(b_, (i + 1) / k), r_, r_, WHITE_ if i % 2 == 0 else RED, bone, n=6, mat=W_, cap=i in (0, k - 1))
    straw3((0.19, -0.56, 1.14), (0.2, -0.6, 0.78), 'ros'); straw3((0.07, -0.59, 1.02), (0.32, -0.59, 1.02), 'ros', k=5)
    # ---- sleeves like bells, frosted to the elbow, the drip still on them; long ice hands
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        sh, el, wr = AR[sx]; g = m.group('slv' + s_, voxel=0.02, tris=1000, smooth=4); d2 = (wr - el).normalized(); m.gmat[g] = lambda p, wr=wr: I_ if p.z < wr.z - 0.2 else S_
        m.ell(sh, (0.16, 0.15, 0.17), NAVY, 'arm' + s_, fuse=g, mat=I_); m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.02, 0, 0.02)), el], [0.145, 0.125, 0.12], NAVY, 'arm' + s_, fuse=g, mat=I_, n=10)
        m.tube([el, el.lerp(wr, 0.45) + V((0, 0, -0.04)), wr + V((0, 0, -0.07))], [0.125, 0.155, 0.21], NAVY, 'fore' + s_, fuse=g, mat=I_, n=12); m.ell(el.lerp(wr, 0.75) + V((0, 0.02, -0.26)), (0.09, 0.17, 0.2), NAVY, 'fore' + s_, fuse=g, mat=I_)
        m.sculpt(g, s_wrinkle(el, d2, 0.07, 0.018, 0.22, seed=sx + 4)); m.sculpt(g, s_planes(8, 0.012, seed=7)); m.paint(wr + V((0, 0, -0.1)), (0.26, 0.2, 0.34), MID, 0.6, group=g); m.paint(sh + V((sx * 0.05, 0, 0.13)), (0.17, 0.2, 0.09), FROST, 0.7, group=g); m.paint(el.lerp(wr, 0.5) + V((0, 0, 0.13)), (0.13, 0.26, 0.06), FROST, 0.6, group=g); m.paint(wr + V((0, -0.02, -0.34)), (0.3, 0.3, 0.2), SLUSH, 0.95, group=g)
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
    m.ball(CP + V((0, 0, 0.21)), (0.13, 0.13, 0.12), SLUSH, 'cup', mat=S_, sub=2); straw3(CP + V((0.02, 0, 0.2)), CP + V((0.06, 0.02, 0.56)), 'cup', 0.024, 8); straw3(CP + V((0.06, 0.02, 0.56)), CP + V((0.0, -0.17, 0.64)), 'cup', 0.024, 4)
    # ---- the censer
    chain(m, [HR + V((0, 0, 0.02)), HR + V((0, 0, -LK))], 0.03, C('#b8c4cc'), 'ln1', mat=W_); chain(m, [HR + V((0, 0, -LK)), HR + V((0, 0, -0.54))], 0.03, C('#b8c4cc'), 'ln2', mat=W_); drum(m, HR + V((0, 0, -0.7)), 'cen', 'pad')
    clear(m, m.lathe([(0.155, 0.2), (0.15, 0.27), (0.11, 0.35), (0.05, 0.385), (0, 0.39)], C('#e6f6ff'), 'cup', base=CP, n=12, mat=GLASS, thr=180), 0.45)
    # frost off the drum: three soft puffs, thin at the edge
    for k in range(3): puff(m, 'br%d' % k, HR + V((0, 0, -0.98)), 0.03, 30 + k, C('#ffd9e2'), 0.3, GLOW, 5)
    # the swing leaves a sickle of cherry slush in the air: leading edge at -Y, thinning away behind it
    KA = 0.05
    def sick(u, v): a = rad(-90 - 118 * u); r_ = 1.02 + (v - 0.5) * 0.62 * (1 - u) ** 0.8 + 0.05 * math.sin(u * 23) * (1 - u); return PK + V((r_ * math.cos(a), r_ * math.sin(a), 0.05 * math.sin(u * 9))) * KA
    pc = m.sheet(sick, 14, 3, 0.05 * KA, CHER, 'arc', mat=GLASS, vc=lambda u, v: mix(mix(CHER, C('#ff5a74'), abs(2 * v - 1)), CHEL, u), thr=180); clear(m, pc, lambda p: 0.92 * (1 - ((-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 / 118 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 119 else 0)) ** 0.8 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 118 or (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 > 300 else 0.0, 1.8)
    for i in range(9):                                                        # and flecks that come off its outer edge
        u = 0.12 + 0.6 * i / 9; q = sick(u, 1.05 + 0.2 * (i % 3)); clear(m, m.ball(q + V((0, 0, rnd.uniform(-0.05, 0.05))) * KA, rnd.uniform(0.016, 0.034) * KA, C('#ff4a68'), 'arc', mat=GLASS, sub=1), 0.9, 1.6)
    KP = 0.05                                                                  # what comes out of the cup, one metre long, spreading where it lands
    pc = m.tube([PK + V((0.012 * i ** 0.8 * math.sin(i * 2.1), 0.012 * i ** 0.8 * math.cos(i * 1.7), -i / 8)) * KP for i in range(9)], [r_ * KP for r_ in (0.05, 0.095, 0.05, 0.075, 0.04, 0.07, 0.04, 0.08, 0.24)], CHER, 'pour', fuse=None, mat=GLASS, n=7, sub=1); pc['vc'] = [mix(C('#e01c40'), C('#ff7f96'), 0.5 + 0.5 * math.sin((PK.z - v.z) / KP * 19)) for v in pc['v']]; clear(m, pc, lambda v: 0.72 + 0.2 * math.sin((PK.z - v.z) / KP * 11), 2.0)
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
    # ---- a white ring of coif round the face, a flat blue collar, and the great cornette, stiff as a board
    g = m.group('coif', voxel=0.02, tris=1300, smooth=4); m.ell(HC + V((0, 0.13, 0.02)), (0.255, 0.18, 0.31), WHITE_, 'head', fuse=g, mat=S_)
    for i in range(16): a = math.tau * i / 16; m.ell(HC + V((0.232 * math.cos(a), -0.045 - 0.02 * math.sin(a), 0.01 + 0.295 * math.sin(a))), (0.048, 0.07, 0.048), WHITE_, 'head', fuse=g, mat=S_, sub=1)
    g = m.group('collar', voxel=0.02, tris=900, smooth=3); COL = C('#5b93cc'); m.lathe([(0, 2.34), (0.17, 2.33), (0.24, 2.27), (0.37, 2.2), (0.41, 2.165), (0.4, 2.13), (0.3, 2.13), (0, 2.13)], COL, 'chest', fuse=g, mat=S_, n=24, scale=(1, 0.95, 1))
    m.sculpt(g, s_folds((0, 0, 0), 26, 0.02, 2.33, 2.15, wob=0.25, seed=6)); m.paint((0, 0, 2.33), (0.27, 0.27, 0.07), C('#23407a'), 0.85, group=g)
    for i in range(24): a = math.tau * i / 24; m.paint((0.41 * math.cos(a), 0.39 * math.sin(a), 2.15), (0.05, 0.05, 0.03), C('#cfe8fa'), 0.8, group=g)
    VS = [0, 0.09, 0.3, 0.5, 0.7, 0.91, 1.0]
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        def wing(u, v, sx=sx):                                               # u out along the wing, v front to back
            v = float(np.interp(v, [i / 6 for i in range(7)], VS)); x = 0.02 + 0.98 * u; y = -0.3 + 0.62 * v * (1 - 0.35 * u) + 0.16 * u; z = 2.98 + 0.42 * math.sin(min(1.0, u * 1.12) * 2.1) - 0.2 * u ** 3 + (0.1 + 0.16 * u) * (2 * v - 1) ** 2 - 0.05 * v
            return V((sx * x, y, z))
        def wcol(u, v):
            v = float(np.interp(v, [i / 6 for i in range(7)], VS)); c = mix(STARCHD, STARCH, 0.25 + 0.75 * u); c = mix(c, SHD, 0.7 * abs(math.sin(u * 7 + v)) ** 8)
            return WHITE_ if v < 0.02 or v > 0.98 or u > 0.98 else mix(c, WHITE_, 0.25 if v < 0.1 or v > 0.9 else 0)
        ww = lambda u, v, s_=s_: {'head': max(0, 1 - 4 * u), 'wing' + s_: min(1, 4 * u) * (1 - seg(u, 0.45, 0.8)), 'tip' + s_: seg(u, 0.45, 0.8)}
        m.sheet(wing, 10, 6, lambda u, v: 0.055 - 0.02 * u, WHITE_, 'head', mat=S_, wfn=ww, vc=wcol, flip=sx < 0, back=1.9, thr=70)
        for i in range(6):
            u = 0.3 + 0.135 * i; p = wing(min(1, u), 0.02); icicle(m, p, (0, -0.1, -1), 0.13 + 0.14 * u + 0.07 * (i % 2), 0.03, ('tip' if u > 0.6 else 'wing') + s_, WHITE_, ICE)
    # ---- the veil: black, drawn over the crown and round the coif so the face sits in the dark, over both shoulders, and
    # ---- down her back in six deep folds that end as a frozen wave
    VT = [0, 0.07, 0.17, 0.29, 0.42, 0.53, 0.68, 0.84, 1.0]
    def veil(u, v):
        f = lambda *q: float(np.interp(v, VT, q)); x = (u - 0.5) * 2; g_ = seg(v, 0.36, 0.72); r_ = f(0.02, 0.2, 0.315, 0.355, 0.36, 0.49, 0.55, 0.64, 0.86); z = f(3.05, 3.02, 2.88, 2.62, 2.34, 2.06, 1.66, 1.26, 0.92)
        a = rad(x * f(132, 130, 126, 122, 124, 116, 76, 62, 58)); w = math.cos(a * 6.4 + 0.5 * math.sin(3 * v)); r_ *= 1 + (0.02 + 0.17 * g_) * w; k = seg(v, 0.8, 1.0); r_ += 0.12 * k * max(0, w); z += 0.1 * k * w
        sy = f(0.8, 0.85, 0.86, 0.84, 0.84, 0.9, 0.8, 0.85, 0.95); return V((r_ * math.sin(a), 0.05 + r_ * math.cos(a) * sy, z))
    def vw(u, v):
        k1, k2 = seg(v, 0.38, 0.6), seg(v, 0.68, 0.92); fr = abs(u - 0.5) * 2; on = seg(fr, 0.55, 0.9) * bump(v, 0.38, 0.53, 0.7)                             # its front corners lie on the shoulders
        q = {'veil0': 1 - k1, 'veil1': k1 * (1 - k2), 'veil2': k1 * k2}; q = {a: x * (1 - on) for a, x in q.items()}; q['chest'] = on; return {a: x for a, x in q.items() if x > 0.01}
    def vcol(u, v):
        a = (u - 0.5) * 2 * float(np.interp(v, VT, (132, 130, 126, 122, 124, 116, 76, 62, 58))); w = math.cos(rad(a) * 6.4 + 0.5 * math.sin(3 * v)) if v > 0.4 else 0.0
        c = mix(NAVD, NAVY, 0.55 + 0.45 * w); c = mix(c, SLUSH, max(0, v - 0.7) * 2.6); c = mix(c, FROST, 0.45 * max(0, w) ** 3 * seg(v, 0.45, 0.7)); return mix(c, SLUL, 0.7) if v > 0.96 else mix(c, C('#33508c'), 0.7) if (u < 0.03 or u > 0.97) and v < 0.6 else c
    m.sheet(veil, 28, 13, 0.034, NAVY, 'veil0', mat=S_, wfn=vw, vc=vcol, flip=False, thr=80, back=0.6)
    for i in range(11): u = (i + 0.5) / 11; p = veil(u, 1.0); icicle(m, p, (p.x * 0.7, 0.75, -0.3 - 0.3 * (i % 2)), 0.2 + 0.18 * (i % 3) / 2, 0.045, 'veil2', SLUSH, ICEL)
    # ---- the halo: a wheel of shards on a ring of cold light, big enough to clear the starch from above
    hc = HB; hn = V((0, -0.86, 0.51)).normalized(); F = frame_zy(hn, (0, 0, 1)); RH = 0.8; m.torus(hc, RH, 0.026, GLOW, 'halo', rot=F, mat='glow', n=32, m=5)
    for i in range(12):
        a = math.tau * i / 12; d = F @ V((math.sin(a), math.cos(a), 0)); L = 0.5 if i % 2 == 0 else 0.28
        pc = m.lathe([(0.0, -0.13), (0.09 if i % 2 == 0 else 0.06, 0.04), (0.06 if i % 2 == 0 else 0.04, L * 0.6), (0, L)], ICE, 'ring', base=hc + d * (RH + 0.06), axis=d, n=4, mat=I_, thr=20); pc['vc'] = [mix(C('#2f8ee0'), ICEL, min(1, max(0, (v - hc).dot(d) - RH) / L * 1.3)) for v in pc['v']]
        if i % 2: m.ball(hc + d * RH, 0.05, GLOW, 'ring', mat='glow', sub=1)
    m.dg = [((['ros'], (0.2, -0.56, 0.85)), dict(freq=1.2, damp=0.25, lim=30))]
    m.bone('chip', PK)
    for i in range(9): d = V((rnd.uniform(-1, 1), rnd.uniform(-1.2, -0.1), rnd.uniform(-0.6, 1))).normalized(); crystalish(m, PK + d * 0.05, d, 0.022 * rnd.uniform(0.6, 1.3), 0.007, 'chip', SLUSH, ICE, WHITE_, I_, 4)

    # ---- motion. The habit moves in surges and stops dead between them: it flows, then it freezes. The hem never leaves the slush
    HAX = hn; D0 = V((0.02, 0.02, -1)); HL = AR[1][2]; HRW = AR[-1][2]; NIL = 0.02
    def surge(t, k=2): x = t * k; i = math.floor(x); return (i + ease(min(1.0, (x - i) * 1.5))) / k
    def skirt(t, amp=1.0, back=0.0, turns=1, flare=0.0, crest=1.0):
        s = surge(t); out = {'pool': P(rot=(0, 0, -60 * s * turns), s=(1 + 0.02 * sn(s, 0.2) + 0.1 * flare, 1 + 0.02 * sn(s, 0.2) + 0.1 * flare, 1 + 0.12 * sn(s * 2) * amp + 1.3 * flare))}
        for i, a in enumerate(ang):
            w = math.sin(math.tau * (s * turns - i / NS)); w2 = math.sin(math.tau * (s * turns - i / NS - 0.16)); c, d = math.cos(a), math.sin(a); k = amp * 4 * w + flare * 9; k2 = amp * 7 * w2 + flare * 14
            up = 0.62 * math.sin(rad(max(0, k))) + 0.45 * math.sin(rad(max(0, k + k2)))                                                             # what the outward swing lifts, the hem gets back in length
            out['sk%d' % i] = P(loc=(0, back * 0.05, 0), rot=(d * k + back * 7, -c * k, 0)); out['hm%d' % i] = P(loc=(c * 0.03 * w2 * amp, d * 0.03 * w2 * amp + back * 0.07, -0.55 * up), rot=(d * k2 + back * 9, -c * k2, 0), s=(1, 1, 1 + 0.05 * w2 * amp + 0.7 * up))
        for i in range(3): out['cr%d' % i] = P(s=(1 + 0.25 * (crest - 1), 1 + 0.25 * (crest - 1), crest * (1 + 0.05 * amp * sn(s, i / 3))))
        return out
    def veils(t, amp=1.0, back=0.0): return {'veil%d' % i: R(amp * (1.5 + 2 * i) * sn(t, -0.17 * i) + back * (3 + 7 * i), 0, amp * 2 * sn(t, 0.3 - 0.15 * i)) for i in range(3)}
    def halo(t, deg=60, s=1.0, out=1.0): return {'ring': [*spin(m, 'ring', HAX, deg * t)[:6], out, out, out], 'halo': P(loc=(0, 0, 0.035 * sn(t)), s=s)}
    def smoke(t, n=3, k=1.0):
        out = {}
        for i in range(n):
            u = (t + i / n) % 1.0; sc = max(NIL, k * (2 + 8 * u ** 0.7) * (1 - seg(u, 0.6, 1.0))); out['br%d' % i] = P(loc=(0.12 * math.sin(u * 6 + i), 0.1 * u, 0.25 + 0.95 * u), rot=(0, 0, 160 * u), s=sc)
        return out
    def hang(p, d1, d2=None, d3=None, st=0.0):                                # the chain by hand: where each length of it points in the world, and how far it is pulled out
        aim(m, p, 'ch1', d1); aim(m, p, 'ch2', d2 or d1, (0, 0, -LK * st)); aim(m, p, 'cen', d3 or d2 or d1, (0, 0, -LK * st)); p['ln1'] = P(s=(1, 1, 1 + st)); p['ln2'] = P(s=(1, 1, 1 + st)); return p
    small = {k: P(s=NIL) for k in ('arc', 'pour', 'chip')}
    def base(t, **k):
        return merge(small, {'base': T(0.035 * sn(t), 0, 0), 'body': T(0, 0, 0.02 * sn(t * 2), 0, 1.6 * sn(t), 0), 'chest': P(rot=(4 + 1.5 * sn(t * 2), 1.5 * sn(t, 0.1), 3 * sn(t)), s=(1 + 0.012 * sn(t * 2),) * 3), 'neck': R(6 + 2 * sn(t * 2, 0.2), 0, 0), 'head': R(-7 + 2 * sn(t, 0.2), 11 * sn(t, 0.0), 7 * sn(t, 0.0)), 'jaw': R(2 + 3 * max(0, sn(t * 2)), 0, 0),
            'armL': R(2 * sn(t, 0.0), 0, 2 * sn(t)), 'foreL': R(3 * sn(t * 2, 0.0), 0, 0), 'cup': R(0, 3 * sn(t, 0.0), 0), 'armR': R(6 * sn(t, 0.0), 0, 5 * sn(t, 0.0)), 'foreR': R(6 * sn(t, 0.0), 0, 0), 'wingL': R(0, -4 * sn(t * 2), 0), 'wingR': R(0, 4 * sn(t * 2), 0), 'tipL': R(0, -5 * sn(t * 2, -0.15), 0), 'tipR': R(0, 5 * sn(t * 2, -0.15), 0),
            'pad': spin(m, 'pad', (0, 0, 1), 240 * t)}, halo(t), smoke(t))
    sway = lambda t, ph=0.0, k=1.0, y=0.0: V((D0.x + 0.13 * k * sn(t, ph) - 0.13 * k * sn(0, ph) * (k == 0), D0.y + y + 0.11 * k * sn(t, ph - 0.1), -1))
    IDLE = lambda t: hang(merge(base(t), skirt(t), veils(t)), sway(t, -0.05), sway(t, -0.12), sway(t, -0.2)); m.clip('idle', 3.4, IDLE)
    REST = lambda: merge(base(0), skirt(0), veils(0)); H0 = (sway(0, -0.05), sway(0, -0.12), sway(0, -0.2))
    m.clip('move', 1.3, lambda t: hang(merge(base(t), {'body': T(0, 0, 0.03 + 0.02 * sn(t * 2), 9, 2 * sn(t), 3 * sn(t)), 'neck': R(-3, 0, 0), 'head': R(-3, 0, 0), 'armR': R(10 * sn(t), 0, 0), 'wingL': R(0, 12, 0), 'wingR': R(0, -12, 0)}, skirt(t, 1.2, back=1.0), veils(t, 1.6, back=1.0)), *(sway(t, q, 1.8, y=0.2 + 0.06 * i) for i, q in enumerate((-0.05, -0.12, -0.2)))))
    # draws the machine back over her shoulder, brings it round in a wide flat arc with the chain run out, holds it there, lets it swing home
    WU = {'base': T(0, 0.1, 0), 'body': T(0, 0, 0.02, -8, 0, -10), 'chest': R(-12, 0, -34), 'neck': R(4, 0, 18), 'head': R(-6, -8, 22), 'armL': R(16, -18, 0), 'wingL': R(0, -14, 0), 'wingR': R(0, 14, 0)}
    ST = {'base': T(0, -0.3, 0), 'body': T(0, -0.04, -0.02, 14, 0, 12), 'chest': R(16, 0, 34), 'neck': R(-6, 0, -14), 'head': R(-14, 6, -18), 'jaw': R(18, 0, 0), 'armL': R(-10, -34, 0), 'wingL': R(0, 14, 0), 'wingR': R(0, -14, 0), 'tipL': R(0, 14, 0), 'tipR': R(0, -14, 0)}
    HP = [(0, HRW), (0.18, (-0.98, 0.0, 2.2)), (0.34, (-0.98, 0.34, 2.36)), (0.44, (-1.1, -0.1, 2.25)), (0.53, (-0.46, -1.18, 1.86)), (0.59, (-0.28, -1.24, 1.8)), (0.8, (-0.6, -0.9, 2.0)), (1, HRW)]
    def path(i): return [(0, H0[i]), (0.14, (-0.2, 0.55, -0.8)), (0.27, (-0.4, 0.95, -0.05)), (0.35, (-0.5, 0.88, 0.14)), (0.42, (-0.92, 0.42, 0.14)), (0.475, (-0.98, -0.3, 0.0)), (0.53, (-0.2, -0.97, -0.24)), (0.59, (0.06, -0.95, -0.34)), (0.68, (0.16, -0.62, -0.8)), (0.79, (0.02, 0.24, -1)), (0.89, (0.02, -0.08, -1)), (1, H0[i])]
    def attack(t):
        p = merge(REST(), seq(t, [(0, {}), (0.32, WU, 'o'), (0.37, WU), (0.53, ST, 'I'), (0.61, {**ST, 'body': T(0, -0.04, -0.03, 17, 0, 15)}, 'o'), (1, {})]), {'halo': P(loc=(0, 0.05 * bump(t, 0.4, 0.54, 1), 0.3 * bump(t, 0.4, 0.54, 1)), rot=(-22 * bump(t, 0.4, 0.54, 1), 0, 0), s=1 + 0.1 * bump(t, 0.2, 0.5, 1))}, {k: v for k, v in skirt(0, 0, flare=0.7 * bump(t, 0.36, 0.55, 0.95), back=-0.7 * bump(t, 0.35, 0.55, 1.0)).items() if k[:2] in ('sk', 'hm', 'po')}, veils(0, 0, back=1.2 * bump(t, 0.35, 0.55, 1.0)))
        arm_to(m, p, 'R', track(t, HP), (50 * bump(t, 0.35, 0.55, 0.9), 0, 20 * bump(t, 0.35, 0.55, 0.9)), seg(t, 0, 0.16) * (1 - seg(t, 0.78, 1)), pole=(-0.7, 0.5, -0.5)); lag = 0.9 * (1 - seg(t, 0.8, 0.98)) * seg(t, 0.02, 0.2)
        dd = [track(max(0, t - lag * q), path(i)) for i, q in enumerate((0, 0.012, 0.026))]; hang(p, *dd, st=0.5 * seg(t, 0.36, 0.5) * (1 - seg(t, 0.64, 0.84)))
        k = seg(t, 0.47, 0.52) * (1 - seg(t, 0.57, 0.66))
        if k > 0: h = _wm(m, p, 'handR').translation; d = dd[2]; put(m, p, 'arc', (h.x, h.y, h.z - 0.12 - 0.4 * seg(t, 0.57, 0.66)), (14, 0, math.degrees(math.atan2(d.x, -d.y)) + 4), 1.0, max(NIL, (0.55 + 0.45 * k) * 1.42 / KA if k > 0.02 else NIL))
        return p
    m.clip('attack', 0.86, attack, False)
    def hit(t):
        q = bump(t, 0, 0.22, 1); f = q * math.cos(t * 7); d = lambda j: V((D0.x - 0.42 * bump(t, 0.02 + 0.05 * j, 0.36 + 0.06 * j, 0.96) , D0.y + 0.06 * q, -1)) + (H0[j] - D0) * (1 - q)
        p = merge(REST(), {'base': T(0, 0.08 * q, 0), 'body': T(0, 0.04 * q, 0, -8 * q, 3 * q, 6 * q), 'chest': R(-12 * q, 0, 10 * q), 'neck': R(-6 * q, 0, 0), 'head': R(-14 * q, 16 * f, 14 * f), 'jaw': R(24 * q, 0, 0), 'armL': R(-12 * q, -22 * q, 0), 'cup': R(-16 * q, 12 * q, 0), 'armR': R(4 * q, 10 * q, 0), 'wingL': R(0, -32 * f, 0), 'wingR': R(0, 32 * f, 0), 'tipL': R(0, -30 * bump(t, 0.06, 0.34, 1), 0), 'tipR': R(0, 30 * bump(t, 0.06, 0.34, 1), 0), 'halo': T(0, 0.08 * q, 0.04 * q, -12 * q, 0, 0)}, veils(0, 0, back=0.5 * q))
        if 0 < t < 1: put(m, p, 'chip', (0, -0.25 - 0.2 * t, 1.75 - 0.5 * t * t), (30 * t, 0, 50 * t), 1.0, (5 + 11 * t ** 0.6) * (1 - seg(t, 0.55, 1)) + NIL)
        return hang(p, d(0), d(1), d(2))
    m.clip('hit', 0.38, hit, False)
    # arms thrown wide above the starch, cup emptied on the floor on one side, the machine smoking on the other, her face down at you
    def pray(t):
        q = sn(t * 7) * 0.7
        p = merge(base(0), {'body': T(0, 0, 0.1 + 0.02 * sn(t * 2), -2, 0, 0), 'chest': R(-10 + q, 0, 0), 'neck': R(8, 0, 0), 'head': R(12 + q, 6 * sn(t), 0), 'jaw': R(24 + 4 * sn(t * 5), 0, 0), 'wingL': R(0, -20 - 7 * sn(t * 4), 0), 'wingR': R(0, 20 + 7 * sn(t * 4), 0), 'tipL': R(0, -16 - 9 * sn(t * 4, -0.15), 0), 'tipR': R(0, 16 + 9 * sn(t * 4, -0.15), 0), 'pad': spin(m, 'pad', (0, 0, 1), 480 * t)}, skirt(t, 1.1, flare=0.55, crest=1.35), veils(t, 1.4, back=0.5))
        p.update(halo(t, 180, 1.12, 1.12)); p.update(smoke(t, k=2.0))
        arm_to(m, p, 'L', (1.16, -0.2, 2.86 + 0.03 * sn(t * 2)), (0, 74 + 5 * sn(t * 2), 0), pole=(0.6, 0.3, -1)); arm_to(m, p, 'R', (-1.16, -0.2, 2.9 + 0.03 * sn(t * 2, 0.2)), (0, 0, 0), pole=(-0.6, 0.3, -1))
        lip = _wm(m, p, 'cup') @ V((0.15, 0, 0.31)); put(m, p, 'pour', tuple(lip), (0, 0, 120 * t * 3), 1.0, (1 / KP * (1 + 0.1 * sn(t * 4)), 1 / KP * (1 + 0.1 * sn(t * 4)), max(0.1, lip.z - 0.06) / KP))
        return hang(p, *(V((-0.05 + 0.07 * sn(t, x), 0.1 * sn(t * 2, x), -1)) for x in (0, -0.06, -0.12)))
    m.clip('cast', 1.6, pray)
    # she stops pretending: bent at you, starch up like horns, shards thrown out and racing, the slush standing in spikes, the machine whirling at her side
    def rage(t):
        q = sn(t * 12); w = lambda x: V((0.62 * math.cos(math.tau * (3 * t - x)), 0.62 * math.sin(math.tau * (3 * t - x)), -0.8))
        p = merge(base(0), {'base': T(0.03 * sn(t * 2), 0, 0), 'body': T(0, -0.06, -0.03, 15, 2 * sn(t * 2), 0), 'chest': R(17 + 2 * sn(t * 2, 0.1), 0, 5 * sn(t)), 'neck': R(4, 0, 0), 'head': R(-32 + 2 * q, 7 * q, 10 * sn(t * 2)), 'jaw': R(30 + 5 * sn(t * 6), 0, 0), 'wingL': R(0, -40 - 3 * q, 0), 'wingR': R(0, 40 + 3 * q, 0), 'tipL': R(0, -36, 0), 'tipR': R(0, 36, 0), 'pad': spin(m, 'pad', (0, 0, 1), 720 * t)}, skirt(t, 1.7, flare=0.6, turns=2, crest=1.65), veils(t, 1.5, back=1.0))
        p.update(halo(t, 360, 1.1, 1.3)); p['halo'][1] = 0.2; p['halo'][2] += 0.46; p['halo'][3] = -36; p.update(smoke(t, k=1.4))
        arm_to(m, p, 'L', (0.98, -0.62, 1.95 + 0.05 * q), (-20, 16, -14), pole=(0.8, 0.4, -0.6)); arm_to(m, p, 'R', (-1.12, -0.5, 2.12 + 0.04 * sn(t * 3)), (0, 0, 0), pole=(-0.6, 0.6, -0.5))
        return hang(p, w(0), w(0.04), w(0.09), st=0.12)
    m.clip('rage', 2.2, rage)
    # she melts: the habit spreads, the bust sinks into it, the halo drops round her like a hoop, the machine hits the floor and rolls
    def death(t):
        k = seg(t, 0.16, 0.72); j = bump(t, 0.0, 0.1, 0.24); z = 1 - 0.62 * k; w = 1 + 0.42 * k
        p = {'base': P(loc=(0, 0.05 * k, 0.03 * j - 1.2 * k), rot=(-5 * j + 4 * k, 6 * k, 0), s=(w, w, z)), 'chest': P(rot=(-10 * j + 5 * k, 8 * k, 6 * sn(t * 3) * k * (1 - k)), s=(1 / w, 1 / w, 1 / z)), 'neck': P(loc=(0, 0, -0.07 * k), rot=(10 * k, 0, 0)), 'head': R(-16 * j - 4 * k, 6 * sn(t * 4) * (1 - k) + 22 * seg(t, 0.62, 0.8), 0), 'jaw': R(26 * j + 12 * k, 0, 0),
             'armL': R(-30 * j - 32 * k, -26 * k, 0), 'foreL': R(20 * k, 0, 0), 'armR': R(-8 * j - 20 * k, 26 * k, 0), 'foreR': R(24 * k, 0, 0), 'wingL': R(0, -24 * j + 34 * k, 0), 'wingR': R(0, 24 * j - 34 * k, 0), 'tipL': R(0, 26 * k, 0), 'tipR': R(0, -26 * k, 0), 'pool': P(rot=(0, 0, -70 * k), s=(1 + 0.4 * k, 1 + 0.4 * k, 1 + 1.2 * bump(t, 0.2, 0.5, 0.95)))}
        for i, a in enumerate(ang):
            c, d = math.cos(a), math.sin(a); p['sk%d' % i] = P(loc=(c * 0.16 * k, d * 0.16 * k, -0.5 * k), rot=(d * 34 * k, -c * 34 * k, 0)); p['hm%d' % i] = P(rot=(d * 20 * k, -c * 20 * k, 0), s=(1, 1, 1 - 0.3 * k))
        for i in range(3): p['veil%d' % i] = R((14, 16, 14)[i] * k, 0, 0); p['br%d' % i] = P(s=NIL); p['cr%d' % i] = P(s=1 - 0.35 * k)
        u = max(0.0, min(1.0, (t - 0.3) / 0.38)); q = 90 - math.degrees(math.asin(0.51)); p['halo'] = P(); p.update({a: list(v) for a, v in small.items()})
        put(m, p, 'halo', (0.05, 0.0, 0.62 - 0.02 * k), (-q + 4, 5, 0), u * u, 1.0); p['ring'] = spin(m, 'ring', HAX, 300 * ease(min(1, t / 0.9)))
        hang(p, V((-0.1 * j, 0, -1))); u = max(0.0, min(1.0, (t - 0.3) / 0.14)); v = seg(t, 0.44, 0.86)                       # let go at 0.3, lands at 0.44, tips over and rolls to rest
        if u > 0:
            h = _wm(m, p, 'ch1').translation; bz = max(0.0, math.sin(min(1.0, max(0.0, (t - 0.44) / 0.12)) * math.pi)) * 0.12; f0 = V((-0.95, -0.72, 1.44)); lie = seg(t, 0.44, 0.58)
            put(m, p, 'ch1', (h.x + (-1.05 - h.x) * u - 0.42 * v, h.y + (-0.72 - h.y) * u - 0.1 * v, (h.z + (1.46 - h.z) * u * u) * (1 - lie) + 0.27 * lie + bz), (0, 86 * lie, 0), 1.0); p['ch2'] = P(); p['cen'] = R(0, 0, -200 * v)
        return p
    m.clip('death', 1.9, death, False)
