"""The two lesser bosses of the Freezer Aisle (js/world.js dun_freezer_aisle): Rimejaw and Sister Slush.

Both are BModels (monlib_b.py). Added here and switched on per model:
  m.seethru   {glass_ice: roughness}: pieces with that mat become a see-through material (nothing in the library is).
              How clear is painted per vertex: clear(m, piece, alpha or fn(point) -> alpha), so a slab of ice can be
              nearly solid at its foot and a breath can fade to nothing. Glass is drawn in the order it was made.
  m.dg        things that hang are simulated with monlib_d.dangle and baked before the build
"""
import json, math, random, struct
from mathutils.kdtree import KDTree
import monlib, monlib_b, monlib_d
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


_before = monlib.build; _floorfix = monlib._ground


def _ground(m, *a, **k):
    """The floor fix, except for bones named in m.sinks: those are meant to go down through the floor."""
    out = _floorfix(m, *a, **k)
    for frames in out.values():
        for fr in frames:
            for b_ in getattr(m, 'sinks', ()): fr.pop(b_, None)
    return out


monlib._ground = monlib_b._ground = _ground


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


def locks(m, group, n, L, r, flow, region, cols, lift=0.34, bend=0.55, seed=1, spacing=0.12, cell=0.34, gather=0.6, bone=None, vary=0.35, twist=0.5, flat=0.55, soft=0.45, mat='srfw_fur'):
    """A mane: strands like scatter's, but every strand leans to the nearest of a few leaders, so they hang together in big
    pointed locks; cols = root, middle, tip, and the pale tip is only the last third."""
    def run(skins):
        sk = skins[group]; rnd = random.Random(seed); order = list(range(len(sk.V))); rnd.shuffle(order); pick = []; lead = []
        for vi in order:
            p = Vector(sk.V[vi]); nn = Vector(sk.N[vi])
            if region(p, nn) <= 0: continue
            if all((q - p).length > cell for q, _ in lead):
                f = V(flow(p, nn)); f = (f - nn * f.dot(nn)).normalized(); lead.append((p, p + (f * (1 - lift) + nn * lift + V((0, 0, -bend)) * 0.6).normalized() * L * rnd.uniform(0.95, 1.35)))
            if len(pick) < n and rnd.random() < region(p, nn) and all((q - p).length > spacing for q, _, _ in pick): pick.append((p, nn, vi))
        v_, f_, w_, vc, nr = [], [], [], [], []
        for p, nn, vi in pick:
            f = V(flow(p, nn)); f = f - nn * f.dot(nn); f = (f.normalized() + Vector([rnd.uniform(-0.25, 0.25) for _ in range(3)])).normalized(); LL = L * (1 + rnd.uniform(-vary, vary)); rr = r * rnd.uniform(0.75, 1.25); tw = rnd.uniform(-twist, twist)
            d0 = (f * (1 - lift) + nn * lift).normalized(); base = p - nn * r * 0.25; d1 = (d0 + V((0, 0, -bend))).normalized(); T_ = min(lead, key=lambda q: (q[0] - p).length)[1]; end = base + (d0 * 0.45 + d1 * 0.55) * LL; end = end.lerp(base + (T_ - base).normalized() * LL, gather)
            if end.z < 0.03: end.z = 0.03
            c1 = base + d0 * LL * 0.36; c2 = c1.lerp(end, 0.52) + nn * 0.03 * LL; o = len(v_); side = d0.cross(nn).normalized(); up = side.cross(d0).normalized(); sh = rnd.uniform(0.86, 1.14)
            for j, (cc, q, col) in enumerate(((base, 1.0, cols[0]), (c1, 0.95, mix(cols[0], cols[1], 0.75)), (c2, 0.58, mix(cols[1], cols[2], 0.35)))):
                s_ = side * math.cos(tw * j) + up * math.sin(tw * j); u_ = up * math.cos(tw * j) - side * math.sin(tw * j)
                for e, k in ((s_, 1.0), (u_, flat), (-s_, 1.0)): v_.append(cc + e * rr * q * k); vc.append(tuple(min(1, x * sh * (1.0 if k == 1.0 else 1.18)) for x in col)); nr.append((nn * soft + (e * 0.7 + u_ * 0.5) * (1 - soft)).normalized())
            v_.append(end); vc.append(cols[2]); nr.append((nn * soft + up * 0.5).normalized()); w_.extend([{bone: 1.0} if bone else sk.wd(sk.W[vi])] * 10)
            for j in (0, 3):
                for a in range(2): f_.append([o + j + a, o + j + a + 1, o + j + a + 4, o + j + a + 3])
            for a in range(2): f_.append([o + 6 + a, o + 7 + a, o + 9])
        for fc in f_:
            a, b_, c_ = v_[fc[0]], v_[fc[1]], v_[fc[2]]
            if (b_ - a).cross(c_ - a).dot(nr[fc[0]] + nr[fc[1]]) < 0: fc.reverse()
        pc = dict(v=v_, f=f_, col=cols[0], bone='root', mat=mat, fuse=None, thr=180, tint=m.tint, aok=m.aok * 0.6, w=w_, vc=vc, vn=nr); m.pieces.append(pc); m.late.append(pc)
    m.later(run)


def panes(m, pc, look, big=0.03, inset=0.6):
    """Clear ice: every large facet gets a window let into its middle, so the edges can be thick and pale and the middle
    nearly empty. look(point, in_window) -> (colour, alpha)."""
    v, f, fk = pc['v'], pc['f'], pc.get('fk') or [1.0] * len(pc['f']); nf, nk = [], []; win = set()
    for fc, k in zip(f, fk):
        P_ = [v[i] for i in fc]; c = sum(P_, Vector()) / len(P_); a = sum(((P_[i] - c).cross(P_[(i + 1) % len(P_)] - c)).length for i in range(len(P_))) * 0.5
        if a < big: nf.append(fc); nk.append(k); continue
        o = len(v); v.extend([c + (q - c) * inset for q in P_]); win.update(range(o, o + len(P_))); n = len(P_); nf.append(list(range(o, o + n))); nk.append(1.0)
        for i in range(n): nf.append([fc[i], fc[(i + 1) % n], o + (i + 1) % n, o + i]); nk.append(1.0)
    pc['f'] = nf; pc['fk'] = nk; L_ = [look(q, i in win) for i, q in enumerate(v)]; pc['vc'] = [c for c, _ in L_]; key = lambda q: (round(q[0], 4), round(q[1], 4), round(q[2], 4)); al = {key(q): a for q, (_, a) in zip(v, L_)}; clear(m, pc, lambda q: al[key(q)]); return pc


@model('boss_rimejaw', tris=28000, size=2.6)
def boss_rimejaw(m):
    """Half bear, half walrus, all glacier. It has been grazing the frozen section so long that the section grew onto its back:
    turkeys, peas, lollies and somebody's whole cart, still in the ice. The jaw is a trap of icicles; it breathes frost."""
    b(m); m.seethru = {GLASS: 0.34}; m.sinks = ('ring',)
    HIDE = C('#39436a'); HIDED = C('#1b2040'); BELLY = C('#77708f'); PAD = C('#a37a90'); PADD = C('#8f6584'); GUM = C('#8e2242'); MOUTH = C('#1a0c22')
    ICE = C('#4fb4ea'); ICED = C('#1c4c92'); ICEL = C('#d8f4ff'); SNOW = C('#f3f8fc'); SNOWD = C('#a9c8de'); FROST = C('#c3d6ea'); GLOW = C('#58dcff')
    m.keep_col(PAD, SNOW, ICE); m.wsmooth = 46; m.cavity = 0.5; m.hue = 0.07; m.noise = 0.12; m.ao = 0.42; m.cool = 0.16
    H_ = 'srfw_fur'; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    # ---- bones
    HD = V((0, -1.42, 1.36))
    m.bone('body', (0, 0.85, 0.92)); m.bone('chest', (0, 0.12, 1.12), 'body'); m.bone('neck', (0, -0.78, 1.36), 'chest'); m.bone('head', (0, -1.12, 1.36), 'neck'); m.bone('jaw', (0, -1.2, 1.14), 'head')
    EY = {sx: HD + V((sx * 0.25, -0.41, 0.2)) for sx in (1, -1)}; m.bone('eyes', HD + V((0, -0.36, 0.2)), 'head'); m.bone('lidL', EY[1], 'head'); m.bone('lidR', EY[-1], 'head'); m.bone('browL', HD + V((0.24, -0.36, 0.33)), 'head'); m.bone('browR', HD + V((-0.24, -0.36, 0.33)), 'head'); m.bone('throat', (0, -1.42, 1.08), 'head')
    m.bone('tail', (0, 1.55, 0.72), 'body'); m.bone('fluke', (0, 1.88, 0.5), 'tail'); m.bone('slB', (0.02, 0.4, 1.8), 'chest'); m.bone('slB2', (0.02, 0.4, 1.8), 'chest'); m.bone('cart', (0.05, 0.02, 2.3), 'slB')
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
    m.ell(HD + V((0, -0.32, -0.02)), (0.24, 0.24, 0.18), HIDE, 'head', fuse=g, mat=H_)
    for sx in (1, -1):
        m.ell(HD + V((sx * 0.21, -0.42, -0.08)), (0.2, 0.18, 0.15), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((sx * 0.36, -0.2, -0.1)), (0.16, 0.24, 0.17), HIDE, 'head', fuse=g, mat=H_)
        m.ell(HD + V((sx * 0.43, 0.1, 0.32)), (0.13, 0.07, 0.15), HIDE, 'head', rot=(0, sx * 28, 0), fuse=g, mat=H_)
    m.sculpt(g, s_wrinkle(HD + V((0, -0.3, 0.36)), (0, 0.4, 1), 0.075, 0.016, 0.3)); m.sculpt(g, s_lumps(6, 0.012, seed=3))
    m.paint(HD + V((0, -0.2, -0.32)), (0.5, 0.5, 0.16), MOUTH, 0.9, group=g); m.paint(HD + V((0, -0.3, 0.3)), (0.2, 0.3, 0.14), HIDED, 0.6, group=g); m.paint(HD + V((0, 0.1, 0.45)), (0.6, 0.5, 0.2), FROST, 0.6, group=g)
    for sx in (1, -1):
        m.paint(HD + V((sx * 0.43, 0.05, 0.36)), (0.08, 0.06, 0.09), PAD, 0.8, group=g); m.paint(HD + V((sx * 0.25, -0.38, 0.19)), (0.17, 0.12, 0.13), C('#12142f'), 0.92, group=g)
    # ---- the muzzle is fur like the rest of him, frosted where he breathes on it; only the nose and the lip under it are bare
    g = m.group('muzzle', voxel=0.02, tris=1000, smooth=5); NOSE = C('#160f26'); PINK = C('#9a6a80')
    for sx in (1, -1): m.ell(HD + V((sx * 0.195, -0.45, -0.1)), (0.205, 0.2, 0.15), HIDE, 'head', fuse=g, mat=H_)
    m.ell(HD + V((0, -0.46, -0.0)), (0.115, 0.15, 0.09), HIDE, 'head', fuse=g, mat=H_); m.sculpt(g, s_groove([HD + V((0, -0.72, -0.02)), HD + V((0, -0.66, -0.26))], 0.036, 0.06))
    for sx in (1, -1): m.sculpt(g, s_groove([HD + V((sx * 0.05, -0.56, 0.05)), HD + V((sx * 0.2, -0.6, 0.02)), HD + V((sx * 0.37, -0.44, 0.0))], 0.03, 0.014))
    def snout(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; Q = P_ - np.array(HD); n = vnoise(P_, 11, 4); ax = np.abs(Q[:, 0])
        C_ = up_(C('#26305a'), np.ones(len(P_))); C_ = up_(C('#8fb0d8'), 0.9 * sstep(Q[:, 2] + 0.03 * n, -0.13, -0.02) * sstep(ax + 0.03 * n, 0.08, 0.2)); C_ = up_(C('#e2effa'), 0.85 * sstep(Q[:, 2] + 0.05 * n, -0.06, 0.02) * sstep(ax + 0.05 * n, 0.14, 0.3))
        C_ = up_(PINK, 0.95 * np.exp(-((ax / 0.12) ** 2 + ((Q[:, 2] + 0.05) / 0.1) ** 2)) * sstep(-Q[:, 1], 0.45, 0.58)); C_ = up_(PINK, 0.7 * np.exp(-((Q[:, 2] + 0.205 - 0.12 * ax) / 0.03) ** 2) * sstep(-Q[:, 1], 0.4, 0.55))
        C_ = up_(C('#151231'), sstep(Q[:, 2], -0.17, -0.24)); return up_(C('#120e26'), 0.9 * np.exp(-(ax / 0.022) ** 2) * sstep(Q[:, 2], 0.0, -0.05))
    m.pattern(g, snout)
    m.ell(HD + V((0, -0.625, 0.005)), (0.092, 0.05, 0.056), NOSE, 'head', fuse=None, mat=W_)
    for sx in (1, -1):
        m.ball(HD + V((sx * 0.042, -0.668, -0.006)), (0.021, 0.01, 0.017), C('#05030a'), 'head', mat=W_, sub=1)
        for i, (x, y, z, a) in enumerate(((0.2, -0.62, 0.0, 0.36), (0.27, -0.6, -0.05, 0.16), (0.22, -0.64, -0.09, 0.0), (0.31, -0.55, -0.11, -0.16))):     # whiskers: long bent needles of ice
            p = HD + V((sx * x, y + 0.03, z)); d = V((sx * 1.0, -0.55 + 0.12 * i, a)).normalized(); L = (0.46, 0.56, 0.4, 0.5)[i]
            pc = m.tube([p + d * L * x + V((0, 0, -0.26 * L * x * x)) for x in (0, 0.28, 0.54, 0.79, 1)], [0.022, 0.019, 0.015, 0.009, 0.001], ICEL, 'head', fuse=None, mat=I_, n=3, sub=1); pc['vc'] = [mix(C('#6db4e6'), C('#ffffff'), min(1, (v - p).length / L * 1.4)) for v in pc['v']]
    # eyes: small, deep, lit from inside, set wide of the snout; the lids are their own bones and shut
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        ec = EY[sx]; ed = V((sx * 0.24, -1, 0.22)).normalized(); up = (V((0, 0, 1)) - ed * ed.z).normalized(); sd = ed.cross(up)
        m.ell(ec - ed * 0.035, (0.125, 0.07, 0.112), C('#12142f'), 'head', fuse=None, mat=H_)
        eyeball(m, ec, 0.088, ed, 'eyes', glow=GLOW); m.torus(ec + ed * 0.052, 0.07, 0.012, C('#0b3a72'), 'eyes', rot=frame_zy(ed, up), mat=W_, n=14, m=4); m.ball(ec + ed * 0.079, (0.03, 0.016, 0.042), C('#04060f'), 'eyes', mat=W_, sub=1); m.ball(ec + ed * 0.093 + up * 0.028 + sd * 0.02, 0.014, (1, 1, 1), 'eyes', mat=S_, sub=1)
        for sgn, dr, bn in ((1, 0.42, 'lid' + s_), (-1, 0.12, 'head')):
            n = Matrix.Rotation(rad(sx * 20), 3, ed) @ (up * sgn); e_ = math.degrees(math.acos(1 - 2 * dr)); R2 = 0.105
            m.lathe([(0.0, R2 * math.cos(rad(e_)) + 0.005)] + [(R2 * math.sin(rad(e_ * (1 - i / 3))), R2 * math.cos(rad(e_ * (1 - i / 3)))) for i in range(4)], C('#27305c') if sgn > 0 else HIDED, bn, base=ec - ed * 0.003, axis=n, n=12, mat=H_, thr=50)
        # the scowl: a ridge of rime, low by the nose, with short fat tufts of ice frozen into it
        q0, q1, q2 = (HD + V((sx * a, b__, c)) for a, b__, c in ((0.1, -0.47, 0.24), (0.27, -0.42, 0.33), (0.43, -0.25, 0.37)))
        with m.paintfn(lambda v, c: mix(C('#6f93c4'), SNOW, min(1, max(0, (v.z - HD.z - 0.22) * 8)))): m.tube([q0, q1, q2], [0.035, 0.062, 0.045], SNOW, 'brow' + s_, fuse=None, mat=S_, n=7, sub=2)
        for i in range(5):
            u = i / 4; p = q0.lerp(q1, u * 2) if u < 0.5 else q1.lerp(q2, u * 2 - 1); w = (0.036, 0.05, 0.056, 0.05, 0.04)[i]; L = (0.1, 0.15, 0.18, 0.16, 0.12)[i]; icicle(m, p + V((0, 0, 0.02)), (sx * (0.35 + 0.75 * u), -0.75 + 0.35 * u, 0.55), L, w, 'brow' + s_, SNOW, C('#a5dcf8'), n=6, mat=I_, sink=0.3, bend=(sx * 0.12, 0, 0.12))
    rnd = random.Random(11)                                                    # icicles off the lip: a frozen walrus moustache
    for sx in (1, -1):
        for i in range(8):
            u = i / 7; a = rad(-72 + 144 * u); p = HD + V((sx * (0.21 + 0.2 * math.sin(a)), -0.47 - 0.15 * math.cos(a), -0.2 + 0.05 * abs(u - 0.4)))
            icicle(m, p, (sx * math.sin(a) * 0.32, -0.2 * math.cos(a) - 0.05, -1), 0.12 + 0.12 * (i % 2) + rnd.uniform(0, 0.05) + 0.12 * (u > 0.75), 0.042, 'head', SNOW, ICE)
    for sx in (1, -1):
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
    # ---- the coat: a mane in big frozen locks, three sizes of strand, near black at the root and white only at the ends
    FURC = C('#242c50'); ROOT_ = C('#0f1430'); MID_ = C('#3c4c7c'); TIP_ = C('#dfeefb'); YN = -0.76
    def flow(p, n): return V((p.x * 0.75, 0.6 if p.y > -0.6 else 0.28, -0.8))
    def region(p, n):
        if n.z < -0.35 or p.z < 0.7: return 0
        return 1.0 if -1.1 < p.y < -0.42 else 0.6 if -0.42 <= p.y < 0.16 and p.z > 0.86 else 0.0
    nk = lambda p, n: region(p, n) if p.y <= YN else 0; sh_ = lambda p, n: region(p, n) if p.y > YN else 0; low_ = lambda p, n: region(p, n) if p.y > YN and p.z < 1.12 else 0
    locks(m, 'hide', 34, 0.6, 0.12, flow, sh_, (ROOT_, MID_, TIP_), seed=5, spacing=0.2, cell=0.46, gather=0.62, bone='ruff', lift=0.38, twist=0.7)
    locks(m, 'hide', 70, 0.42, 0.085, flow, sh_, (ROOT_, MID_, C('#c3d9f0')), seed=6, spacing=0.13, cell=0.4, gather=0.66, bone='ruff', lift=0.3, twist=0.6)
    locks(m, 'hide', 40, 0.24, 0.06, flow, sh_, (ROOT_, C('#5870a4'), TIP_), seed=7, spacing=0.12, cell=0.3, gather=0.45, bone='ruff', lift=0.55, bend=0.3, twist=0.9)
    locks(m, 'hide', 13, 0.72, 0.075, flow, low_, (ROOT_, MID_, C('#7fd4ff')), seed=12, spacing=0.24, cell=0.3, gather=0.3, bone='ruff', lift=0.26, bend=0.9, vary=0.2, twist=0.4)      # the long ones, dipped in ice
    locks(m, 'hide', 24, 0.5, 0.1, flow, nk, (ROOT_, MID_, TIP_), seed=8, spacing=0.17, cell=0.4, gather=0.6, bone='ruffn', twist=0.7)
    locks(m, 'hide', 34, 0.32, 0.07, flow, nk, (ROOT_, MID_, C('#c3d9f0')), seed=9, spacing=0.12, cell=0.34, gather=0.55, bone='ruffn', lift=0.42, twist=0.6)
    m.scatter('hide', 90, 0.24, 0.06, lambda p, n: V((p.x * 0.3, 0.2, -1)), region=lambda p, n: 1.0 if 0.3 < p.z < 0.62 and p.y < 1.3 else 0, lift=0.25, bend=0.4, seed=8, spacing=0.12, col=FURC, tip=C('#9fb8dc'), mat=H_)
    m.scatter('head', 50, 0.2, 0.05, lambda p, n: V((p.x, 0.9, -0.2)), region=lambda p, n: 1.0 if p.y > HD.y + 0.02 and p.z > HD.z else 0, lift=0.4, bend=0.4, seed=9, spacing=0.1, col=FURC, tip=C('#dcebf8'), mat=H_)
    m.scatter('head', 40, 0.15, 0.036, lambda p, n: V((p.x, 0.5, -0.5)), region=lambda p, n: 1.0 if abs(p.x) > 0.24 and p.y < HD.y + 0.02 and p.z < HD.z + 0.08 else 0, lift=0.12, bend=0.3, seed=10, spacing=0.07, col=C('#33447a'), tip=C('#a9c4e4'), mat=H_)      # frost creeping in from the cheeks
    # ---- the glacier on its back: four slabs down the spine, big, bigger, middling, small, and one off each shoulder. Each is
    # ---- its own bone, so he can bristle with them. Near black at the root, thick and pale along the edges, a window in every face.
    # ---- Drawn tail first: glass has no depth of its own, and he is mostly seen from the front
    TOPS = []; NAVY_ = C('#0b1a44'); DEEP = C('#0a1c4c'); BODY = C('#1a5fc8'); EDGE = C('#b4ecff')
    def slab(name, c, s, rot, par, seed, L=1, gl=None, win=0.3, half=0, core=0):
        F = Fr(c, rot); w, d, h = s; up = F.d(0, 0, 1); q_ = lambda v: (v - F.o).dot(up) / h + 0.5
        if name not in m.bones: m.bone(name, F.p(0, 0, -h * 0.42), par)
        cuts = [((-w * 0.06 * L, 0, h * 0.5), (0.8 * L, 0, 0.6)), ((-w * 0.2 * L, 0, h * 0.5), (-0.7 * L, 0, 0.71)), ((0, -d * 0.1, h * 0.5), (0, -0.92, 0.4)), ((w * 0.33, -d * 0.5, 0), (0.75, -0.66, 0)), ((-w * 0.36, -d * 0.5, 0), (-0.6, -0.8, 0)),
                ((w * 0.36, d * 0.5, 0), (0.6, 0.8, 0)), ((-w * 0.32, d * 0.5, 0), (-0.76, 0.65, 0)), ((w * 0.5, 0, -h * 0.1), (1, 0, 0.3)), ((-w * 0.5, 0, -h * 0.1), (-1, 0, 0.22))]
        if half: cuts.append(((0.06 * w, 0, 0.1 * h), (half, 0.12 * half, 0.24 * half)))
        if core: clear(m, m.ball(F.p(0.05 * w, 0.2 * d, -0.04 * h), (w * 0.3, d * 0.16, h * 0.3), C('#dff4ff'), name, mat=GLASS, rot=F.R.to_4x4(), sub=1), lambda v: 0.42 * seg(q_(v), 0.86, 0.4), 1.2)      # milk in the middle, where the air froze in
        pc = m.chunk(c, s, BODY, name, rot=F.R.to_4x4(), cuts=cuts, n=0 if half else 1, seed=seed, mat=GLASS, bevel=0.034, low=DEEP, edge=1.0, depth=(0.04, 0.08))
        def look(v, in_):
            k = q_(v); c_ = mix(DEEP, BODY, seg(k, 0.08, 0.42)); solid = 1 - seg(k, 0.2, 0.46)
            return (mix(c_, C('#3f9ae8'), 0.6 * seg(k, 0.4, 0.9)), 0.98 * solid + win * (1 - solid)) if in_ else (mix(c_, EDGE, 0.95 * seg(k, 0.34, 0.8)), 0.98 - 0.16 * seg(k, 0.4, 0.9))
        panes(m, pc, look, 0.05 * w)
        for x0, x1, z0, z1, y in (((-0.4, -0.12, 0.02, 0.34, 0.3), (0.42, 0.24, -0.22, 0.14, -0.28)) if half != 1 else ((0.4, 0.16, 0.0, 0.3, 0.2),)):      # white planes where it cracked and held: thin, forked
            for j in range(2):
                e = 0.05 * j; clear(m, m.fin([F.p(x0 * w, y * d * 0.8, (z0 + e) * h), F.p((x0 * 0.4 + x1 * 0.6 + e) * w, y * d * 0.1, (z0 + 0.12 - e) * h), F.p((x1 + e) * w, -y * d * 0.5, (z1 - 2 * e) * h), F.p((x0 * 0.55 + x1 * 0.45) * w, y * d * 0.3, (z0 * 0.4 + z1 * 0.6) * h)], 0.004, C('#f4fcff'), name, mat=GLASS), 0.75, 1.3)
        if gl:                                                                  # the light that comes up in it when he is angry
            m.bone(gl, F.p(0, 0, -h * 0.2), name); rnd = random.Random(seed)
            for j in range(4):
                x = (j - 1.5) * 0.2 * w; q = [F.p(x * (1 + (0.3, 0.12, -0.1, -0.35)[i]) + rnd.uniform(-0.07, 0.07) * w, rnd.uniform(-0.4, -0.1) * d, (-0.3 + (0.2 if j in (1, 2) else 0.17) * i) * h) for i in range(4 if j in (1, 2) else 3)]; m.tube(q, [0.06 * h ** 0.5, 0.048 * h ** 0.5, 0.034 * h ** 0.5, 0.005][-len(q):], GLOW, gl, fuse=None, mat='glow', n=4, sub=1)
        if half != 1: TOPS.append((F, w, d, h, L, name, par))
        return F
    def muted(fn):                                                              # what is too deep in to make out: a dark shape
        n0 = len(m.pieces)
        with m.st(aok=0.0): fn()
        for pc in m.pieces[n0:]: pc['vc'] = [NAVY_] * len(pc['v'])
    SH = dict(E=((0.0, 1.4, 1.42), (0.52, 0.34, 0.68), (-44, -4, 0)), D=((-0.06, 0.96, 1.92), (0.86, 0.48, 1.04), (-28, 5, 8)), B=((0.02, 0.26, 2.42), (1.2, 0.62, 1.5), (-13, 3, 6)), A=((0.08, -0.42, 2.2), (0.92, 0.5, 1.06), (-17, 4, -6)))
    e_ = Fr(SH['E'][0], SH['E'][2]); d_ = Fr(SH['D'][0], SH['D'][2]); m.bone('slE', e_.p(0, 0, -0.28), 'body'); m.bone('slD', d_.p(0, 0, -0.44), 'body')
    muted(lambda: lolly(m, Fr(e_.p(0, 0, 0.06), e_.R @ Euler((0, -0.2, 0)).to_matrix()), 1.15, ICE, ICE, 'slE')); slab('slE', *SH['E'], 'body', 31, -1, 'gl3', 0.5)
    muted(lambda: carton(m, Fr(d_.p(-0.02, 0.0, 0.08), d_.R @ Euler((0, 0.3, 0)).to_matrix()), (0.44, 0.22, 0.54), ICE, ICE, 'slD')); slab('slD', *SH['D'], 'body', 25, -1, 'gl2', 0.42)
    B = slab('slB2', *SH['B'], 'chest', 14, 1, None, 0.34, half=1); slab('slB', *SH['B'], 'chest', 14, 1, 'gl1', 0.34, half=-1, core=1)
    for sx in (1, -1):
        nm = 'slL' if sx > 0 else 'slR'; q_ = ((sx * 0.72, -0.12, 1.94), (0.6, 0.42, 0.9), (-10, sx * 34, sx * 10)); a = Fr(q_[0], q_[2]); m.bone(nm, a.p(0, 0, -0.38), 'chest')
        muted(lambda: lolly(m, Fr(a.p(0, -0.04, 0.1), a.R), 1.5, ICE, ICE, nm) if sx > 0 else peas(m, Fr(a.p(0, -0.04, 0.06), a.R), 1.1, nm)); slab(nm, *q_, 'chest', 40 + sx, -sx, 'gl%d' % (4 + (sx < 0)), 0.45)
        for i, (x, y, z, L, t) in enumerate(((0.84, -0.42, 1.62, 0.42, 60), (0.84, 0.3, 1.5, 0.4, 62), (0.72, 0.8, 1.3, 0.34, 58), (0.46, 1.22, 1.22, 0.26, 40))):
            d = V((sx * math.sin(rad(t)), 0.35, math.cos(rad(t)))); crystalish(m, (sx * x, y, z), d, L, 0.12, 'chest' if y < 0.7 else 'body', DEEP, ICE, ICEL, I_, 5)
    A = slab('slA', *SH['A'], 'chest', 3, -1, 'gl0', 0.16, core=1)
    with m.st(aok=0.0): turkey(m, Fr(A.p(-0.04, -0.03, 0.04), A.R @ Euler((0.4, 0.3, 0.5)).to_matrix()), 1.5, 'slA', C('#ffa050'))
    # somebody's whole trolley, nose down in the biggest one: the handle and a wheel still stick out
    m.bones['cart'] = (B.p(0.05, 0, 0.45), 'slB'); cy = V((0.5, 0, 0.87)); cz = V((-0.87, 0, 0.5))
    with m.st(aok=0.0): cart(m, Fr(B.p(0.02, 0, 0.4), B.R @ Matrix((cy.cross(cz), cy, cz)).transposed()), 1.0, 'cart', wire=C('#f4f9fd'))
    # ---- snow: a rime skirt where each slab comes up through the hide, and drifts on just three of them
    g = m.group('snow', voxel=0.032, tris=2500, smooth=4)
    for F, w, d, h, L, bn, par in TOPS:
        k = 8 if h > 0.8 else 6
        for i in range(k): a = math.tau * (i + 0.5 * (h > 1.2)) / k; q = 1 + 0.12 * math.sin(i * 2.3 + h * 7); m.ell(F.p(0.5 * w * q * math.cos(a), 0.62 * d * q * math.sin(a), -h * (0.36 + 0.03 * math.sin(i * 1.7))), (0.16 * w ** 0.5 * q, 0.13, 0.085 + 0.03 * (i % 2)), SNOW, par, rot=F.R.to_4x4(), fuse=g, mat=S_, sub=1)
        if bn in ('slB', 'slA', 'slR'):
            if bn == 'slB': bn = 'capB'; m.bone(bn, F.p(-0.2 * w * L, 0.05 * d, 0.36 * h), 'slB')      # its own bone: the snow is shaken off when the slab splits
            m.ell(F.p(-0.14 * w * L, 0.08 * d, 0.47 * h), (w * 0.16, d * 0.32, 0.075), SNOW, bn, rot=F.R.to_4x4(), fuse=g, mat=S_); m.ell(F.p(-0.31 * w * L, 0.02 * d, 0.38 * h), (w * 0.18, d * 0.32, 0.055), SNOW, bn, rot=(F.R @ Euler((0, -0.78 * L, 0)).to_matrix()).to_4x4(), fuse=g, mat=S_)
    m.ell(HD + V((0.0, 0.04, 0.42)), (0.28, 0.22, 0.08), SNOW, 'head', fuse=g, mat=S_)
    m.sculpt(g, s_lumps(5, 0.03, seed=6)); m.paint((0, 0.2, 1.2), (1.5, 2.5, 0.62), C('#7fa6cf'), 0.85, group=g)
    BS = [(F.p(0, 0, -h * 0.36), w * 0.5 + 0.12, d * 0.6 + 0.14) for F, w, d, h, *_ in TOPS]
    def near(p, n):
        for c, a, b__ in BS:
            q = ((p.x - c.x) / a) ** 2 + ((p.y - c.y) / b__) ** 2
            if 0.5 < q < 2.0 and n.z > 0.1 and abs(p.z - c.z) < 0.3: return 1.0
        return 0.0
    m.scatter('hide', 90, 0.26, 0.07, lambda p, n: (p - min(BS, key=lambda q: (q[0] - p).length)[0]) * -0.4 + V((0, 0.2, 0.3)), region=near, lift=0.75, bend=0.1, seed=21, spacing=0.12, col=C('#40558a'), tip=C('#eaf5fd'), mat=H_, vary=0.4)      # fur frozen up against the ice
    # a yellow markdown sticker nobody dared to peel off
    m.stud('hide', (0.7, 0.75, 1.1), (1, 0.15, 0.35), lambda p, n: burst(m, p + n * 0.02, n, 0.2, C('#ffd42a'), C('#d3202c'), 'body', k=10, th=0.02, mat=W_))
    # the breath: two ragged cones of cold that thin away to nothing, and puffs with splinters in them, all kept pea-sized in the mouth
    KB = 0.03; bx_ = V((1, 0, 0)); bz_ = bx_.cross(BD)
    for k, (r1, L, a0) in enumerate(((0.95, 3.1, 0.5), (0.5, 2.7, 0.7))):
        def cone(u, v, k=k, r1=r1, L=L): a = math.tau * u; r_ = (0.07 + r1 * v ** 0.9) * (1 + (0.05 + 0.17 * v) * math.sin(5 * a + 5 * v + k * 2)); return MT + (BD * L * v + bx_ * r_ * math.cos(a) + bz_ * r_ * math.sin(a)) * KB
        pc = m.sheet(cone, 15, 6, 0.004 * KB, C('#dff5ff'), 'cn%d' % k, mat=GLASS, closed=True, vc=lambda u, v, k=k: mix(C('#a5e6ff'), C('#ffffff'), 0.5 + 0.5 * math.sin(math.tau * u * 5 + k)), thr=180); clear(m, pc, lambda p, L=L, a0=a0: a0 * max(0.0, 1 - (p - MT).dot(BD) / KB / L * 1.02) ** 1.1, 2.2)
    for k in range(6): puff(m, 'br%d' % k, MT, 0.03, 70 + k, C('#f4fbff'), 0.36, GLOW, 5, n=3)

    # frost that leaps out of the floor under two paws: a ring of spikes and a skin of rime, pea-sized in his chest until then
    KR = 0.05; RP = V((0, -0.2, 1.3)); m.bone('ring', RP); rnd = random.Random(3)
    for i in range(22):
        a = math.tau * (i + rnd.uniform(-0.25, 0.25)) / 22; o = V((math.cos(a), math.sin(a), 0)); h = rnd.uniform(0.5, 1.0) * (1.0 if i % 2 else 0.65); crystalish(m, RP + o * 0.88 * KR, o * 0.28 + V((0, 0, 1)), h * KR, 0.075 * KR, 'ring', C('#7cc6f2'), C('#d4f1ff'), C('#ffffff'), I_, 4)
    clear(m, m.lathe([(0.35 * KR, 0.0), (0.72 * KR, 0.03 * KR), (0.95 * KR, 0.05 * KR), (1.12 * KR, 0.0)], C('#eaf8ff'), 'ring', base=RP, n=20, mat=GLASS, thr=180), lambda p: 0.8 * bump((p - RP).length / KR, 0.35, 0.95, 1.13), 1.6)
    # ---- motion
    small = {'ring': P(s=0.4), **{'br%d' % k: P(s=0.02) for k in range(6)}, 'cn0': P(s=0.02), 'cn1': P(s=0.02), **{'gl%d' % k: P(s=0.01) for k in range(6)}}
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
            'browL': R(-7 * sn(t, 0.4), 0, 0), 'browR': R(9 * sn(t, 0.1), 0, 0), 'lidL': R(60 * bump(t, 0.55, 0.585, 0.63), 0, 0), 'lidR': R(60 * bump(t, 0.55, 0.585, 0.63), 0, 0), 'belly': P(s=(1, 1, 1 + 0.03 * sn(t * 2, -0.1))), 'ruff': P(rot=(1.5 * sn(t * 2, -0.1), 0, 1.5 * sn(t)), s=1 + 0.012 * sn(t * 2)), 'tail': R(5 * sn(t * 2, 0.3), 0, 14 * sn(t * 2)), 'fluke': R(8 * sn(t * 2, 0.1), 0, 12 * sn(t * 2, -0.2)), })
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
    def fan(k, wob=0.0): return {'slA': P(loc=(0, 0.02 * k, 0.16 * k), rot=(4 * k + wob, 0, 0), s=1 + 0.22 * k), 'slB': P(loc=(0, 0, 0.26 * k), rot=(10 * k, 0, 0), s=1 + 0.2 * k), 'slB2': P(loc=(0, 0, 0.26 * k), rot=(10 * k, 0, 0), s=1 + 0.2 * k),
        'slL': P(loc=(0.18 * k, -0.02 * k, 0.24 * k), rot=(6 * k + wob, 16 * k, 0), s=1 + 0.45 * k), 'slR': P(loc=(-0.18 * k, -0.02 * k, 0.24 * k), rot=(6 * k - wob, -16 * k, 0), s=1 + 0.45 * k), 'slD': P(loc=(0, 0, 0.36 * k), rot=(24 * k, 0, 0), s=1 + 0.3 * k), 'slE': P(rot=(16 * k, 0, 0), s=1 + 0.15 * k)}
    def frost(p, t, at, r1, y):
        """The ring of frost two paws knock out of the floor: jumps up, runs outward, sinks back."""
        u = max(0.0, min(1.0, t / at))
        if 0 < u < 1: h_ = 0.25 + 0.75 * bump(u, 0, 0.3, 1.0); r_ = (0.5 + (r1 - 0.5) * (1 - (1 - u) ** 2.2)) / KR; put(m, p, 'ring', (0, y, 0.012 - 1.1 * h_ * seg(u, 0.5, 1)), (0, 0, 14), 1.0, (r_, r_, h_ / KR))
        return p
    # rears up on its behind, then the whole freezer section comes down tusks first
    UP_ = {'body': T(0, 0.2, 0.08, -20, 0, 0), 'chest': R(-22, 0, 0), 'neck': R(2, 0, 0), 'head': R(17, 0, 0), 'jaw': R(24, 0, 0), '@FL': T(0.12, -0.35, 0.95, 40, 0, 0), '@FR': T(-0.12, -0.35, 0.85, 40, 0, 0), 'tail': R(20, 0, 0), 'browL': R(-14, 0, 0), 'browR': R(-14, 0, 0)}
    DN_ = {'body': T(0, -0.2, -0.1, 10, 0, 0), 'chest': R(13, 0, 0), 'neck': R(12, 0, 0), 'head': R(-4, 0, 0), 'jaw': R(20, 0, 0), '@FL': T(0.08, -0.32, 0, 0, 0, 0), '@FR': T(-0.08, -0.32, 0, 0, 0, 0), 'tail': R(-16, 0, 0), 'fluke': R(-14, 0, 0), 'browL': R(10, 0, 0), 'browR': R(10, 0, 0)}
    def attack(t):
        p = seq(t, [(0, {}), (0.34, UP_, 'o'), (0.5, DN_, 'I'), (0.58, {**DN_, 'chest': R(9, 0, 0), 'jaw': R(4, 0, 0)}, 'o'), (0.68, DN_, 's'), (1, {})])
        u = seg(t, 0.44, 0.78)
        if 0 < u < 1: p = merge(p, {'br%d' % k: P(loc=((k - 2.5) * 0.45 * u, -0.5 - 0.5 * u, -0.72 + 0.2 * u), s=(4 + 15 * u) * (1 - u) + 0.03) for k in range(6)})
        p = merge(p, {'ruff': P(rot=(10 * bump(t, 0.4, 0.56, 0.9), 0, 0), s=1 + 0.12 * bump(t, 0.1, 0.34, 0.6) + 0.08 * bump(t, 0.5, 0.6, 0.9)), 'belly': T(0, 0, -0.07 * bump(t, 0.46, 0.58, 0.8)), **fan(0.7 * bump(t, 0.1, 0.5, 0.95))})
        return frost(L4(p), t - 0.49, 0.36, 1.9, -1.0)
    m.clip('attack', 0.86, attack, False)
    m.clip('hit', 0.38, lambda t: L4(seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.03, -4, -3, 5), 'chest': R(-6, 0, 6), 'neck': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(26, 0, 0), 'lidL': R(44, 0, 0), 'lidR': R(44, 0, 0), 'ruff': P(s=1.1), 'tail': R(18, 0, 0), 'browL': R(-16, 0, 0), 'browR': R(-16, 0, 0)}, 'o'), (1, {})])), False)
    def roar(t, wild=1.0):                                                      # braced low behind an open mouth, the cold coming out of it in one long cone
        q = sn(t * 6) * 1.4 * wild
        return L4(merge({'body': T(0, 0.16, -0.06, -3, q * 0.4, 0), 'chest': R(-5 + q * 0.5, 0, 6 * sn(t) * wild), 'neck': R(-2, 0, 8 * sn(t)), 'head': R(-12 + q, 4 * sn(t, 0.2), 6 * sn(t, 0.05)), 'jaw': R(36 + 2 * q, 0, 0), 'throat': P(loc=(0, -0.08, 0.02), s=1.9 + 0.2 * sn(t * 6)), 'browL': R(12, 0, 0), 'browR': R(12, 0, 0),
            'ruff': P(rot=(5 + q, 0, 0), s=1.1 + 0.015 * q), 'ruffn': P(rot=(4 + q, 0, 0), s=1.08), 'tail': R(22 + 3 * q, 0, 8 * sn(t * 2)), '@FL': T(0.16, -0.16, 0), '@FR': T(-0.16, -0.16, 0)}, breath(t), lit(t, 0.8)))
    m.clip('cast', 1.5, roar)
    # down on his elbows with his back up, so everything he carries fans out behind his head; the light climbs it one slab at a
    # time, tail to shoulders; then up, and both paws into the floor
    LOW = {'body': T(0, 0.12, -0.08, 9, 0, 0), 'chest': R(7, 0, 0), 'neck': R(-10, 0, 0), 'head': R(-20, 0, 0), 'jaw': R(42, 0, 0), 'browL': R(14, 0, 0), 'browR': R(14, 0, 0), 'ruff': P(rot=(4, 0, 0), s=1.05), 'ruffn': P(rot=(6, 0, 0), s=1.1), 'tail': R(26, 0, 0), 'fluke': R(12, 0, 0), '@FL': T(0.24, -0.3, 0, 0, 0, 10), '@FR': T(-0.24, -0.3, 0, 0, 0, -10), '@HL': T(0.06, 0.04, 0), '@HR': T(-0.06, 0.04, 0)}
    HI = {**LOW, 'body': T(0, 0.24, 0.06, -17, 0, 0), 'chest': R(-17, 0, 0), 'neck': R(-2, 0, 0), 'head': R(4, 0, 0), 'jaw': R(48, 0, 0), '@FL': T(0.2, -0.42, 0.95, 34, 0, 0), '@FR': T(-0.2, -0.42, 0.9, 34, 0, 0), 'ruff': P(rot=(4, 0, 0), s=1.26), 'ruffn': P(s=1.2)}
    SL = {**LOW, 'body': T(0, -0.02, -0.2, 14, 0, 0), 'chest': R(12, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-22, 0, 0), 'jaw': R(30, 0, 0), 'ruff': P(rot=(14, 0, 0), s=1.1), 'tail': R(-8, 0, 0)}
    CLIMB = {3: 0.06, 2: 0.14, 1: 0.22, 0: 0.3, 4: 0.36, 5: 0.36}
    def rage(t):
        q = sn(t * 16) * (1 - seg(t, 0.44, 0.52)) * seg(t, 0, 0.06); hi = seg(t, 0.46, 0.6) * (1 - seg(t, 0.66, 0.74)); sl = bump(t, 0.7, 0.76, 0.98)
        p = merge(seq(t, [(0, LOW), (0.48, LOW), (0.62, HI, 'o'), (0.66, HI), (0.75, SL, 'I'), (0.82, {**SL, 'body': T(0, 0, -0.17, 13, 0, 0)}, 'o'), (1, LOW)]), {'body': T(0, 0, 0.01 * q, 0.5 * q, 0, 0), 'neck': R(0, 0, 7 * sn(t * 2) * (1 - hi) * (1 - sl)), 'head': R(1.6 * q, 5 * sn(t * 2) * (1 - hi), 0), 'jaw': R(3 * q, 0, 0), 'throat': P(loc=(0, -0.08, 0.02), s=1.8 + 0.15 * q)}, fan(0.85 + 0.1 * sn(t * 2) + 0.25 * sl - 0.2 * hi, 1.5 * q))
        for i, a in CLIMB.items(): p['gl%d' % i] = P(s=max(0.01, seg(t, a, a + 0.07) * (1 - seg(t, 0.8, 0.96)) * (0.9 + 0.14 * bump(t, a + 0.02, a + 0.08, a + 0.2) + 0.14 * bump(t, 0.7, 0.76, 0.9) + 0.04 * q)))
        for i in range(6):
            u = seg(t, 0.75, 0.97)
            if 0 < u < 1: a = math.tau * (i + 0.5) / 6; tgt = V((1.7 * math.cos(a) * (0.4 + 0.6 * u), -0.9 + 1.5 * math.sin(a) * (0.4 + 0.6 * u), 0.3 + 0.3 * u)); p['br%d' % i] = P(s=0.02); p['_f%d' % i] = (tgt, (5 + 15 * u) * (1 - u) + 0.03)
        fx = {k: p.pop(k) for k in [k for k in p if k[0] == '_']}; p = L4(p)
        for k, (tgt, s) in fx.items(): put(m, p, 'br' + k[2:], tuple(tgt), (90 * t, 40, 0), 1.0, s)
        return frost(p, t - 0.745, 0.22, 2.7, -0.95)
    m.clip('rage', 2.2, rage)
    # the front goes first, the behind stays up a moment out of habit; he comes down with one paw thrown out, the big slab
    # splits, and the trolley gets out of the ice at last
    KN = {'body': T(0, -0.06, -0.06, 15, 0, 0), 'chest': R(12, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-18, 10, 8), 'jaw': R(22, 0, 0), '@FL': T(0.16, 0.0, 0, 0, 0, 14), '@FR': T(-0.3, -0.1, 0, 0, 0, -22), 'tail': R(30, 0, 0)}
    FL_ = {'body': T(0.1, 0.0, -0.5, 1, 7, 3), 'chest': R(3, 5, -3), 'neck': R(14, 0, 8), 'head': R(-8, 24, 12), 'jaw': R(20, 0, 8), '@FL': T(0.5, -0.12, 0, 0, 0, 34), '@FR': T(-0.72, -0.34, 0, 0, 0, -44), 'legHL': R(-40, -30, 0), 'shinHL': R(70, 0, 0), 'legHR': R(-38, 30, 0), 'shinHR': R(70, 0, 0), 'footHL': R(-30, 0, 0), 'footHR': R(-30, 0, 0), 'tail': R(-14, 0, 14), 'fluke': R(6, 0, 14), 'browL': R(-20, 0, 0), 'browR': R(-20, 0, 0)}
    def death(t):
        p = seq(t, [(0, {}), (0.1, {'body': T(0, 0.08, 0.02, -5, 0, 0), 'neck': R(-16, 0, 0), 'head': R(-16, 0, 0), 'jaw': R(38, 0, 0)}, 'o'), (0.34, KN, 'I'), (0.42, {**KN, 'body': T(0, -0.06, -0.02, 13, 0, 0)}, 'o'), (0.62, FL_, 'I'), (0.68, {**FL_, 'head': R(-14, 20, 12), 'body': T(0.1, 0, -0.46, 0, 6, 3)}, 'o'), (0.76, FL_, 'I'), (1, FL_)])
        d = seg(t, 0.6, 0.86); e = seg(t, 0.45, 0.69); p = legs(m, p, sides=('FL', 'FR')); p['throat'] = P(s=max(0.03, 1 - e)); p = {**{k: list(v) for k, v in small.items()}, **p}
        p['eyes'] = P(loc=(0, 0.06 * e, 0), s=max(0.03, 1 - 0.97 * seg(e, 0.6, 1))); p['lidL'] = R(66 * seg(e, 0, 0.75), 0, 0); p['lidR'] = R(66 * seg(e, 0.1, 0.85), 0, 0)
        for i in range(6): p['gl%d' % i] = P(s=max(0.01, 0.9 * bump(t, 0.02, 0.1, 0.5) * abs(math.cos(t * 40 + i))))                                             # it gutters, and goes
        cr = seg(t, 0.6, 0.72); st = 0.12 * bump(t, 0.72, 0.76, 0.84); p['slB'] = P(loc=(-0.1 * cr, 0, -0.04 * cr), rot=(-4 * cr, -13 * cr * (1 - st), 0)); p['capB'] = P(loc=(0, 0, -0.1 * cr), s=max(0.04, 1 - seg(t, 0.58, 0.68))); p['slB2'] = P(loc=(0.14 * cr, 0, -0.1 * cr), rot=(6 * cr, 42 * cr * (1 - st), 12 * cr)); p['slD'] = R(-7 * cr, 0, 0)
        p['ruff'] = P(rot=(6 * d, 0, 0), s=1 + 0.1 * bump(t, 0.3, 0.38, 0.5) + 0.1 * bump(t, 0.6, 0.66, 0.8)); u = max(0.0, min(1.0, (t - 0.64) / 0.2)); v = seg(t, 0.84, 0.95)
        if u > 0:
            p['cart'] = P(); a = _wm(m, p, 'cart').translation; w = V((1.15, -3.0, 0.31)); q = a.lerp(w, u); put(m, p, 'cart', (q.x + 0.12 * v, q.y - 0.06 * v, a.z + (w.z - a.z) * u * u + 3.0 * u * (1 - u) + 0.1 * math.sin(math.pi * min(1, v * 1.4)) * (v < 0.72)), (-90 * u, -360 * u * u, 34 * u + 14 * v), 1.0)
        return p
    m.clip('death', 1.9, death, False)
    m.planted = {'idle', 'hit', 'cast'}


def crystalish(m, p, d, L, r, bone, low, col, tip, mat, n=5):
    p, d = V(p), V(d).normalized(); pc = m.lathe([(r * 0.7, -L * 0.2), (r, L * 0.25), (r * 0.8, L * 0.6), (0, L)], col, bone, base=p, axis=d, n=n, mat=mat, thr=20)
    pc['vc'] = [mix(low, col, min(1, 2 * k)) if k < 0.5 else mix(col, tip, 2 * k - 1) for k in [max(0, min(1, (v - p).dot(d) / L)) for v in pc['v']]]
    return pc


# ------------------------------------------------------------------ boss_sister_slush
STEEL_ = (C('#33425a'), C('#6d8096'), C('#e6f1f8'))


def steel(o, d=None, k=1.0):
    """Brushed steel on plain paint: dark in the creases, one long bright streak and a thinner one round the drum."""
    o = V(o)
    def fn(v, col=None):
        a = math.atan2(v.y - o.y, v.x - o.x); h = max(math.cos(a - rad(-118)), 0) ** 10 + 0.55 * max(math.cos(a - rad(-40)), 0) ** 16 + 0.5 * max(math.cos(a - rad(95)), 0) ** 6
        return mix(mix(STEEL_[0], STEEL_[1], 0.55 + 0.25 * math.sin(a * 2 + 1)), STEEL_[2], min(1, h * k))
    return fn


def drum(m, top, bone, pad, K=1.2):
    """The censer: a slush machine's drum on chains. Steel lid and tray, a glass barrel, a screw of cherry slush that
    really turns, lit only along its groove, and a tap somebody left open in a freezer."""
    RED_ = C('#d3142c'); M_ = 'satin'; q = lambda x, y, z: V(top) + V((x, y, z)) * K; st = steel(top); lz = lambda pts: [(r * K, z * K) for r, z in pts]; n = 18
    def turned(prof, frost=None, crease=()):
        pc = m.lathe(lz(prof), STEEL_[1], bone, base=q(0, 0, 0), n=n, mat=M_, thr=38); z0 = V(top).z
        pc['vc'] = [mix(dark(st(v), 0.5) if any(abs((v.z - z0) / K - c) < 0.006 for c in crease) else st(v), C('#f4fbff'), frost((v.z - z0) / K) if frost else 0) for v in pc['v']]; return pc
    turned([(0.025, 0.02), (0.055, -0.01), (0.06, -0.05), (0.1, -0.075), (0.105, -0.095), (0.2, -0.13), (0.245, -0.175), (0.25, -0.2)], crease=(-0.05, -0.095))
    m.lathe(lz([(0.25, -0.2), (0.268, -0.205), (0.268, -0.25), (0.25, -0.255), (0.2, -0.255)]), RED_, bone, base=q(0, 0, 0), n=n, mat=M_, thr=38)          # one red band
    turned([(0.2, -0.575), (0.245, -0.575), (0.268, -0.59), (0.27, -0.635), (0.22, -0.68), (0.12, -0.71), (0.07, -0.77), (0, -0.79)], frost=lambda z: 0.85 * (1 - seg(z, -0.7, -0.62)), crease=(-0.575,))
    # the screw of slush: its own shape, dark cherry below, hot red above, a groove winding up it with the light inside
    z0, z1, TW = -0.575, -0.285, 2.0; ctr = V(top)
    def screw(a, h): return 0.5 + 0.5 * math.cos(a - math.tau * TW * h)                                    # 1 on the lip, 0 in the groove
    def rr(a, h): return 0.188 - 0.05 * (1 - screw(a, h)) ** 2.2
    prof = [(0, z0 * K)] + [(0.18 * K, (z0 + (z1 - z0) * i / 9) * K) for i in range(10)] + [(0.11 * K, (z1 + 0.03) * K), (0, (z1 + 0.045) * K)]
    pc = m.lathe(prof, C('#c81a30'), pad, base=q(0, 0, 0), n=16, mat=M_, thr=180); vs = []; vc = []
    for v in pc['v']:
        o = v - ctr; a = math.atan2(o.y, o.x); h = min(1.0, max(0.0, (o.z / K - z0) / (z1 - z0))); r_ = math.hypot(o.x, o.y); w = screw(a, h)
        if r_ > 0.15 * K: r2 = rr(a, h) * K; vs.append(ctr + V((r2 * math.cos(a), r2 * math.sin(a), o.z + 0.02 * K * math.sin(a * 2 + 1) * (h > 0.95))))
        else: vs.append(v + V((0, 0, 0.025 * math.sin(a * 3) if h > 0.9 else 0)))
        c = mix(C('#30000c'), C('#b00414'), min(1, h * 1.7)); c = mix(c, C('#f02408'), max(0, h - 0.45) * 1.7); vc.append(mix(dark(c, 0.3), c, 0.1 + 0.9 * w))
    pc['v'] = vs; pc['vc'] = vc
    m.tube([ctr + V((0.158 * math.cos(a), 0.158 * math.sin(a), z0 + (z1 - z0) * h)) * K for h, a in [(0.06 + 0.88 * i / 26, math.pi + math.tau * TW * (0.06 + 0.88 * i / 26)) for i in range(27)]], [0.002] + [0.0135 * K] * 25 + [0.002], C('#ff5a26'), pad, fuse=None, mat='glow', n=4, sub=1)
    rnd = random.Random(4)
    for i in range(13):                                                        # white grains of ice
        h = rnd.uniform(0.05, 0.98); a = math.tau * TW * h + rnd.uniform(-0.7, 0.7); r_ = rr(a, h) + 0.002; s = rnd.uniform(0.012, 0.022) * K; m.bx(ctr + V((r_ * math.cos(a), r_ * math.sin(a), z0 + (z1 - z0) * h)) * K, (s, s, s), C('#fff2f2'), pad, rot=(50 * i, 31 * i, 77 * i), mat=M_, bevel=0)
    # the glass: nearly nothing, but for its rims and one long highlight
    gl = m.lathe(lz([(0.222, -0.255), (0.23, -0.3), (0.23, -0.54), (0.222, -0.578)]), C('#9fd4f0'), bone, base=q(0, 0, 0), n=n, mat=GLASS, thr=180); clear(m, gl, 0.05)
    for a0, w, a1, al in ((-122, 3.6, -0.3, 0.75), (-111, 1.2, -0.34, 0.5), (-38, 2, -0.32, 0.5), (60, 3, -0.3, 0.6)):
        z_ = -0.55 if w > 5 else -0.5; pr = [ctr + V((0.234 * math.cos(rad(x)), 0.234 * math.sin(rad(x)), z)) * K for x, z in ((a0 - w, z_), (a0 + w, z_ + 0.02), (a0 + w, a1), (a0 - w, a1 - 0.015))]; clear(m, m.fin(pr, 0.004, (1, 1, 1), bone, mat=GLASS), al, 1.3)
    for z in (-0.262, -0.57): m.torus(q(0, 0, z), 0.232 * K, 0.008 * K, C('#f2fbff'), bone, mat=M_, n=n, m=4)
    for a in (90, 210, 330):
        c, s = math.cos(rad(a)), math.sin(rad(a)); m.cone(q(0.252 * c, 0.252 * s, -0.2), q(0.252 * c, 0.252 * s, -0.6), 0.014 * K, 0.014 * K, STEEL_[0], bone, n=5, mat=M_, cap=False)
        m.cone(q(0.225 * c, 0.225 * s, -0.15), q(0.0, 0.0, 0.16), 0.01, 0.01, STEEL_[1], bone, n=4, mat=M_, cap=False)
        icicle(m, q(0.2 * math.cos(rad(a + 30)), 0.2 * math.sin(rad(a + 30)), -0.66), (0, 0, -1), 0.17 + 0.07 * (a == 210), 0.036, bone, C('#f4fbff'), C('#8fd0f4'), mat='srfw_ice')
    # the tap, big enough to read from the ceiling: block, spout, a red lever with a yellow knob, and the drip that froze
    m.bx(q(0, -0.29, -0.615), (0.11 * K, 0.12 * K, 0.085 * K), STEEL_[1], bone, mat=M_, bevel=0.012); m.cone(q(0, -0.345, -0.6), q(0, -0.345, -0.72), 0.04 * K, 0.03 * K, STEEL_[2], bone, n=8, mat=M_)
    m.cone(q(0, -0.33, -0.57), q(0, -0.43, -0.4), 0.02 * K, 0.016 * K, RED_, bone, n=6, mat=M_); m.ball(q(0, -0.435, -0.385), 0.045 * K, C('#ffc81e'), bone, mat=M_, sub=1)
    icicle(m, q(0, -0.345, -0.71), (0, 0, -1), 0.17, 0.03, bone, C('#c80a20'), C('#ff5a5a'), n=6, mat=M_)


@model('boss_sister_slush', tris=27800, size=3.1)
def boss_sister_slush(m):
    """The last sister of the Slush Chapel. Her habit is black ice, frosted dull, down to the knee and blue raspberry from there,
    and it never decides which. A starched cornette frozen mid-flap, a broken crown of ice, the big cup, and a slush machine for a censer."""
    b(m); m.seethru = {GLASS: 0.24}; m.floor = False; m.gmat = {}
    NAVY = C('#161d3e'); NAVD = C('#090c20'); INK = C('#060a20'); MID = C('#1c3a84'); WET = C('#1a4aa6'); SLUSH = C('#2aa0f2'); SLUL = C('#a6e8ff'); CHER = C('#c3122f'); CHED = C('#6a0620'); CHEL = C('#ff6a72'); WHITE_ = C('#f2f7fc'); SHD = C('#9db9d8'); FACE = C('#a4cbe0'); FACEL = C('#e9f7fc'); RED = C('#e2203c'); GLOW = C('#6fe6ff'); ICE = C('#86cdf2'); ICEL = C('#e2f7ff'); FROST = C('#8fb0d6'); STARCH = C('#a9c2e4'); STARCHD = C('#3d5a92')
    m.keep_col(WHITE_, FACE, RED); m.wsmooth = 40; m.cavity = 0.55; m.hue = 0.06; m.ao = 0.45; m.cool = 0.14; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'satin'
    NS = 6; ang = [rad(-90 + 60 * i) for i in range(NS)]                    # 0 = the front
    HC = V((0, -0.12, 2.7)); K = 1.17; hq = lambda x, y, z: HC + V((x, y, z)) * K; hr = lambda *r: tuple(x * K for x in r)                      # the head, drawn big: it has to be read from the ceiling
    m.bone('base', (0, 0.02, 1.5)); m.bone('body', (0, 0.02, 1.5), 'base'); m.bone('chest', (0, 0.02, 1.78), 'body'); m.bone('neck', (0, 0.0, 2.2), 'chest'); m.bone('head', (0, -0.04, 2.42), 'neck'); m.bone('jaw', (0, -0.1, 2.52), 'head'); m.bone('pool', (0, 0, 0))
    m.bone('eyes', hq(0, -0.14, 0.034), 'head'); m.bone('tongue', hq(0.03, -0.16, -0.17), 'jaw'); m.bone('spill', (0, 0, 0))
    for i, a in enumerate(ang):
        m.bone('sk%d' % i, (0.34 * math.cos(a), 0.3 * math.sin(a), 1.02), 'base'); m.bone('hm%d' % i, (0.62 * math.cos(a), 0.56 * math.sin(a), 0.48), 'sk%d' % i)
    HB = HC + V((0, 0.64, 0.98)); hn = V((0, -0.955, 0.297)).normalized(); F = frame_zy(hn, (0, 0, 1)); RH = 0.7; m.bone('halo', HB, 'neck'); m.bone('ring', HB, 'halo'); m.bone('seam', HB, 'ring')
    WR = V((0, 0.02, 3.03))
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('wing' + s_, WR + V((sx * 0.1, 0, 0)), 'head'); m.bone('tip' + s_, WR + V((sx * 0.6, 0.0, 0.2)), 'wing' + s_)
    for i, p in enumerate(((0, 0.2, 2.74), (0, 0.34, 2.1), (0, 0.5, 1.5))): m.bone('veil%d' % i, p, 'head' if i == 0 else 'veil%d' % (i - 1))
    AR = {1: [V((0.3, 0.0, 2.02)), V((0.62, -0.02, 1.68)), V((0.5, -0.46, 1.78))], -1: [V((-0.3, 0.0, 2.02)), V((-0.66, -0.12, 1.86)), V((-0.7, -0.58, 2.1))]}
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('arm' + s_, AR[sx][0], 'chest'); m.bone('fore' + s_, AR[sx][1], 'arm' + s_); m.bone('hand' + s_, AR[sx][2], 'fore' + s_)
    HR = V((-0.72, -0.72, 2.08)); LK = 0.34; m.bone('ch1', HR, 'handR'); m.bone('ch2', HR + V((0, 0, -LK)), 'ch1'); m.bone('cen', HR + V((0, 0, -2 * LK)), 'ch2'); m.bone('pad', HR + V((0, 0, -1.2)), 'cen')
    m.bone('fist', HR, 'handR'); m.bone('open', HR, 'handR')                   # the hand that holds the chain, and the one that has let go
    m.bone('ln1', HR, 'ch1'); m.bone('ln2', HR + V((0, 0, -LK)), 'ch2')         # the links alone: they stretch, what hangs on them does not
    for k in range(3): m.bone('br%d' % k, HR + V((0, 0, -0.98)), 'cen')
    PK = V((0, 0.05, 1.32)); m.bone('arc', PK); m.bone('jet', PK)              # the swing's smear and the thrown slush wait pea-sized inside the habit

    def w_hab(p):
        out = {}; a = (math.atan2(p.y, p.x) - ang[0]) / math.tau * NS % NS; i = int(a) % NS; f = a - int(a); f = f * f * (3 - 2 * f)
        t1 = 1 - seg(p.z, 0.8, 1.35); t2 = 1 - seg(p.z, 0.2, 0.7); up = seg(p.z, 1.5, 1.85); bs = 1 - seg(p.z, 1.15, 1.6)
        out['chest'] = up; out['body'] = (1 - up) * (1 - t1) * (1 - bs); out['base'] = (1 - up) * (1 - t1) * bs
        for k, q in ((i, 1 - f), ((i + 1) % NS, f)):
            out['sk%d' % k] = t1 * (1 - t2) * q; out['hm%d' % k] = t1 * t2 * q
        return {k: v for k, v in out.items() if v > 0.01} or {'body': 1.0}
    # ---- the habit: one bell of black ice, dull with frost, whose folds run down into wet slush, near black where it meets the floor
    tide = lambda x, y: 0.66 + 0.2 * np.sin(np.arctan2(y, x) * 5 + 1) + 0.12 * np.sin(np.arctan2(y, x) * 11)      # where it melts, ragged
    g = m.group('habit', voxel=0.026, tris=6000, smooth=4); m.gmat[g] = lambda p: S_ if p.z > tide(p.x, p.y) else I_
    with m.weights(w_hab):
        m.lathe([(0, 0.03), (0.86, 0.03), (0.88, 0.12), (0.74, 0.42), (0.58, 0.8), (0.44, 1.15), (0.32, 1.48), (0.265, 1.68), (0.3, 1.86), (0.33, 2.02), (0.24, 2.16), (0.1, 2.24), (0, 2.24)], NAVY, 'body', n=28, fuse=g, mat=I_, scale=(1, 0.9, 1))
    big = s_folds((0, 0, 0), 13, 1.0, 1.75, 0.5, wob=0.9, seed=3)
    m.sculpt(g, s_folds((0, 0, 0), 13, 0.085, 1.6, 0.15, wob=0.9, seed=3)); m.sculpt(g, s_folds((0, 0, 0), 29, 0.02, 1.1, 0.1, wob=1.4, seed=8)); m.sculpt(g, s_planes(7, 0.014, seed=5)); m.sculpt(g, s_wrinkle((0, 0, 1.66), (0, 0, 1), 0.075, 0.014, 0.26))
    def melt(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]
        e = tide(P_[:, 0], P_[:, 1]) + 0.06 * vnoise(P_, 5, 4); dry = sstep(P_[:, 2], e - 0.04, e + 0.1); Nh = np.zeros_like(P_); Nh[:, 0] = 1; n = vnoise(P_, 14, 9); rg = np.clip(big(P_, Nh), 0, 1)
        C_ = up_(NAVD, dry * np.clip(-big(P_, Nh), 0, 1) * 0.8)
        C_ = up_(FROST, dry * (0.62 * np.clip(rg - 0.05, 0, 1) ** 1.5 * (0.75 + 0.5 * n) + 0.3 * np.clip(fbm(P_, 6, 2, 12) - 0.12, 0, 1) * 2))                   # rime on the ridges and in patches
        crack = np.minimum(np.abs(vnoise(P_ * (1, 1, 0.6), 2.6, 41)) / 0.035, np.abs(vnoise(P_, 4.3, 47)) / 0.03); C_ = up_(C('#bcdcf4'), dry * 0.75 * np.exp(-crack ** 2) * (vnoise(P_, 1.7, 51) > -0.1))   # frozen through, and cracked
        k = 1 - sstep(P_[:, 2], e - 0.12, e + 0.05); C_ = up_(WET, k * 0.9); C_ = up_(C('#0a1a4c'), k * (1 - sstep(P_[:, 2], 0.12, 0.6)) * 0.92); C_ = up_(SLUSH, k * rg ** 2 * 0.75 * sstep(P_[:, 2], 0.12, 0.5))
        return up_(SLUL, np.exp(-((P_[:, 2] - e - 0.02) / 0.03) ** 2) * 0.9)                                     # bright only where it is freezing right now
    m.pattern(g, melt)
    # ---- the slush it stands in: a wide thin puddle, dark in the middle, one crisp rim of foam, cherry stirred in
    g = m.group('pool', voxel=0.026, tris=2300, smooth=2); rim = lambda a: 1.19 + 0.07 * math.sin(3 * a + 1) + 0.05 * math.sin(7 * a) + 0.03 * math.sin(13 * a + 2)
    m.fin([(rim(math.tau * i / 40) * math.cos(math.tau * i / 40), rim(math.tau * i / 40) * math.sin(math.tau * i / 40) * 0.95, 0.03) for i in range(40)], 0.075, SLUSH, 'pool', fuse=g, mat=S_); m.ell((0, 0, 0.02), (1.02, 0.96, 0.11), SLUSH, 'pool', fuse=g, mat=S_)
    m.sculpt(g, s_lumps(13, 0.035, seed=2)); m.sculpt(g, s_planes(19, 0.02, seed=3))
    def stir(P_, C_):
        a = np.arctan2(P_[:, 1] / 0.95, P_[:, 0]); r = np.hypot(P_[:, 0], P_[:, 1] / 0.95) / (1.19 + 0.07 * np.sin(3 * a + 1) + 0.05 * np.sin(7 * a) + 0.03 * np.sin(13 * a + 2)); up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; g_ = vnoise(P_, 24, 5)
        C_ = up_(C('#0f2f74'), sstep(r, 1.0, 0.86)); C_ = up_(C('#081340'), sstep(r, 0.86, 0.68)); C_ = up_(C('#2c74cc'), 0.5 * sstep(g_, 0.25, 0.6) * sstep(r, 0.95, 0.8))
        C_ = up_(C('#c81a3c'), 0.9 * sstep(np.sin(3 * a + 9 * r + 1.2 * vnoise(P_, 3, 8)), 0.72, 0.95) * sstep(r, 0.68, 0.78) * sstep(r, 0.93, 0.88)); return up_(C('#f2fbff'), sstep(r + 0.02 * g_, 0.905, 0.94))
    m.pattern(g, stir); rnd = random.Random(5)
    for i in range(22):                                                       # cubes nobody finished
        a = math.tau * (i + rnd.random()) / 22; r_ = rnd.uniform(0.9, 1.06); s = rnd.uniform(0.06, 0.105); m.bx((r_ * math.cos(a), r_ * math.sin(a) * 0.95, 0.07 + s * 0.3), (s, s, s * 0.9), (ICEL, ICE, C('#5fb8f0'), CHEL)[(i * 5) % 7 % 4], 'pool', rot=(rnd.uniform(0, 90), rnd.uniform(0, 90), rnd.uniform(0, 90)), mat=I_, bevel=0)
    # five waves that froze as they broke, counted from the front to the back. Their feet go through the floor: grown tall they still show no underside
    CRS = ((-38, 0.72), (222, 0.78), (18, 0.95), (160, 0.95), (90, 1.15))
    for k, (deg, H_) in enumerate(CRS):
        a0 = rad(deg); m.bone('cr%d' % k, (0.8 * math.cos(a0), 0.76 * math.sin(a0), 0.0))
        for j in range(4):
            a = a0 + (j - 1.5) * 0.2; c, s = math.cos(a), math.sin(a) * 0.95; h = H_ * (0.55, 1.0, 0.78, 0.42)[j if k % 2 else 3 - j]; o = V((c, s, 0)); p0 = o * 0.8 + V((0, 0, -0.18)); w = 0.115 + 0.03 * h
            pts = [p0, p0 + o * h * 0.1 + V((0, 0, h * 0.42 + 0.1)), p0 + o * h * 0.22 + V((0, 0, h * 0.8 + 0.16)), p0 + o * h * 0.5 + V((0, 0, h + 0.18))]
            pc = m.tube(pts, [w, w * 0.85, w * 0.5, 0.004], ICE, 'cr%d' % k, fuse=None, mat=I_, n=5, sub=1, thr=15); pc['vc'] = [mix(mix(C('#0a1f5a'), C('#2f96ea'), min(1, max(0, v.z) / (h * 0.75))), C('#c8f2ff'), max(0, v.z / h - 0.72) * 2.6) for v in pc['v']]
    for i in range(13):                                                       # and small wet splashes between them
        a = math.tau * (i + rnd.uniform(-0.25, 0.25)) / 13; c, s = math.cos(a), math.sin(a) * 0.94; L = (0.26, 0.16, 0.21)[i % 3]; w = 0.07; i0 = int(round((a - ang[0]) / math.tau * NS)) % NS; p0 = V((c * 0.86, s * 0.86, 0.02)); o = V((c, s, 0))
        with m.paintfn(lambda v, col, L=L: mix(C('#0f2f7c'), ICEL, min(1, max(0, (v.z - 0.1) / (L * 0.9))))):
            m.tube([p0, p0 + o * L * 0.42 + V((0, 0, L * 0.5)), p0 + o * L * 0.5 + V((0, 0, L * 1.2))], [w, w * 0.6, 0.006], SLUSH, 'hm%d' % i0, fuse=None, mat=I_, n=5, sub=1, thr=60)
    # ---- a scapular of cherry slush down the front, frozen in folds, frosted at the edge, bubbles still in it
    def scap(u, v):
        x = (u - 0.5) * 2; z = 2.06 - 1.36 * v; r_ = np.interp(z, [0.4, 0.8, 1.15, 1.48, 1.68, 1.86, 2.06], [0.8, 0.62, 0.485, 0.36, 0.31, 0.34, 0.335]); a = rad(-90) + x * (0.62 - 0.18 * v); r_ += (0.012 + 0.05 * v) * math.cos(x * 8.2 + 0.7 * math.sin(3 * v)) + 0.02 * v
        return V((r_ * 1.09 * math.cos(a), r_ * 1.03 * math.sin(a) - 0.02, z - 0.07 * math.sin(u * 19) * v))
    def scol(u, v):
        x = (u - 0.5) * 2; f = math.cos(x * 8.2 + 0.7 * math.sin(3 * v)); c = mix(mix(CHED, CHER, min(1, v * 1.7)), CHEL, max(0, v - 0.7) * 1.4); c = mix(dark(c, 0.45), c, 0.5 + 0.5 * f)
        return mix(c, C('#ffe3ea'), 0.85 if u < 0.05 or u > 0.95 else 0.35 * max(0, math.sin(v * 21 + x * 5)) ** 6 * (1 - v))
    m.sheet(scap, 14, 9, 0.055, CHER, 'body', mat=S_, wfn=lambda u, v: w_hab(scap(u, v)), vc=scol, flip=False, thr=70)
    for i in range(12):
        u, v = 0.14 + 0.72 * rnd.random(), 0.3 + 0.66 * rnd.random(); p = scap(u, v); q = V((p.x, p.y, 0.15)).normalized(); r_ = rnd.uniform(0.014, 0.03); pc = m.lathe([(r_, 0), (r_ * 0.7, r_ * 0.7), (0, r_)], C('#ffc4ce'), 'body', base=p + q * 0.024, axis=q, n=6, mat=I_, thr=180); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(7):
        p = scap((i + 0.5) / 7, 1.0); pc = icicle(m, p, (0, -0.12, -1), 0.13 + 0.1 * (i % 3), 0.045, 'body', CHER, CHEL); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(15):
        a = math.tau * i / 15
        if math.sin(a) > 0.45: continue                                        # the veil lies on the back of the belt
        p = V((0.31 * math.cos(a), 0.285 * math.sin(a) - 0.01, 1.64 - 0.05 * max(0, -math.sin(a)))); m.bx(p, (0.075, 0.075, 0.075), ICEL if i % 2 else ICE, 'body', rot=(20 * i, 33 * i, 47 * i), mat=I_, bevel=0)
    m.bone('ros', (0.12, -0.33, 1.58), 'body')                                 # the rosary: ice cubes, and two crossed scoops of a paddle for a cross
    for i in range(6): m.bx((0.13 + 0.012 * i, -0.41 - 0.026 * i, 1.5 - 0.085 * i), (0.055,) * 3, ICEL if i % 2 else ICE, 'ros', rot=(30 * i, 20, 40 * i), mat=I_, bevel=0)
    m.bx((0.205, -0.585, 0.93), (0.045, 0.03, 0.2), ICEL, 'ros', rot=(-14, 0, 0), mat=I_, bevel=0.01); m.bx((0.205, -0.585, 0.965), (0.14, 0.03, 0.045), ICEL, 'ros', rot=(-14, 0, 0), mat=I_, bevel=0.01)
    def straw3(a, b_, bone, r_=0.022, k=7):
        a, b_ = V(a), V(b_)
        for i in range(k): m.cone(a.lerp(b_, i / k), a.lerp(b_, (i + 1) / k), r_, r_, WHITE_ if i % 2 == 0 else RED, bone, n=6, mat=W_, cap=i in (0, k - 1))
    # ---- sleeves like bells, frosted to the elbow, the drip still on them; long ice hands
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        sh, el, wr = AR[sx]; g = m.group('slv' + s_, voxel=0.02, tris=950, smooth=4); d2 = (wr - el).normalized(); m.gmat[g] = lambda p, wr=wr: I_ if p.z < wr.z - 0.2 else S_
        m.ell(sh, (0.16, 0.15, 0.17), NAVY, 'arm' + s_, fuse=g, mat=I_); m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.02, 0, 0.02)), el], [0.145, 0.125, 0.12], NAVY, 'arm' + s_, fuse=g, mat=I_, n=10)
        m.tube([el, el.lerp(wr, 0.45) + V((0, 0, -0.04)), wr + V((0, 0, -0.07))], [0.125, 0.155, 0.21], NAVY, 'fore' + s_, fuse=g, mat=I_, n=12); m.ell(el.lerp(wr, 0.75) + V((0, 0.02, -0.26)), (0.09, 0.17, 0.2), NAVY, 'fore' + s_, fuse=g, mat=I_)
        m.sculpt(g, s_wrinkle(el, d2, 0.07, 0.018, 0.22, seed=sx + 4)); m.sculpt(g, s_planes(8, 0.012, seed=7)); m.paint(wr + V((0, 0, -0.1)), (0.26, 0.2, 0.34), MID, 0.6, group=g); m.paint(sh + V((sx * 0.05, 0, 0.13)), (0.17, 0.2, 0.09), FROST, 0.7, group=g); m.paint(el.lerp(wr, 0.5) + V((0, 0, 0.13)), (0.13, 0.26, 0.06), FROST, 0.6, group=g); m.paint(wr + V((0, -0.02, -0.34)), (0.3, 0.3, 0.2), SLUSH, 0.9, group=g)
        for i in range(7):
            u = i / 6; p = el.lerp(wr, 0.45 + 0.62 * u) + V((sx * 0.05 * (-1) ** i, 0, -0.34 + 0.12 * abs(u - 0.4) + (0.08 if i == 6 else 0))); icicle(m, p, (0, -0.05, -1), 0.14 + 0.13 * ((i * 2) % 3) / 2, 0.034, 'fore' + s_, SLUSH, ICEL)
        h = wr + d2 * 0.1; m.tube([wr - d2 * 0.05, h], [0.055, 0.06], FACE, 'hand' + s_, fuse=None, mat=I_, n=7, sub=1); m.ball(h + d2 * 0.03, (0.07, 0.085, 0.06), FACE, 'hand' + s_, mat=I_, sub=1)
    # right hand: a fist over the chain; or open, five long fingers, once there is nothing left to hold. left: wrapped round the cup
    for i in range(4):
        z = -0.045 + 0.034 * i; m.tube([HR + V((0.05, 0.08, z)), HR + V((0.065, -0.03, z)), HR + V((-0.005, -0.075, z)), HR + V((-0.065, -0.02, z))], [0.022, 0.021, 0.019, 0.01], FACE, 'fist', fuse=None, mat=I_, n=5, sub=1)
    KO = 0.05
    for i, (x, L, z) in enumerate(((-0.07, 0.26, 0), (-0.025, 0.31, 0.01), (0.022, 0.3, 0.01), (0.066, 0.24, 0), (0.1, 0.17, -0.03))):
        q = lambda y, dz, x=x, i=i: HR + V((x * (1 + 2.4 * y) + (0.5 * y if i == 4 else 0), 0.05 - y, z + dz)) * 1.0; pts = [q(0, 0), q(L * 0.45, 0.045), q(L * 0.8, 0.02), q(L, -0.035)]; m.tube([HR + (p - HR) * KO for p in pts], [0.026 * KO, 0.024 * KO, 0.019 * KO, 0.004 * KO], FACE, 'open', fuse=None, mat=I_, n=5, sub=1)
    CP = V((0.44, -0.72, 1.74)); m.bone('cup', CP + V((0, 0, -0.1)), 'handL')
    for i in range(4):
        z = -0.1 + 0.055 * i; r_ = 0.13 + 0.008 * i; m.tube([CP + V((0.1, 0.13, z)), CP + V((r_ + 0.03, 0.02, z)), CP + V((r_ * 0.8, -0.1, z + 0.01)), CP + V((0.02, -r_ - 0.025, z + 0.015))], [0.026, 0.024, 0.02, 0.006], FACE, 'handL', fuse=None, mat=I_, n=5, sub=1)
    pc = m.lathe([(0, -0.24), (0.095, -0.24), (0.1, -0.22), (0.118, -0.06), (0.121, -0.055), (0.135, 0.06), (0.138, 0.065), (0.155, 0.17), (0.17, 0.175), (0.17, 0.2), (0, 0.2)], WHITE_, 'cup', base=CP, n=14, mat=W_, thr=40); pc['vc'] = [dark(RED if -0.07 < (v - CP).z < 0.062 else WHITE_ if (v - CP).z < 0.17 else C('#d4eefc'), 0.72 + 0.28 * max(0, math.cos(math.atan2(v.y - CP.y, v.x - CP.x) - rad(-70)))) for v in pc['v']]
    m.ball(CP + V((0, 0, 0.21)), (0.13, 0.13, 0.12), CHER, 'cup', mat=S_, sub=2); straw3(CP + V((0.02, 0, 0.2)), CP + V((0.06, 0.02, 0.56)), 'cup', 0.024, 8); straw3(CP + V((0.06, 0.02, 0.56)), CP + V((0.0, -0.17, 0.64)), 'cup', 0.024, 4)
    # ---- the censer
    chain(m, [HR + V((0, 0, 0.02)), HR + V((0, 0, -LK))], 0.032, C('#8fa0b0'), 'ln1', mat=W_); chain(m, [HR + V((0, 0, -LK)), HR + V((0, 0, -0.5))], 0.032, C('#8fa0b0'), 'ln2', mat=W_); drum(m, HR + V((0, 0, -0.7)), 'cen', 'pad')
    clear(m, m.lathe([(0.155, 0.2), (0.15, 0.27), (0.11, 0.35), (0.05, 0.385), (0, 0.39)], C('#e6f6ff'), 'cup', base=CP, n=12, mat=GLASS, thr=180), 0.4)
    # frost off the drum: three soft puffs, thin at the edge
    for k in range(3): puff(m, 'br%d' % k, HR + V((0, 0, -0.98)), 0.03, 30 + k, C('#ffd9e2'), 0.3, GLOW, 5)
    # the swing leaves a sickle of cherry slush in the air: leading edge at -Y, thinning away behind it
    KA = 0.05
    def sick(u, v): a = rad(-90 - 118 * u); r_ = 1.02 + (v - 0.5) * 0.62 * (1 - u) ** 0.8 + 0.05 * math.sin(u * 23) * (1 - u); return PK + V((r_ * math.cos(a), r_ * math.sin(a), 0.05 * math.sin(u * 9))) * KA
    pc = m.sheet(sick, 14, 3, 0.05 * KA, CHER, 'arc', mat=GLASS, vc=lambda u, v: mix(mix(CHER, C('#ff5a74'), abs(2 * v - 1)), CHEL, u), thr=180); clear(m, pc, lambda p: 0.92 * (1 - ((-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 / 118 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 119 else 0)) ** 0.8 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 118 or (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 > 300 else 0.0, 1.8)
    for i in range(9):                                                        # and flecks that come off its outer edge
        u = 0.12 + 0.6 * i / 9; q = sick(u, 1.05 + 0.2 * (i % 3)); clear(m, m.ball(q + V((0, 0, rnd.uniform(-0.05, 0.05))) * KA, rnd.uniform(0.016, 0.034) * KA, C('#ff4a68'), 'arc', mat=GLASS, sub=1), 0.9, 1.6)
    # what the cup throws: a fat arc of cherry that leaves going up and comes down two and a half metres ahead, white along its back
    KP = 0.05; JL = V((0, -2.45, -2.42)); jp = lambda u: V((0.05 * math.sin(u * 9), JL.y * u, 1.15 * u - 3.57 * u * u))
    JR = (0.045, 0.1, 0.07, 0.13, 0.085, 0.15, 0.1, 0.17, 0.26); pc = m.tube([PK + jp(i / 8) * KP for i in range(9)], [r_ * KP for r_ in JR], CHER, 'jet', fuse=None, mat=GLASS, n=8, sub=1); vc = []
    for v in pc['v']:
        q = (v - PK) / KP; u = max(0, min(1, q.y / JL.y)); up = (q.z - jp(u).z) / 0.13; vc.append(mix(mix(C('#8e0a24'), C('#f01e3c'), min(1, max(0, 0.6 + 0.5 * up))), C('#fff4f4'), min(1, max(0, up - 0.45) * 2.2)))
    pc['vc'] = vc; clear(m, pc, 0.96, 1.7)
    for sx in (1, -1):                                                        # two thinner ropes that come loose from it and wander
        pc = m.tube([PK + (jp(0.06 + 0.86 * i / 9) + V((sx * (0.05 + 0.2 * math.sin(i * 0.33)), 0, 0.1 + 0.13 * math.sin(i * 0.9 + sx)))) * KP for i in range(10)], [r_ * KP for r_ in (0.01, 0.05, 0.035, 0.065, 0.03, 0.06, 0.035, 0.07, 0.04, 0.01)], C('#f22040'), 'jet', fuse=None, mat=GLASS, n=5, sub=1); clear(m, pc, 0.92, 1.7)
    for i in range(16):                                                       # drops torn off, drawn out the way they fly
        u = 0.12 + 0.8 * rnd.random(); o = jp(u) + V((rnd.uniform(-0.3, 0.3), 0, rnd.uniform(-0.12, 0.3))); d = (jp(min(1, u + 0.04)) - jp(u)).normalized(); L = rnd.uniform(0.1, 0.24); w = L * 0.24
        clear(m, m.lathe([(0, 0), (w * KP, L * 0.7 * KP), (0, L * KP)], C('#ff3a50') if i % 4 else C('#fff0f0'), 'jet', base=PK + o * KP, axis=d, n=5, mat=GLASS, thr=180), 0.95, 1.6)
    for i in range(9):                                                        # the crown it splashes up where it lands
        a = math.tau * i / 9; o = V((math.cos(a), math.sin(a), 0)); e = PK + (JL + o * 0.12) * KP; clear(m, m.cone(e, e + (o * 0.32 + V((0, 0, 0.42 + 0.14 * (i % 2)))) * KP, 0.085 * KP, 0, C('#f22a48') if i % 2 else C('#ffd4d8'), 'jet', n=4, mat=GLASS), 0.95, 1.6)
    # ---- the face: a death mask in the dark of a hood. Pale brow and cheekbones, ink in the sockets, the cheeks and the mouth, so two eyes and a grin still read at thirty pixels
    g = m.group('face', voxel=0.0135, tris=2300, smooth=4, cavity=0.7)
    m.ell(HC, hr(0.215, 0.18, 0.275), FACE, 'head', fuse=g, mat=I_); m.ell(hq(0, -0.09, -0.17), hr(0.125, 0.1, 0.11), FACE, 'jaw', fuse=g, mat=I_); m.cap(hq(-0.13, -0.145, 0.1), hq(0.13, -0.145, 0.1), 0.055 * K, 0.055 * K, FACE, 'head', fuse=g, mat=I_)
    m.tube([hq(0, -0.17, 0.08), hq(0, -0.215, 0.0), hq(0, -0.24, -0.05)], [0.03 * K, 0.034 * K, 0.04 * K], FACE, 'head', fuse=g, mat=I_, n=8)
    smile = [hq(x, -0.2 + 0.55 * abs(x), -0.15 + 2.6 * x * x) for x in (-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15)]
    m.paint(hq(0, -0.18, 0.13), hr(0.2, 0.12, 0.07), FACEL, 0.95, group=g); m.paint(hq(0, -0.22, -0.02), hr(0.05, 0.08, 0.09), FACEL, 0.8, group=g); m.paint(hq(0, -0.1, -0.27), hr(0.12, 0.14, 0.06), FACEL, 0.6, group=g)
    for sx in (1, -1):
        m.ell(hq(sx * 0.13, -0.13, -0.045), hr(0.066, 0.062, 0.046), FACE, 'head', fuse=g, mat=I_); m.sculpt(g, s_bulge(hq(sx * 0.092, -0.19, 0.035), hr(0.066, 0.09, 0.056), -0.1)); m.sculpt(g, s_bulge(hq(sx * 0.15, -0.12, -0.135), hr(0.05, 0.08, 0.055), -0.05))
        m.paint(hq(sx * 0.13, -0.17, -0.04), hr(0.075, 0.09, 0.045), FACEL, 0.95, group=g); m.paint(hq(sx * 0.092, -0.16, 0.036), hr(0.092, 0.1, 0.08), INK, 1.0, hard=0.72, group=g)
        m.paint(hq(sx * 0.17, -0.12, -0.13), hr(0.06, 0.12, 0.075), INK, 0.85, hard=0.4, group=g); m.paint(hq(sx * 0.235, -0.04, 0.03), hr(0.05, 0.2, 0.26), C('#1b2c60'), 0.9, group=g)
        m.paint(hq(sx * 0.1, -0.2, -0.075), hr(0.014, 0.09, 0.09), INK, 0.9, group=g)                                    # what ran down from the eyes, and froze
    m.sculpt(g, s_groove(smile, 0.034 * K, 0.045)); m.sculpt(g, s_planes(15, 0.005, seed=9))
    for p in smile: m.paint(p + V((0, 0, -0.012)), hr(0.046, 0.08, 0.05), INK, 1.0, hard=0.6, group=g)
    for i in range(9):
        x = -0.128 + 0.032 * i; icicle(m, hq(x, -0.207 + 0.5 * abs(x), -0.122 + 2.5 * x * x), (0, -0.05, -1), (0.075 + 0.025 * (i % 2)) * K, 0.0165 * K, 'head', WHITE_, WHITE_, n=4, mat=S_)
    for i in range(6): x = -0.08 + 0.032 * i; icicle(m, hq(x, -0.19 + 0.5 * abs(x), -0.2 + 2.2 * x * x), (0, -0.05, 1), 0.045 * K, 0.014 * K, 'jaw', WHITE_, WHITE_, n=4, mat=S_)
    KT = 0.05; to = hq(0.03, -0.16, -0.17); m.tube([to, to + V((0.005, -0.09, -0.01)) * KT, to + V((0.01, -0.13, -0.07)) * KT, to + V((0.013, -0.12, -0.14)) * KT], [0.036 * KT, 0.04 * KT, 0.034 * KT, 0.016 * KT], C('#2f6cf0'), 'tongue', fuse=None, mat=W_, n=6, sub=2)      # blue raspberry; out only when she means it
    for sx in (1, -1): m.ball(hq(sx * 0.092, -0.15, 0.036), hr(0.043, 0.032, 0.036), GLOW, 'eyes', mat='glow', sub=2); m.ball(hq(sx * 0.088, -0.18, 0.034), hr(0.011, 0.008, 0.022), C('#06102a'), 'eyes', mat=I_, sub=1)
    # ---- a folded white band round the dark, three icicles off its brow, a flat blue collar
    g = m.group('coif', voxel=0.024, tris=600, smooth=4); m.ell(hq(0, 0.12, 0.02), hr(0.25, 0.17, 0.3), INK, 'head', fuse=g, mat=S_)
    def band(u, v):
        a = math.tau * u; pl = math.cos(a * 9 + 0.6 * math.sin(a * 2)); r_ = np.interp(v, [0, 0.35, 0.7, 1], [0.0, 0.035, 0.05, 0.03]) + 0.013 * pl * math.sin(math.pi * v); y = np.interp(v, [0, 0.35, 0.7, 1], [-0.045, -0.085, -0.03, 0.06])
        return hq((0.226 + r_) * math.cos(a), y - 0.03 * max(0, math.sin(a)) + 0.03 * max(0, -math.sin(a)), 0.01 + (0.286 + r_) * math.sin(a))
    m.sheet(band, 36, 3, 0.03, WHITE_, 'head', mat=S_, closed=True, vc=lambda u, v: mix(mix(C('#1c2c60'), C('#ffffff'), min(1, v * 6)), C('#86aedd'), 0.7 * (0.5 - 0.5 * math.cos(math.tau * u * 9 + 0.6 * math.sin(math.tau * u * 2))) * (v > 0.2)), thr=80)
    for a, L in ((66, 0.1), (97, 0.075), (120, 0.115)): p = band(a / 360, 0.35); icicle(m, p, (0, -0.1, -1), L, 0.022, 'head', WHITE_, ICE)
    g = m.group('collar', voxel=0.02, tris=800, smooth=3); COL = C('#5b93cc'); m.lathe([(0, 2.34), (0.17, 2.33), (0.24, 2.27), (0.37, 2.2), (0.41, 2.165), (0.4, 2.13), (0.3, 2.13), (0, 2.13)], COL, 'chest', fuse=g, mat=S_, n=24, scale=(1, 0.95, 1))
    m.sculpt(g, s_folds((0, 0, 0), 26, 0.02, 2.33, 2.15, wob=0.25, seed=6)); m.paint((0, 0, 2.33), (0.3, 0.3, 0.09), INK, 0.9, group=g)
    for i in range(24): a = math.tau * i / 24; m.paint((0.41 * math.cos(a), 0.39 * math.sin(a), 2.15), (0.05, 0.05, 0.03), C('#cfe8fa'), 0.8, group=g)
    # ---- the great cornette: low, wide, stiff as a board, well under the crown
    VS = [0, 0.09, 0.3, 0.5, 0.7, 0.91, 1.0]
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        def wing(u, v, sx=sx):                                               # u out along the wing, v front to back
            v = float(np.interp(v, [i / 6 for i in range(7)], VS)); x = 0.01 + 1.02 * u; y = -0.3 + 0.62 * v * (1 - 0.4 * u) + 0.12 * u; z = WR.z + 0.27 * math.sin(min(1.0, u * 1.12) * 2.1) - 0.16 * u ** 3 + (0.1 + 0.14 * u) * (2 * v - 1) ** 2 - 0.05 * v
            return V((sx * x, y, z))
        def wcol(u, v):
            v = float(np.interp(v, [i / 6 for i in range(7)], VS)); c = mix(STARCHD, STARCH, 0.15 + 0.85 * u); c = mix(c, SHD, 0.7 * abs(math.sin(u * 7 + v)) ** 8)
            return WHITE_ if v < 0.02 or v > 0.98 or u > 0.98 else mix(c, WHITE_, 0.35 if v < 0.1 or v > 0.9 else 0)
        ww = lambda u, v, s_=s_: {'head': max(0, 1 - 4 * u), 'wing' + s_: min(1, 4 * u) * (1 - seg(u, 0.45, 0.8)), 'tip' + s_: seg(u, 0.45, 0.8)}
        m.sheet(wing, 10, 6, lambda u, v: 0.055 - 0.02 * u, WHITE_, 'head', mat=S_, wfn=ww, vc=wcol, flip=sx < 0, back=1.9, thr=70)
        for i in range(6):
            u = 0.3 + 0.135 * i; p = wing(min(1, u), 0.02); icicle(m, p, (0, -0.1, -1), 0.1 + 0.12 * u + 0.07 * (i % 2), 0.028, ('tip' if u > 0.6 else 'wing') + s_, WHITE_, ICE)
    # ---- the veil: black, drawn over the crown and round the coif so the face sits in the dark, over both shoulders, and
    # ---- down her back in six deep folds that end as a frozen wave
    VT = [0, 0.07, 0.17, 0.29, 0.42, 0.53, 0.68, 0.84, 1.0]
    def veil(u, v):
        f = lambda *q: float(np.interp(v, VT, q)); x = (u - 0.5) * 2; g_ = seg(v, 0.36, 0.72); r_ = f(0.02, 0.23, 0.355, 0.4, 0.39, 0.49, 0.55, 0.64, 0.86); z = f(3.12, 3.09, 2.95, 2.66, 2.34, 2.06, 1.66, 1.26, 0.92)
        a = rad(x * f(132, 130, 126, 122, 124, 116, 76, 62, 58)); w = math.cos(a * 6.4 + 0.5 * math.sin(3 * v)); r_ *= 1 + (0.02 + 0.17 * g_) * w; k = seg(v, 0.8, 1.0); r_ += 0.12 * k * max(0, w); z += 0.1 * k * w
        sy = f(0.8, 0.85, 0.86, 0.84, 0.84, 0.9, 0.8, 0.85, 0.95); return V((r_ * math.sin(a), 0.05 + r_ * math.cos(a) * sy, z))
    def vw(u, v):
        k1, k2 = seg(v, 0.38, 0.6), seg(v, 0.68, 0.92); fr = abs(u - 0.5) * 2; on = seg(fr, 0.55, 0.9) * bump(v, 0.38, 0.53, 0.7)                             # its front corners lie on the shoulders
        q = {'veil0': 1 - k1, 'veil1': k1 * (1 - k2), 'veil2': k1 * k2}; q = {a: x * (1 - on) for a, x in q.items()}; q['chest'] = on; return {a: x for a, x in q.items() if x > 0.01}
    def vcol(u, v):
        a = (u - 0.5) * 2 * float(np.interp(v, VT, (132, 130, 126, 122, 124, 116, 76, 62, 58))); w = math.cos(rad(a) * 6.4 + 0.5 * math.sin(3 * v)) if v > 0.4 else 0.0
        c = mix(NAVD, NAVY, 0.55 + 0.45 * w); c = mix(c, WET, max(0, v - 0.7) * 2.2); c = mix(c, FROST, 0.45 * max(0, w) ** 3 * seg(v, 0.45, 0.7)); return mix(c, SLUL, 0.8) if v > 0.96 else mix(c, C('#33508c'), 0.7) if (u < 0.03 or u > 0.97) and v < 0.6 else c
    m.sheet(veil, 28, 13, 0.034, NAVY, 'veil0', mat=S_, wfn=vw, vc=vcol, flip=False, thr=80, back=0.6)
    for i in range(11): u = (i + 0.5) / 11; p = veil(u, 1.0); icicle(m, p, (p.x * 0.7, 0.75, -0.3 - 0.3 * (i % 2)), 0.2 + 0.18 * (i % 3) / 2, 0.045, 'veil2', SLUSH, ICEL)
    # ---- the halo: a broken crown of ice, three cracks through it, long shards at the top and short ones at the sides, a thread of cold light inside it that dies out before the ends.
    # ---- It is open below, so nothing ever crosses her face
    hd = lambda deg: F @ V((math.sin(rad(deg)), math.cos(rad(deg)), 0)); rq = random.Random(12)
    for a0, a1 in ((-119, -71), (-66, -13), (-8, 46), (51, 118)):
        n = max(3, int((a1 - a0) / 9)); pts = []; rs = []
        for i in range(n + 1): a = a0 + (a1 - a0) * i / n; pts.append(HB + hd(a) * (RH + 0.022 * math.sin(a * 0.31) + rq.uniform(-0.014, 0.014)) + hn * rq.uniform(-0.012, 0.012)); rs.append((0.088 - 0.034 * (abs(a) / 118) ** 2) * rq.uniform(0.84, 1.2) * (0.45 if abs(a) > 114 else 1))
        pc = m.tube(pts, rs, ICE, 'ring', fuse=None, mat=I_, n=6, sub=1, thr=14); pc['vc'] = [mix(mix(C('#f0fbff'), C('#5fb4ec'), min(1, k * 1.7)), C('#174a9c'), max(0, k * 1.7 - 1) * 1.3) for k in [max(0, min(1, ((v - HB).length - RH + 0.09) / 0.18)) for v in pc['v']]]
    m.tube([HB + hd(-92 + 184 * i / 24) * (RH - 0.066) - hn * -0.012 for i in range(25)], [max(0.0025, 0.021 * math.cos(rad((-92 + 184 * i / 24) * 0.96)) ** 0.8) for i in range(25)], GLOW, 'seam', fuse=None, mat='glow', n=4, sub=1)
    SH = [(-100, 0.2), (-76, 0.27), (-51, 0.38), (-25, 0.5), (0, 0.7), (25, 0.5), (51, 0.38), (76, 0.27), (100, 0.2)]
    for i, (a, L) in enumerate(SH):
        d = hd(a); o = HB + d * RH; m.bone('sh%d' % i, o, 'ring'); w = 0.045 + 0.075 * L
        pc = m.lathe([(0.0, -0.05), (w * 0.9, 0.02), (w, 0.1 + 0.12 * L), (w * 0.55, L * 0.68), (0, L + 0.05)], ICE, 'sh%d' % i, base=o, axis=d, n=5, mat=I_, thr=20); pc['vc'] = [mix(mix(C('#1d5cb4'), C('#6fc0f2'), min(1, k * 2)), C('#f4fcff'), max(0, k * 1.8 - 0.8)) for k in [max(0, min(1, (v - o).dot(d) / L)) for v in pc['v']]]
        if i < 8: a2 = a + 12.5; d2 = hd(a2); L2 = 0.1 + 0.3 * SH[min(i, 7 - i) + (0 if i < 4 else 0)][1]; crystalish(m, HB + d2 * (RH + 0.03), d2 + hn * 0.25 * (-1) ** i, L2, 0.04, 'ring', C('#1d5cb4'), ICE, ICEL, I_, 4)
    # cherry that comes up through the slush when she goes under
    KS = 0.04; sp = lambda a, r_: V((r_ * math.cos(a) * (0.3 + 0.05 * math.sin(3 * a)), -0.42 + r_ * math.sin(a) * (0.52 + 0.07 * math.sin(5 * a)), 0))
    with m.paintfn(lambda v, col: mix(C('#8c0a22'), C('#e8263e'), min(1, max(0, 0.5 + 0.5 * math.sin(v.x / KS * 24 + 3 * math.sin(v.y / KS * 5)))))): m.lathe([(1, 0.0), (0.9, 0.05), (0.5, 0.075), (0, 0.085)], CHER, 'spill', n=22, mat=S_, thr=180)
    pc = m.pieces[-1]; pc['v'] = [(sp(math.atan2(v.y, v.x), math.hypot(v.x, v.y)) + V((0, 0, v.z + 0.02 * math.sin(v.x * 16) * (math.hypot(v.x, v.y) < 0.95)))) * KS for v in pc['v']]
    m.dg = [((['ros'], (0.2, -0.56, 0.85)), dict(freq=1.2, damp=0.25, lim=30))]
    m.bone('chip', PK)
    for i in range(9): d = V((rnd.uniform(-1, 1), rnd.uniform(-1.2, -0.1), rnd.uniform(-0.6, 1))).normalized(); crystalish(m, PK + d * 0.05, d, 0.022 * rnd.uniform(0.6, 1.3), 0.007, 'chip', SLUSH, ICE, WHITE_, I_, 4)

    # ---- motion. The habit moves in surges and stops dead between them: it flows, then it freezes. The hem never leaves the slush
    D0 = V((0.02, 0.02, -1)); HRW = AR[-1][2]; HLW = AR[1][2]; NIL = 0.02; HEAD0 = m.bones['head'][0]; NC = len(CRS)
    def surge(t, k=2): x = t * k; i = math.floor(x); return (i + ease(min(1.0, (x - i) * 1.5))) / k
    def skirt(t, amp=1.0, back=0.0, turns=1, flare=0.0, crest=1.0):
        s = surge(t); out = {'pool': P(rot=(0, 0, 9 * sn(s) * min(1, amp)), s=(1 + 0.02 * sn(s, 0.2) + 0.1 * flare, 1 + 0.02 * sn(s, 0.2) + 0.1 * flare, 1 + 0.12 * sn(s * 2) * amp + 0.8 * flare))}
        for i, a in enumerate(ang):
            w = math.sin(math.tau * (s * turns - i / NS)); w2 = math.sin(math.tau * (s * turns - i / NS - 0.16)); c, d = math.cos(a), math.sin(a); k = amp * 4 * w + flare * 9; k2 = amp * 7 * w2 + flare * 14
            up = 0.62 * math.sin(rad(max(0, k))) + 0.45 * math.sin(rad(max(0, k + k2)))                                                             # what the outward swing lifts, the hem gets back in length
            out['sk%d' % i] = P(loc=(0, back * 0.05, 0), rot=(d * k + back * 7, -c * k, 0)); out['hm%d' % i] = P(loc=(c * 0.03 * w2 * amp, d * 0.03 * w2 * amp + back * 0.07, -0.55 * up), rot=(d * k2 + back * 9, -c * k2, 0), s=(1, 1, 1 + 0.05 * w2 * amp + 0.7 * up))
        for i in range(NC): out['cr%d' % i] = grow(crest * (1 + 0.09 * amp * sn(s, i / NC)))
        return out
    def grow(k): w = 1 + 0.25 * (k - 1); return P(s=(w, w, k))                # a wave grows up, hardly out: its feet stay inside the puddle
    def veils(t, amp=1.0, back=0.0): return {'veil%d' % i: R(amp * (1.5 + 2 * i) * sn(t, -0.17 * i) + back * (3 + 7 * i), 0, amp * 2 * sn(t, 0.3 - 0.15 * i)) for i in range(3)}
    def shards(fn): return {'sh%d' % i: P(loc=tuple(hd(SH[i][0]) * 0.12 * (k - 1)), s=max(0.05, k)) for i in range(9) for k in [fn(i)]}
    def crown(p, t=0.0, s=1.0, up=0.0, back=0.0, tilt=0.0, roll=0.0, f=0.75, k=1.0):
        """The halo stands by itself: upright, behind and above the skull wherever the head goes."""
        q = (_wm(m, p, 'head') @ (HC - HEAD0)).lerp(HC, 1 - f); return put(m, p, 'halo', (q.x, q.y + 0.64 + 0.1 * (s - 1) + back, q.z + 0.98 + 0.7 * (s - 1) + up + 0.03 * sn(t)), (tilt, roll, 0), k, s)
    def smoke(t, n=3, k=1.0):
        out = {}
        for i in range(n):
            u = (t + i / n) % 1.0; sc = max(NIL, k * (2 + 8 * u ** 0.7) * (1 - seg(u, 0.6, 1.0))); out['br%d' % i] = P(loc=(0.12 * math.sin(u * 6 + i), 0.1 * u, 0.25 + 0.95 * u), rot=(0, 0, 160 * u), s=sc)
        return out
    def hang(p, d1, d2=None, d3=None, st=0.0):                                # the chain by hand: where each length of it points in the world, and how far it is pulled out
        aim(m, p, 'ch1', d1); aim(m, p, 'ch2', d2 or d1, (0, 0, -LK * st)); aim(m, p, 'cen', d3 or d2 or d1, (0, 0, -LK * st)); p['ln1'] = P(s=(1, 1, 1 + st)); p['ln2'] = P(s=(1, 1, 1 + st)); return p
    small = {k: P(s=NIL) for k in ('arc', 'jet', 'chip', 'spill', 'open', 'tongue')}; TNG = lambda k: P(s=max(NIL, k / KT)) if k > 0.03 else P(s=NIL)
    def base(t, turn=1, **k):
        return merge(small, {'base': T(0.035 * sn(t), 0, 0), 'body': T(0, 0, 0.02 * sn(t * 2), 0, 1.6 * sn(t), 0), 'chest': P(rot=(4 + 1.5 * sn(t * 2), 1.5 * sn(t, 0.1), 3 * sn(t)), s=(1 + 0.012 * sn(t * 2),) * 3), 'neck': R(4 + 2 * sn(t * 2, 0.2), 0, 0), 'head': R(-16 + 2 * sn(t, 0.2), 9 * sn(t, 0.0), 7 * sn(t, 0.0)), 'jaw': R(4 + 4 * max(0, sn(t * 2)), 0, 0),
            'armL': R(2 * sn(t, 0.0), 0, 2 * sn(t)), 'foreL': R(3 * sn(t * 2, 0.0), 0, 0), 'cup': R(0, 3 * sn(t, 0.0), 0), 'armR': R(6 * sn(t, 0.0), 0, 5 * sn(t, 0.0)), 'foreR': R(6 * sn(t, 0.0), 0, 0), 'wingL': R(0, -4 * sn(t * 2), 0), 'wingR': R(0, 4 * sn(t * 2), 0), 'tipL': R(0, -5 * sn(t * 2, -0.15), 0), 'tipR': R(0, 5 * sn(t * 2, -0.15), 0),
            'pad': R(0, 0, 360 * turn * t), 'ring': spin(m, 'ring', hn, 5 * sn(t))}, smoke(t))
    sway = lambda t, ph=0.0, k=1.0, y=0.0: V((D0.x + 0.13 * k * sn(t, ph) - 0.13 * k * sn(0, ph) * (k == 0), D0.y + y + 0.11 * k * sn(t, ph - 0.1), -1))
    IDLE = lambda t: crown(hang(merge(base(t), skirt(t), veils(t), shards(lambda i: 1 + 0.06 * sn(t * 2, -abs(i - 4) * 0.09))), sway(t, -0.05), sway(t, -0.12), sway(t, -0.2)), t); m.clip('idle', 3.4, IDLE)
    REST = lambda: merge(base(0), skirt(0), veils(0)); H0 = (sway(0, -0.05), sway(0, -0.12), sway(0, -0.2))
    m.clip('move', 1.3, lambda t: crown(hang(merge(base(t), {'body': T(0, 0, 0.03 + 0.02 * sn(t * 2), 9, 2 * sn(t), 3 * sn(t)), 'neck': R(-3, 0, 0), 'head': R(-4, 0, 0), 'armR': R(10 * sn(t), 0, 0), 'wingL': R(0, 9, 0), 'wingR': R(0, -9, 0)}, skirt(t, 1.2, back=1.0), veils(t, 1.6, back=1.0)), *(sway(t, q, 1.8, y=0.2 + 0.06 * i) for i, q in enumerate((-0.05, -0.12, -0.2)))), t, back=0.05, tilt=-6))
    # draws the machine back over her shoulder, brings it round in a wide flat arc with the chain run out, holds it there, lets it swing home
    WU = {'base': T(0, 0.1, 0), 'body': T(0, 0, 0.02, -8, 0, -10), 'chest': R(-12, 0, -34), 'neck': R(4, 0, 18), 'head': R(-6, -8, 22), 'armL': R(16, -18, 0), 'wingL': R(0, -14, 0), 'wingR': R(0, 14, 0)}
    ST = {'base': T(0, -0.3, 0), 'body': T(0, -0.04, -0.02, 14, 0, 12), 'chest': R(16, 0, 34), 'neck': R(-6, 0, -14), 'head': R(-10, 6, -18), 'jaw': R(20, 0, 0), 'armL': R(-10, -34, 0), 'wingL': R(0, -10, 0), 'wingR': R(0, 10, 0), 'tipL': R(0, -10, 0), 'tipR': R(0, 10, 0)}
    HP = [(0, HRW), (0.18, (-0.98, 0.0, 2.2)), (0.34, (-0.98, 0.34, 2.36)), (0.44, (-1.1, -0.1, 2.25)), (0.53, (-0.46, -1.18, 1.86)), (0.59, (-0.28, -1.24, 1.8)), (0.8, (-0.6, -0.9, 2.0)), (1, HRW)]
    def path(i): return [(0, H0[i]), (0.14, (-0.2, 0.55, -0.8)), (0.27, (-0.4, 0.95, -0.05)), (0.35, (-0.5, 0.88, 0.14)), (0.42, (-0.92, 0.42, 0.14)), (0.475, (-0.98, -0.3, 0.0)), (0.53, (-0.2, -0.97, -0.24)), (0.59, (0.06, -0.95, -0.34)), (0.68, (0.16, -0.62, -0.8)), (0.79, (0.02, 0.24, -1)), (0.89, (0.02, -0.08, -1)), (1, H0[i])]
    def attack(t):
        hb = bump(t, 0.4, 0.54, 1); p = merge(REST(), seq(t, [(0, {}), (0.32, WU, 'o'), (0.37, WU), (0.53, ST, 'I'), (0.61, {**ST, 'body': T(0, -0.04, -0.03, 17, 0, 15)}, 'o'), (1, {})]), shards(lambda i: 1 + 0.3 * bump(t, 0.42 + 0.012 * abs(i - 4), 0.54, 1)), {k: v for k, v in skirt(0, 0, flare=0.5 * bump(t, 0.36, 0.55, 0.95), back=-0.7 * bump(t, 0.35, 0.55, 1.0)).items() if k[:2] in ('sk', 'hm', 'po')}, veils(0, 0, back=1.2 * bump(t, 0.35, 0.55, 1.0)))
        p['tongue'] = TNG(bump(t, 0.4, 0.55, 0.95)); arm_to(m, p, 'R', track(t, HP), (50 * bump(t, 0.35, 0.55, 0.9), 0, 20 * bump(t, 0.35, 0.55, 0.9)), seg(t, 0, 0.16) * (1 - seg(t, 0.78, 1)), pole=(-0.7, 0.5, -0.5)); lag = 0.9 * (1 - seg(t, 0.8, 0.98)) * seg(t, 0.02, 0.2)
        dd = [track(max(0, t - lag * q), path(i)) for i, q in enumerate((0, 0.012, 0.026))]; hang(p, *dd, st=0.5 * seg(t, 0.36, 0.5) * (1 - seg(t, 0.64, 0.84)))
        k = seg(t, 0.47, 0.52) * (1 - seg(t, 0.57, 0.66))
        if k > 0: h = _wm(m, p, 'handR').translation; d = dd[2]; put(m, p, 'arc', (h.x, h.y, h.z - 0.12 - 0.4 * seg(t, 0.57, 0.66)), (14, 0, math.degrees(math.atan2(d.x, -d.y)) + 4), 1.0, max(NIL, (0.55 + 0.45 * k) * 1.42 / KA if k > 0.02 else NIL))
        return crown(p, 0, 1 + 0.12 * hb, up=0.06 * hb, back=0.12 * hb, tilt=-6 * hb)
    m.clip('attack', 0.86, attack, False)
    def hit(t):
        q = bump(t, 0, 0.22, 1); f = q * math.cos(t * 7); d = lambda j: V((D0.x - 0.42 * bump(t, 0.02 + 0.05 * j, 0.36 + 0.06 * j, 0.96) , D0.y + 0.06 * q, -1)) + (H0[j] - D0) * (1 - q)
        p = merge(REST(), {'base': T(0, 0.08 * q, 0), 'body': T(0, 0.04 * q, 0, -8 * q, 3 * q, 6 * q), 'chest': R(-12 * q, 0, 10 * q), 'neck': R(-6 * q, 0, 0), 'head': R(-10 * q, 16 * f, 14 * f), 'jaw': R(24 * q, 0, 0), 'armL': R(-12 * q, -22 * q, 0), 'cup': R(-16 * q, 12 * q, 0), 'armR': R(4 * q, 10 * q, 0), 'wingL': R(0, -26 * f, 0), 'wingR': R(0, 26 * f, 0), 'tipL': R(0, -24 * bump(t, 0.06, 0.34, 1), 0), 'tipR': R(0, 24 * bump(t, 0.06, 0.34, 1), 0)}, veils(0, 0, back=0.5 * q), shards(lambda i: 1 + 0.22 * bump(t, 0.03 * (i % 3), 0.25, 0.9)))
        if 0 < t < 1: put(m, p, 'chip', (0, -0.25 - 0.2 * t, 1.75 - 0.5 * t * t), (30 * t, 0, 50 * t), 1.0, (5 + 11 * t ** 0.6) * (1 - seg(t, 0.55, 1)) + NIL)
        return crown(hang(p, d(0), d(1), d(2)), 0, back=0.12 * q, tilt=-10 * q, roll=8 * f)
    m.clip('hit', 0.38, hit, False)
    # one spell, three beats: she gathers it in, folded over the cup, and everything round her sinks; she throws it, and the slush
    # stands up in turn from the front to the back; she holds, and comes back to where she began
    GA = {'body': T(0, 0.06, -0.12, 10, 0, -10), 'chest': R(16, 0, -14), 'neck': R(8, 0, 6), 'head': R(-10, 0, 12), 'jaw': R(-4, 0, 0), 'wingL': R(0, 18, 0), 'wingR': R(0, -18, 0), 'tipL': R(0, 14, 0), 'tipR': R(0, -14, 0)}
    RL = {'base': T(0, -0.12, 0), 'body': T(0, -0.1, 0.1, 5, 0, 14), 'chest': R(-4, 0, 16), 'neck': R(-2, 0, -10), 'head': R(-4, 0, -14), 'jaw': R(28, 0, 0), 'wingL': R(0, -20, 0), 'wingR': R(0, 20, 0), 'tipL': R(0, -20, 0), 'tipR': R(0, 20, 0)}
    CUPP = [(0, (0.52, -0.62, 1.98)), (0.18, (0.3, -0.52, 1.8)), (0.35, (0.16, -0.44, 1.7)), (0.44, (0.4, -0.5, 1.75)), (0.56, (0.55, -1.02, 2.42)), (0.66, (0.56, -1.04, 2.5)), (0.78, (0.56, -0.96, 2.4)), (1, (0.52, -0.62, 1.98))]
    def pray(t):
        ga = seg(t, 0, 0.3) * (1 - seg(t, 0.4, 0.5)); rl = seg(t, 0.44, 0.57) * (1 - seg(t, 0.76, 1)); p = merge(base(0), {'pad': R(0, 0, 720 * t)}, seq(t, [(0, {}), (0.3, GA), (0.4, {**GA, 'body': T(0, 0.08, -0.14, 12, 0, -14)}), (0.56, RL, 'I'), (0.74, {**RL, 'body': T(0, -0.1, 0.07, 6, 0, 12)}, 'o'), (1, {})]), skirt(t, 0.7, flare=0.4 * rl), veils(t, 0.8, back=0.9 * rl), shards(lambda i: 1 - 0.35 * ga + 0.35 * rl * (1 + 0.3 * sn(t * 4, -abs(i - 4) * 0.12))))
        p.update(smoke(t, k=1.2))
        for i in range(NC): a = 0.46 + 0.05 * (0, 0.4, 1.4, 1.8, 3)[i]; u = seg(t, a, a + 0.05); p['cr%d' % i] = grow((1 - 0.55 * ga * (1 - u)) * (1 + u * (0.62 + 0.35 * bump(t, a + 0.02, a + 0.06, a + 0.16)) * (1 - seg(t, 0.8, 1))))
        cr = track(t, [(0, (4, 0, 0)), (0.35, (-14, 0, 0)), (0.44, (-24, 0, 0)), (0.56, (66, 0, 0)), (0.72, (74, 0, 0)), (1, (4, 0, 0))]); arm_to(m, p, 'L', track(t, CUPP), tuple(cr), pole=(0.8, 0.5, -0.7))
        arm_to(m, p, 'R', track(t, [(0, (-0.72, -0.5, 2.1)), (0.35, (-0.62, -0.42, 2.0)), (0.56, (-1.0, 0.0, 2.36)), (0.74, (-1.0, -0.02, 2.34)), (1, (-0.72, -0.5, 2.1))]), (0, 0, 0), pole=(-0.7, 0.3, -0.8))
        if 0.46 < t < 0.86:
            lip = _wm(m, p, 'cup') @ V((0, -0.05, 0.42)); g_ = seg(t, 0.47, 0.58); f_ = seg(t, 0.66, 0.84); q = Vector((JL.x, JL.y, (0.03 - lip.z))) * f_; sz = (lip.z - 0.03) / -JL.z; k = g_ * (1 - f_)
            put(m, p, 'jet', tuple(lip + q), (0, 0, 0), 1.0, tuple(max(NIL, x * k / KP) for x in (1, 1, sz)))
        return crown(hang(p, *(V((-0.04 - 0.35 * bump(t, 0.46 + x, 0.58 + x, 0.9 + x * 0.5), 0.05 + 0.3 * bump(t, 0.46 + x, 0.6 + x, 0.95), -1)) for x in (0, 0.02, 0.04))), 0, 1 - 0.08 * ga + 0.16 * rl, tilt=-5 * rl, f=0.6)
    m.clip('cast', 1.6, pray)
    # she stops pretending: bent at you, the starch up in a wide V, the crown blown up behind it with every shard out, the slush standing in spikes, the machine whirling at her side
    def rage(t):
        q = sn(t * 12); w = lambda x: V((0.62 * math.cos(math.tau * (3 * t - x)), 0.62 * math.sin(math.tau * (3 * t - x)), -0.8)); fl = sn(t * 4)
        p = merge(base(0), {'base': T(0.03 * sn(t * 2), 0, 0), 'body': T(0, -0.04, 0.02, 12, 2 * sn(t * 2), 0), 'chest': R(12 + 2 * sn(t * 2, 0.1), 0, 5 * sn(t)), 'neck': R(2, 0, 0), 'head': R(-20 + 1.5 * q, 5 * q, 8 * sn(t * 2)), 'jaw': R(26 + 5 * sn(t * 6), 0, 0), 'wingL': R(0, -20 - 3 * fl, 0), 'wingR': R(0, 20 + 3 * fl, 0), 'tipL': R(0, -44 - 4 * sn(t * 4, -0.12), 0), 'tipR': R(0, 44 + 4 * sn(t * 4, -0.12), 0), 'pad': R(0, 0, 1080 * t)}, skirt(t, 1.5, flare=0.45, turns=2, crest=1.5), veils(t, 1.5, back=1.0), shards(lambda i: 1.38 + 0.16 * sn(t * 4, -abs(i - 4) * 0.14)))
        p.update(smoke(t, k=1.0)); p['tongue'] = TNG(1.0); p['ring'] = spin(m, 'ring', hn, 7 * sn(t * 2)); p['seam'] = P(s=1 + 0.02 * q)
        arm_to(m, p, 'L', (0.98, -0.62, 2.0 + 0.05 * q), (-20, 16, -14), pole=(0.8, 0.4, -0.6)); arm_to(m, p, 'R', (-1.12, -0.5, 2.16 + 0.04 * sn(t * 3)), (0, 0, 0), pole=(-0.6, 0.6, -0.5))
        return crown(hang(p, w(0), w(0.04), w(0.09), st=0.12), t * 2, 1.3, back=0.12, up=-0.1, f=0.9)
    m.clip('rage', 2.2, rage)
    # she melts: straight down through her own puddle, which widens to take her. The veil and the starch are left lying on it, one open hand,
    # the cup, a slick of cherry. The crown falls over backwards and loses three shards. The machine hits the floor and rolls
    def death(t):
        k = seg(t, 0.14, 0.78); k = k * 0.35 + 0.65 * k * k; j = bump(t, 0.0, 0.1, 0.24); e = seg(t, 0.35, 0.68); lie = seg(t, 0.5, 0.86); L_ = 2.86
        p = {'base': P(loc=(0.03 * sn(t * 3) * (1 - k), 0.05 * j + 0.1 * k, 0.03 * j - L_ * k), rot=(-5 * j, 5 * sn(t * 1.6) * k * (1 - k) * 2, 0)), 'chest': R(-10 * j + 6 * k, 0, 6 * sn(t * 3) * k * (1 - k)), 'neck': R(6 * k, 0, 0), 'head': R(-16 - 16 * j + 6 * k, 8 * sn(t * 3) * (1 - k) + 9 * lie, 0), 'jaw': R(26 * j + 18 * k * (1 - lie), 0, 0),
             'armL': R(-30 * j, -20 * j, 0), 'wingL': R(0, -20 * j + 13 * lie, 0), 'wingR': R(0, 20 * j - 7 * lie, 0), 'tipL': R(0, 24 * lie, 0), 'tipR': R(0, -18 * lie, 0), 'eyes': P(s=max(0.03, 1 - e)), 'seam': P(s=1),
             'pool': P(rot=(0, 0, 9 * sn(t * 0.5)), s=(1 + 0.34 * k, 1 + 0.34 * k, 1 + 0.5 * bump(t, 0.3, 0.6, 0.95) + 0.25 * k))}
        p.update({a: list(v) for a, v in small.items()})
        for i, a in enumerate(ang):
            c, d = math.cos(a), math.sin(a); q = bump(t, 0.12, 0.45, 0.9); p['sk%d' % i] = P(rot=(d * 16 * q, -c * 16 * q, 0)); p['hm%d' % i] = P(rot=(d * 14 * q, -c * 14 * q, 0))
        for i in range(NC): a0 = rad(CRS[i][0]); p['cr%d' % i] = P(loc=(0.22 * k * math.cos(a0), 0.22 * k * math.sin(a0), 0), s=(1, 1, max(0.05, 1 - 0.72 * seg(t, 0.2 + 0.05 * i, 0.7 + 0.04 * i))))
        for i in range(3): p['br%d' % i] = P(s=NIL)
        p['veil0'] = R(6 * k, 0, 0); p['veil1'] = R(24 * k + 34 * lie, 0, 5 * lie); p['veil2'] = R(20 * k + 14 * lie, 0, 7 * lie)
        if k > 0.02: s = max(NIL, seg(t, 0.42, 0.85) * 1.18 / KS); p['spill'] = P(loc=(0.1, -0.12, 0.1 * seg(t, 0.4, 0.6)), rot=(0, 0, 16), s=(s, s, s))
        # the crown, by itself
        u = max(0.0, min(1.0, (t - 0.22) / 0.4)); ub = max(0.0, math.sin(min(1.0, max(0.0, (t - 0.62) / 0.14)) * math.pi)); put(m, p, 'halo', (HB.x + 0.12 * u, HB.y + 1.05 * seg(t, 0.12, 0.6), HB.z + 0.05 * j + (0.16 - HB.z) * u * u + 0.07 * ub), (-69 * seg(t, 0.32, 0.62) + 7 * ub, 4 * u, 14 * u), 1.0, 1.0); p['ring'] = R(0, 0, 0)
        p['seam'] = P(s=(1, 1, 1)) if e <= 0 else P(s=max(0.02, 1 - e))
        for i, (o, tw) in {1: ((-0.5, 0.18), 50), 5: ((0.62, 0.34), -70), 7: ((0.5, -0.24), 95)}.items(): v = seg(t, 0.6, 0.84); p['sh%d' % i] = P(loc=tuple(F @ V((o[0] * v, o[1] * v, 0.0)) + hn * (0.22 * math.sin(math.pi * v) - 0.02 * v)), rot=_eul(Matrix.Rotation(rad(tw * v), 3, hn)))
        p['foreR'] = p.get('foreR') or P()
        # the hand that let go lies open on the slush, the cup bobs beside her
        opn = seg(t, 0.28, 0.36); p['fist'] = P(s=max(NIL, 1 - opn)); p['open'] = P(s=max(NIL, opn / KO))
        hz = track(t, [(0, HRW), (0.12, (-1.05, -0.2, 2.4)), (0.3, (-1.1, -0.4, 2.1)), (0.55, (-0.95, -0.5, 1.0)), (0.78, (-0.66, -0.58, 0.2)), (1, (-0.66, -0.58, 0.17))]); arm_to(m, p, 'R', tuple(hz), (-20 * j + 8 * lie, -6 * lie, 24 * lie), seg(t, 0.0, 0.1), pole=(-0.6, 0.3, 0.8))
        fk_ = seg(t, 0.36, 0.48)
        if fk_ > 0: put(m, p, 'foreR', tuple(track(t, [(0.36, (-0.72, -0.1, 1.6)), (0.5, (-0.78, -0.12, 1.05)), (0.6, (-0.8, -0.16, 0.55)), (0.72, (-0.72, -0.3, 0.17)), (1, (-0.62, -0.38, 0.16))])), (4 + 18 * lie, 0, -30 + 14 * lie), fk_, 1.0); p['handR'] = R(-14 * lie, 10 * lie, 0)      # what holds it up is under the slush by now
        cz = track(t, [(0, (0.44, -0.72, 1.64)), (0.2, (0.6, -0.8, 1.75)), (0.42, (0.78, -0.86, 0.3)), (0.5, (0.8, -0.86, 0.42)), (0.6, (0.84, -0.84, 0.17)), (1, (0.86, -0.8, 0.17))]); put(m, p, 'cup', tuple(cz), (0, 78 * seg(t, 0.2, 0.6) + 4 * sn(t * 2) * lie, -35 * seg(t, 0.2, 0.7)), seg(t, 0.02, 0.18), 1.0)
        hang(p, V((-0.1 * j, 0, -1))); u = max(0.0, min(1.0, (t - 0.3) / 0.14)); v = seg(t, 0.44, 0.86)                       # let go at 0.3, lands at 0.44, tips over and rolls to rest
        if u > 0:
            h = _wm(m, p, 'ch1').translation; bz = max(0.0, math.sin(min(1.0, max(0.0, (t - 0.44) / 0.12)) * math.pi)) * 0.12; lie2 = seg(t, 0.44, 0.58)
            put(m, p, 'ch1', (h.x + (-1.15 - h.x) * u - 0.45 * v, h.y + (-0.82 - h.y) * u - 0.1 * v, (h.z + (1.62 - h.z) * u * u) * (1 - lie2) + 0.32 * lie2 + bz), (0, 86 * lie2, 0), 1.0); p['ch2'] = P(); p['cen'] = R(0, 0, -200 * v)
        return p
    m.clip('death', 1.9, death, False)
