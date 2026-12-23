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
    kd.balance(); repl = {}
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
            ac = js['accessors'][pr['attributes']['COLOR_0']]; repl[ac['bufferView']] = out.tobytes(); ac.update(componentType=5126, type='VEC4'); ac.pop('normalized', None); ac.pop('byteOffset', None)
    nb = bytearray()
    for i, bv in enumerate(js['bufferViews']):                                  # packed again, with the new colours where the old ones were
        o = bv.get('byteOffset', 0); d = repl.get(i, bytes(binb[o:o + bv['byteLength']]))
        while len(nb) % 4: nb.append(0)
        bv.update(byteOffset=len(nb), byteLength=len(d)); nb += d
    while len(nb) % 4: nb.append(0)
    binb = nb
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
    if os.environ.get('TALLY'):                                                # where the triangles of the loose pieces go
        tl = {}
        for q in m.pieces:
            if not q['fuse']: tl[q['bone']] = tl.get(q['bone'], 0) + sum(len(f) - 2 for f in q['f'])
        print('MON tally', sorted(tl.items(), key=lambda x: -x[1]))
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


def puff(m, bone, at, r, seed, col, a, glow=None, shards=0, n=4, gain=2.2):
    """Breath: overlapping balls, each inside a thinner one, so the edge is soft; splinters fly in it. Made small at `at`, a clip blows the bone up."""
    rnd = random.Random(seed); at = V(at)
    for i in range(n):
        o = V([rnd.uniform(-1, 1) for _ in range(3)]) * r * 0.62; q = r * rnd.uniform(0.42, 0.72)
        for k, f in ((0.45, 1.0), (0.75, 0.72)): clear(m, m.ball(at + o, q * f, col, bone, mat=GLASS, sub=1), a * k, gain)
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


def shut(m, k):
    """Give the strands laid last (scatter: k = 7 points each, locks: 10) a back, so no side of them is a hole."""
    def run(skins):
        pc = m.pieces[-1]
        for o in range(0, len(pc['v']), k):
            for q in ([[o, o + 2, o + 5, o + 3], [o + 3, o + 5, o + 6]] if k == 7 else [[o, o + 2, o + 5, o + 3], [o + 3, o + 5, o + 8, o + 6], [o + 6, o + 8, o + 9]]):
                a, b_, c_ = (pc['v'][i] for i in q[:3])
                if (b_ - a).cross(c_ - a).dot(pc['v'][o + 1] - pc['v'][o]) > 0: q.reverse()
                pc['f'].append(q)
    m.later(run)


def mane(m, group, L_, cols, mat='srfw_fur', ice='srfw_ice', seed=3):
    """The locks of a mane, one by one: L_ = [(root point, flow, length, width, bone or (bone, bone of the hanging end), tips, ice)].
    A lock leaves the hide as one bowed tuft and splits into 3, 2 or 1 tips of uneven length that fan out, curl and twist, so no edge of
    it is straight. Every tip has a raised middle. cols = root, body, frost, underside: dark at the root, frost only along the
    raised middle and on the last fifth."""
    def run(skins):
        sk = skins[group]; rnd = random.Random(seed); fur = dict(v=[], f=[], w=[], vc=[], vn=[]); ic = dict(v=[], f=[], w=[], vc=[], vn=[])
        for root, flow, L, W, bone, tips, hard in L_:
            p, n, _, _ = sk.near(V(root)); f = V(flow); f = (f - n * f.dot(n)).normalized(); path = [(p - n * 0.05, n)]; st_ = L / 5
            for i in range(5):                                                 # down the hide while it slopes, then straight on into the air
                g = (f + V((0, 0, -0.16 * i))).normalized(); q = path[-1][0] + g * st_; hit, hn, _, _ = sk.near(q)
                if (q - hit).dot(hn) < 0.05 + 0.1 * W and hn.z > -0.25: q = hit + hn * (0.05 + 0.1 * W + 0.07 * L * i / 5); n = hn
                f = (q - path[-1][0]).normalized(); path.append((q, (n - f * n.dot(f)).normalized()))
            def at(u): x = min(4.999, max(0, u) * 5); i = int(x); a, b_ = path[i], path[i + 1]; return a[0].lerp(b_[0], x - i) + (b_[0] - a[0]) * max(0, u - 1) * 5, a[1].lerp(b_[1], x - i).normalized()
            def ax(u): c, nn = at(u); t_ = (at(u + 0.04)[0] - at(u - 0.04 if u > 0.04 else 0)[0]).normalized(); return c, t_.cross(nn).normalized(), nn, t_
            big = tips == 3; sg = rnd.choice((-1, 1)); lk = rnd.uniform(0.86, 1.1)
            # (where it starts across the lock, where its tip goes, how long, how wide, how far it rides up over its neighbours)
            T_ = {3: ((-0.44, -0.8, 0.76, 0.86, 0.0), (0.46, 0.86, 0.6, 0.78, 0.015), (0.04, 0.2, 1.06, 0.98, 0.06)), 2: ((0.34, 0.8, 0.7, 0.9, 0.0), (-0.14, -0.26, 1.04, 1.08, 0.045)), 1: ((0.0, 0.4, 1.0, 1.25, 0.0),)}[tips]
            for ti, (s0, s1, u1, w, up_) in enumerate(T_):
                last = ti == len(T_) - 1; u1 *= rnd.uniform(0.9, 1.1); s1 = sg * (s1 + rnd.uniform(-0.22, 0.22)); s0 *= sg; curl = rnd.uniform(-0.5, 0.5); tw = rnd.uniform(-0.75, 0.75); sh = lk * rnd.uniform(0.92, 1.08); u0 = 0.0 if last else rnd.uniform(0.02, 0.12)
                US = (0.0, 0.3, 0.58, 0.82, 1.0) if big else (0.0, 0.36, 0.72, 1.0); PR = (0.7, 1.0, 0.9, 0.5, 0) if big else (0.7, 1.0, 0.66, 0); o = len(fur['v']); rd = rnd.uniform(-0.22, 0.22)
                RING = ((-1.0, 0.0), (-0.55, 0.62), (rd, 1.0), (0.6, 0.55), (1.0, 0.0)) if big or tips == 2 else ((-1.0, 0.0), (rd, 1.0), (1.0, 0.0))
                for j, k in enumerate(US):
                    u = u0 + (u1 - u0) * k; c, sd, nn, t_ = ax(u); x = W * (s0 + (s1 - s0) * k ** 1.25 + curl * k * k * (1 - k) * 2.2)
                    a = tw * k * k; e1 = sd * math.cos(a) + nn * math.sin(a); e2 = nn * math.cos(a) - sd * math.sin(a); c = c + sd * x + nn * (up_ * (1 - 0.3 * k) + 0.03 * L * math.sin(math.pi * k) - 0.3 * x * x / W); hw = 0.5 * w * W * PR[j]; th = hw * (0.5 if j else 0.35)
                    wt = {bone[0]: 1 - seg(u, 0.3, 0.8), bone[1]: seg(u, 0.3, 0.8)} if isinstance(bone, tuple) else {bone: 1.0}
                    if j == len(US) - 1:
                        fur['v'].append(c); fur['vc'].append(tuple(min(1, q * sh) for q in cols[2])); fur['vn'].append((e2 + t_ * 0.3).normalized()); fur['w'].append(wt)
                        if hard and last:                                      # the water that ran down it and froze: out of the fur, never a cap over it
                            c0, _, _, _ = ax(u - 0.3 * u1); d = (c - c0).normalized(); r_ = 0.2 * w * W; b0 = c - d * 0.16 * L; oi = len(ic['v']); LI = L * rnd.uniform(0.2, 0.3)
                            for kk, (rr, zz) in enumerate(((0.9, 0.0), (1.0, 0.3), (0.55, 0.72))):
                                for q in range(5): aa = math.tau * q / 5; e = e1 * math.cos(aa) + e2 * math.sin(aa); ic['v'].append(b0 + d * (0.16 * L + LI) * zz + e * r_ * rr); ic['vn'].append(e); ic['vc'].append((C('#dcebf6'), C('#86bfe8'), C('#a9dcf8'))[kk]); ic['w'].append(wt)
                            ic['v'].append(b0 + d * (0.16 * L + LI)); ic['vn'].append(d); ic['vc'].append(C('#f2fcff')); ic['w'].append(wt)
                            for kk in range(2):
                                for q in range(5): ic['f'].append([oi + 5 * kk + q, oi + 5 * kk + (q + 1) % 5, oi + 5 * kk + 5 + (q + 1) % 5, oi + 5 * kk + 5 + q])
                            for q in range(5): ic['f'].append([oi + 10 + q, oi + 10 + (q + 1) % 5, oi + 15])
                        continue
                    for xa, ya in RING:
                        fur['v'].append(c + e1 * hw * xa + e2 * th * ya); mid = ya >= 0.99; col = mix(cols[0], cols[1], seg(k, 0.02, 0.42)); col = mix(col, cols[3], 0.9 * (ya < 0.01) * (1 - 0.7 * seg(k, 0.5, 0.9))); col = mix(col, cols[2], max(seg(k, 0.52, 0.86), 0.7 * mid * seg(k, 0.12, 0.45)))
                        fur['vc'].append(tuple(min(1, q * sh) for q in col)); fur['vn'].append((e1 * xa * 0.95 + e2 * (0.35 + 0.8 * ya)).normalized()); fur['w'].append(wt)
                nr = len(RING)
                for j in range(len(US) - 1):
                    tip = j == len(US) - 2
                    for a in range(nr): i0, i1 = o + nr * j + a, o + nr * j + (a + 1) % nr; fur['f'].append([i0, i1, o + nr * (j + 1)] if tip else [i0, i1, i1 + nr, i0 + nr])
                # which way round: the face over the ridge must look along the lock's own up
                fa = [q for q in fur['f'] if q[0] >= o]; i0, i1, i2 = fa[nr // 2][:3]; v_ = fur['v']
                if (v_[i1] - v_[i0]).cross(v_[i2] - v_[i0]).dot(fur['vn'][o + nr // 2]) < 0:
                    for q in fa: q.reverse()
        for d, mt in ((fur, mat), (ic, ice)):
            if d is ic:
                for fc in d['f']:
                    a, b_, c_ = (d['v'][i] for i in fc[:3])
                    if (b_ - a).cross(c_ - a).dot(sum((d['vn'][i] for i in fc), Vector())) < 0: fc.reverse()
            if d['f']: pc = dict(v=d['v'], f=d['f'], col=cols[1], bone='root', mat=mt, fuse=None, thr=180, tint=m.tint, aok=m.aok * 0.4, w=d['w'], vc=d['vc'], vn=d['vn']); m.pieces.append(pc); m.late.append(pc)
    m.later(run)


def sweep(m, pts, us, n, rad_, col, bone, mat, thr=60, caps=None):
    """A horn that is modelled, not extruded: rad_(u, a) is its radius at every length and angle, col(u, a) its paint. a = 0 looks at -Y.
    Returns surf(u, a, lift) for whatever is laid on it."""
    P_ = [V(p) for p in pts]; N_ = len(P_) - 1
    def cen(u):
        x = min(N_ - 1e-6, max(0, u) * N_); i = int(x); t = x - i; p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(N_, i + 2)]
        return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
    def surf(u, a, lift=0.0): t_ = (cen(min(1, u + 0.02)) - cen(max(0, u - 0.02))).normalized(); s_ = t_.cross(V((0, -1, 0.001))).normalized(); f = s_.cross(t_).normalized(); f = f if f.y < 0 else -f; return cen(u) + (f * math.cos(a) + s_ * math.sin(a)) * (rad_(u, a) + lift)
    v_, f_, vc = [], [], []; A = [math.tau * i / n for i in range(n)]
    for u in us:
        for a in A: uu = u(a) if callable(u) else u; v_.append(surf(uu, a)); vc.append(col(uu, a))
    for j in range(len(us) - 1):
        for i in range(n): f_.append([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i])
    for j, c in caps or ():
        j %= len(us); v_.append(sum(v_[j * n:j * n + n], Vector()) / n); vc.append(c); k = len(v_) - 1; f_ += [[j * n + i, j * n + (i + 1) % n, k][::1 if j else -1] for i in range(n)]
    a, b_, c_ = (v_[i] for i in f_[0][:3])
    if (b_ - a).cross(c_ - a).dot(v_[0] - cen(us[0](0) if callable(us[0]) else us[0])) < 0: f_ = [q[::-1] for q in f_]
    m.pieces.append(dict(v=v_, f=f_, col=vc[0], bone=bone, mat=mat, fuse=None, thr=thr, tint=m.tint, aok=m.aok, vc=vc)); return surf


def crack(m, surf, line, w, dark_, lip, bone, mat):
    """A crack along [(u, a)] on a sweep: a dark ribbon that thins out, and beside it the edge that catches the light."""
    L_ = [(surf(u, a, 0.0025), surf(u, a + 0.05, 0.0025) - surf(u, a - 0.05, 0.0025)) for u, a in line]; n = len(L_)
    for off, ww, lift, c in ((0.0, 1.0, 0.0, dark_), (0.95, 0.75, 0.002, lip)):
        v_ = []; f_ = []
        for i, (p, s_) in enumerate(L_):
            s_ = s_.normalized(); k = w * (1 - i / (n - 1)) ** 0.7 + 0.0008; o = (p - surf(line[i][0], line[i][1], -0.05)).normalized()
            for e in (-1, 1): v_.append(p + s_ * k * (off * 1.4 + e * 0.5 * ww) + o * lift)
        for i in range(n - 1): f_.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
        a, b_, c_ = (v_[i] for i in f_[0][:3]); o = surf(*line[0]) - surf(line[0][0], line[0][1], -0.05)
        if (b_ - a).cross(c_ - a).dot(o) < 0: f_ = [q[::-1] for q in f_]
        m.pieces.append(dict(v=v_, f=f_, col=c, bone=bone, mat=mat, fuse=None, thr=180, tint=m.tint, aok=0.0))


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
    b(m); m.seethru = {GLASS: 0.34}; m.sinks = ('ring', 'cn0', 'cn1', *('br%d' % i for i in range(6)), *('sp%d' % i for i in range(9)))
    # three values and one warm hue: slate hide, near black below; pale frosted mane and crest; the ice is the only saturated blue. Mauve skin marks the face
    HIDE = C('#687087'); HIDED = C('#2a3040'); BELLY = C('#5a5060'); PAD = C('#b27f8c'); PADD = C('#8d5f70'); GUM = C('#a03a58'); MOUTH = C('#1c0c18')
    ICE = C('#4fb4ea'); ICED = C('#1c4c92'); ICEL = C('#d8f4ff'); SNOW = C('#f3f6f8'); SNOWD = C('#a9b8c4'); FROST = C('#aab3bd'); GLOW = C('#58dcff')
    m.keep_col(PAD, SNOW, ICE); m.alias = {'srfw_wax': 'srfw_skin'}; m.wsmooth = 46; m.cavity = 0.55; m.hue = 0.04; m.noise = 0.12; m.ao = 0.46; m.cool = 0.06
    H_ = 'srfw_fur'; I_ = 'srfw_ice'; S_ = 'srfw_snow'; W_ = 'srfw_wax'
    def far(P_, q):                                                             # how far each point lies from a line of points
        d = np.full(len(P_), 9.0)
        for a, b__ in zip(q, q[1:]): a, b__ = np.array(V(a)), np.array(V(b__)); ab = b__ - a; t = np.clip(((P_ - a) @ ab) / (ab @ ab), 0, 1); d = np.minimum(d, np.linalg.norm(P_ - (a + np.outer(t, ab)), axis=1))
        return d
    # ---- bones
    FW = V((0, -0.2, 0.02)); HD = V((0, -1.42, 1.36)) + FW                     # the head stands well out in front of the mane
    m.bone('body', (0, 0.85, 0.86)); m.bone('chest', (0, 0.12, 1.12), 'body'); m.bone('neck', (0, -0.78, 1.36), 'chest'); m.bone('head', V((0, -1.12, 1.36)) + FW, 'neck'); m.bone('jaw', V((0, -1.2, 1.14)) + FW, 'head')
    EY = {sx: HD + V((sx * 0.245, -0.4, 0.19)) for sx in (1, -1)}; m.bone('eyes', HD + V((0, -0.3, 0.19)), 'head'); m.bone('lidL', EY[1], 'head'); m.bone('lidR', EY[-1], 'head'); m.bone('browL', HD + V((0.24, -0.36, 0.33)), 'head'); m.bone('browR', HD + V((-0.24, -0.36, 0.33)), 'head'); m.bone('throat', V((0, -1.42, 1.08)) + FW, 'head'); m.bone('tusk', HD + V((0.45, -0.62, -0.55)), 'head')
    m.bone('tail', (0, 1.52, 0.6), 'body'); m.bone('fluke', (0, 1.9, 0.36), 'tail'); m.bone('slB', (0.02, 0.4, 1.8), 'chest'); m.bone('slB2', (0.02, 0.4, 1.8), 'chest'); m.bone('cart', (0.05, 0.02, 2.3), 'slB')
    m.bone('belly', (0, 0.1, 1.0), 'chest'); m.bone('ruff', (0, -0.4, 1.3), 'chest'); m.bone('ruffn', (0, -0.9, 1.3), 'neck')           # what hangs and lags
    m.bone('ruffL', (0.55, -0.35, 1.7), 'ruff'); m.bone('ruffR', (-0.55, -0.35, 1.7), 'ruff'); m.bone('rtL', (0.92, -0.36, 1.36), 'ruffL'); m.bone('rtR', (-0.92, -0.36, 1.36), 'ruffR')      # each side's great locks, and their hanging ends
    m.bone('tong', V((0, -1.32, 0.99)) + FW, 'jaw')
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('wh' + s_, HD + V((sx * 0.24, -0.6, -0.07)), 'head')      # whiskers
    m.bone('bibg', (0, -0.86, 1.3), 'chest')                                    # the light of the throat on his chest
    MT = V((0, -1.5, 1.1)) + FW; BD = V((0, -1, -0.5)).normalized()           # the mouth, and the way it breathes
    for k in range(6): m.bone('br%d' % k, MT, 'head')
    for k in range(2): m.bone('cn%d' % k, MT, 'head')
    pts = {}
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        for f, hp, kn, an in (('F', (0.66, -0.42, 1.16), (0.98, -0.16, 0.68), (0.95, -0.5, 0.2)), ('H', (0.46, 0.94, 0.9), (0.84, 0.5, 0.6), (0.78, 1.2, 0.27))):
            q = lambda p: V((sx * p[0], p[1], p[2])); nm = f + s_; m.bone('leg' + nm, q(hp), 'chest' if f == 'F' else 'body'); m.bone('shin' + nm, q(kn), 'leg' + nm); m.bone('foot' + nm, q(an), 'shin' + nm); m.bone('cl' + nm, q((an[0] + 0.02, an[1] - (0.46 if f == 'F' else 0.62), 0.13)), 'foot' + nm); pts[nm] = (q(hp), q(kn), q(an), sx)
    m.sole = (0.34, 0.12)
    # ---- the hide: a wedge. The hump over the shoulders is the highest and heaviest thing on him, the back falls away to low hips
    g = m.group('hide', voxel=0.034, tris=6000, smooth=5)
    m.ell((0, -0.36, 1.46), (0.92, 0.7, 0.84), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.24, 1.24), (0.77, 0.8, 0.62), HIDE, 'chest', fuse=g, mat=H_); m.ell((0, 0.94, 0.94), (0.58, 0.64, 0.46), HIDE, 'body', fuse=g, mat=H_)
    m.ell((0, 1.36, 0.66), (0.34, 0.4, 0.32), HIDE, 'body', fuse=g, mat=H_); m.ell((0, -0.16, 0.8), (0.6, 0.66, 0.42), HIDE, 'belly', fuse=g, mat=H_)
    m.ell((0, -0.88, 1.36), (0.58, 0.44, 0.54), HIDE, 'neck', fuse=g, mat=H_); m.ell((0, -0.9, 1.04), (0.44, 0.4, 0.34), HIDE, 'neck', fuse=g, mat=H_); m.tube([(0, -0.9, 1.34), (0, -1.45, 1.36)], [0.46, 0.38], HIDE, 'neck', fuse=g, mat=H_, n=14)
    ROLL = [[(0.6, -0.2, 1.0), (0.72, 0.02, 0.8), (0.68, 0.26, 0.73), (0.46, 0.52, 0.78)]]      # one roll of blubber, sagging along the bottom of the flank; it dies out before the thigh
    side = lambda q, sx: [(sx * x, y, z) for x, y, z in q]
    for sx in (1, -1): m.tube(side(ROLL[0], sx), [0.14, 0.25, 0.23, 0.08], HIDE, 'belly', fuse=g, mat=H_, n=12)
    for nm in QUAD:
        hp, kn, an, sx = pts[nm]; F_ = nm[0] == 'F'; k = 1.0 if F_ else 0.8; O = V((sx * 0.02, 0, 0))
        if F_:
            m.ell(hp + V((sx * 0.06, 0, 0)), (0.38, 0.42, 0.44), HIDE, 'leg' + nm, fuse=g, mat=H_); m.tube([hp, hp.lerp(kn, 0.55) + V((sx * 0.05, 0, 0)), kn], [0.36, 0.34, 0.27], HIDE, 'leg' + nm, fuse=g, mat=H_, n=12)
            m.tube([kn, kn.lerp(an, 0.5), an + V((0, 0, 0.02))], [0.27, 0.26, 0.22], HIDE, 'shin' + nm, fuse=g, mat=H_, n=12); m.ell(kn + V((sx * 0.02, 0.12, 0.02)), (0.18, 0.18, 0.2), HIDE, 'shin' + nm, fuse=g, mat=H_)
            m.ell(an + V((sx * 0.02, -0.14, -0.04)), (0.31, 0.36, 0.17), HIDE, 'foot' + nm, fuse=g, mat=H_); y0 = -0.4
        else:                                                                  # a thigh like a ham, a knee that points forward, a thin shank going back to the hock, a long flat foot
            m.ell(hp + V((sx * 0.23, -0.05, -0.03)), (0.28, 0.5, 0.45), HIDE, 'leg' + nm, fuse=g, mat=H_, rot=(-30, 0, 0)); m.tube([hp + V((sx * 0.16, -0.1, -0.06)), hp.lerp(kn, 0.62) + V((sx * 0.07, 0, 0)), kn], [0.33, 0.29, 0.2], HIDE, 'leg' + nm, fuse=g, mat=H_, n=12)
            m.ell(kn + V((sx * 0.01, -0.09, 0.0)), (0.17, 0.16, 0.18), HIDE, 'shin' + nm, fuse=g, mat=H_); m.tube([kn, kn.lerp(an, 0.5) + V((0, 0.0, -0.01)), an + V((0, 0.02, 0.0))], [0.2, 0.15, 0.115], HIDE, 'shin' + nm, fuse=g, mat=H_, n=12)
            m.ell(an + V((0, 0.1, 0.03)), (0.1, 0.12, 0.12), HIDE, 'foot' + nm, fuse=g, mat=H_); m.tube([an + V((0, 0.06, -0.01)), an + O + V((0, -0.26, -0.12)), an + O + V((0, -0.5, -0.15))], [0.11, 0.14, 0.13], HIDE, 'foot' + nm, fuse=g, mat=H_, n=10); y0 = -0.56
            m.ell(an + O + V((0, -0.42, -0.14)), (0.24, 0.2, 0.12), HIDE, 'foot' + nm, fuse=g, mat=H_)
        for i in range(4):
            x = (-0.21 + 0.14 * i) * k; y = y0 - 0.05 * (1 - abs(i - 1.5) / 1.5); m.ell(an + V((x + sx * 0.02, y, (0.12 if F_ else 0.115) - an.z)), (0.095 * k, 0.15 * k, 0.11), HIDE, 'foot' + nm, fuse=g, mat=H_, sub=1)
            # a claw: thick and dark where it leaves the toe, up, over and down, clear by the time it touches the floor; two of them broke on something
            c = V((an.x + x * 1.06 + sx * 0.02, an.y + y - 0.09, 0.125)); bk_ = (nm, i) in (('FL', 1), ('HR', 2)); sp = 0.05 * (i - 1.5) * k; q_ = [c, c + V((sp * 0.4, -0.11, 0.055)), c + V((sp, -0.22, 0.018)), c + V((sp * 1.3, -0.285, -0.112))]
            pc = m.tube(q_[:3] if bk_ else q_, [0.058 * k, 0.06 * k, 0.038 * k, 0.003][:3 if bk_ else 4], ICE, 'cl' + nm, fuse=None, mat=I_, n=5, sub=1, thr=55); LC = 0.25 if bk_ else 0.42; pc['vc'] = [mix(mix(C('#343b4e'), C('#8fb0cc'), seg(q, 0.05, 0.36)), C('#ecfaff'), seg(q, 0.36, 0.85)) for q in [min(1, max(0, (c.y - v.y) * 0.72 / 0.335 + max(0, c.z - v.z) * 1.7) / (1.0 if not bk_ else 1.3)) for v in pc['v']]]
            if bk_: pc['v'] = [v + V((0, 0.05 * math.sin(40 * v.x), 0)) if (c.y - v.y) > 0.22 else v for v in pc['v']]
            m.ell((an.x + x + sx * 0.02, an.y + y + 0.0, 0.02), (0.06 * k, 0.075 * k, 0.028), PAD, 'foot' + nm, fuse=None, mat=W_, sub=1)         # toe pads and the sole
        m.lathe([(0.0, -0.03), (0.17 * k, -0.02), (0.19 * k, 0.03)], PAD, 'foot' + nm, base=(an.x + sx * 0.02, an.y + (-0.16 if F_ else -0.36), 0.022), axis=(0, 0, 1), n=10, mat=W_, thr=180, scale=(1, 0.8, 1))
    m.tube([(0, 1.5, 0.62), (0, 1.74, 0.46), (0, 1.94, 0.34)], [0.25, 0.17, 0.13], HIDE, 'tail', fuse=g, mat=H_, n=10)
    m.sculpt(g, s_lumps(2.0, 0.04, seed=9))
    UND = [[(0.74, -0.16, 1.2), (0.86, 0.06, 1.04), (0.82, 0.3, 0.95), (0.6, 0.52, 0.96)]]      # the fold above it
    HAM = [(0.56, 0.62, 1.32), (0.82, 0.38, 1.14), (0.92, 0.27, 0.86), (0.84, 0.28, 0.58)]      # where the thigh lies over the flank
    RIB = [[(0.5, y0, 1.78), (0.74, y0 + 0.12, 1.46), (0.8, y0 + 0.12, 1.22)] for y0 in (0.12, 0.32, 0.52)]
    CREASE = [[(0, y0, 0.36), (0.24, y0 + 0.05, 0.4), (0.46, y0 + 0.17, 0.56)] for y0 in (-0.42, -0.2, 0.04, 0.3)]      # a walrus's belly folds when he sits up
    CRK = [(0, 1.24, 1.3), (0, 1.5, 1.02), (0, 1.72, 0.74), (0, 1.76, 0.56)]     # and the cleft between the haunches
    for sx in (1, -1):
        for q in UND: m.sculpt(g, s_groove(side(q, sx), 0.06, 0.075))
        m.sculpt(g, s_groove([(sx * 0.2, 1.3, 1.12), (sx * 0.29, 1.52, 0.84), (sx * 0.27, 1.6, 0.5)], 0.07, 0.09)); m.sculpt(g, s_groove(side(HAM, sx), 0.055, 0.07))
        for q in RIB: m.sculpt(g, s_groove(side(q, sx), 0.05, 0.022))
        for q in CREASE: m.sculpt(g, s_groove(side(q, sx), 0.04, 0.034))
    m.sculpt(g, s_groove(CRK, 0.05, 0.05))
    for nm in QUAD: m.sculpt(g, s_wrinkle(pts[nm][1], (0, 0, 1), 0.11, 0.018, 0.28)); m.sculpt(g, s_wrinkle(pts[nm][2] + V((0, 0, 0.08)), (0, 0, 1), 0.08, 0.016, 0.24))
    SCARS = [[(0.86, 0.36, 1.12), (0.9, 0.56, 0.94), (0.8, 0.78, 0.82)], [(0.9, 0.24, 1.0), (0.92, 0.44, 0.82), (0.82, 0.64, 0.72)], [(-0.7, 0.62, 1.2), (-0.74, 0.86, 1.02), (-0.6, 1.1, 0.92)]]      # another walrus, long ago
    for q in SCARS: m.sculpt(g, s_groove(q, 0.035, 0.028))
    def coat(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; x, y, z = P_[:, 0], P_[:, 1], P_[:, 2]; ax = np.abs(x); n = vnoise(P_, 3.4, 3); n2 = vnoise(P_, 9, 6); A_ = np.stack([ax, y, z], 1)
        C_ = up_(C('#8790a4'), 0.7 * sstep(z + 0.16 * n, 1.0, 1.5)); C_ = up_(HIDED, sstep(z + 0.08 * n, 0.7, 0.3) * sstep(ax, 0.98, 0.8) * 0.7)                       # lighter along the back, dark only inside the legs
        C_ = up_(C('#7d8493'), 0.5 * sstep(n + 0.4 * n2, 0.4, 0.62) * sstep(z, 0.8, 1.1))                     # rime where it lay down
        C_ = up_(HIDED, 0.85 * sstep(z, 0.62, 0.46) * sstep(np.abs(y - 0.42), 0.3, 0.12))      # under him, inside the legs, the gap between belly and thigh
        C_ = up_(C('#262b3a'), 0.8 * np.exp(-((y + 0.45 + 0.1 * n) / 0.55) ** 4) * sstep(z, 2.05, 1.8) * sstep(ax + z * 0.25, 0.62, 0.8) * sstep(z, 0.92, 1.1))        # the undercoat: what shows between the locks
        C_ = up_(C('#2c3244'), 0.75 * np.exp(-((y + 1.12) / 0.17) ** 4))                                 # and the shade of the neck, that the ruff of the cheeks stands clear of
        for q in ROLL: C_ = up_(C('#8790a4'), 0.3 * np.exp(-(far(A_ - np.array((0.17, 0, 0.08)), q) / 0.11) ** 2))      # cold light on the top of the roll
        for q in UND: C_ = up_(C('#1a1f2e'), 0.85 * np.exp(-(far(A_, q) / 0.075) ** 2))
        C_ = up_(C('#090b12'), 0.95 * np.exp(-(far(A_, CRK) / 0.075) ** 2)); C_ = up_(C('#090b12'), 0.95 * np.exp(-(far(A_, [(0.2, 1.3, 1.12), (0.29, 1.52, 0.84), (0.27, 1.6, 0.5)]) / 0.095) ** 2)); C_ = up_(C('#1a1f2e'), 0.8 * np.exp(-(far(A_, HAM) / 0.075) ** 2))
        for q in RIB: C_ = up_(HIDED, 0.45 * np.exp(-(far(A_, q) / 0.05) ** 2))
        C_ = up_(C('#8f98a8'), 0.6 * np.exp(-(far(A_, [(0.86, 0.5, 1.14), (0.82, 0.86, 1.24), (0.7, 1.24, 1.1)]) / 0.12) ** 2))      # the top of the haunch
        C_ = up_(C('#c4ccd4'), 0.85 * sstep(ax + 0.06 * n, 0.2, 0.08) * sstep(y, 0.5, 0.75) * sstep(y, 1.62, 1.4) * sstep(z, 0.7, 0.9))      # the crest grows out of pale fur
        # what he shows when he stands up: a pale bib from the throat to the breastbone, and under it a bare leathery belly in folds
        mid = sstep(ax + 0.05 * n, 0.52, 0.34); C_ = up_(C('#b7a1ac'), 0.95 * mid * sstep(z, 0.86, 0.66) * sstep(y, -0.62, -0.42) * sstep(y, 1.3, 1.0)); C_ = up_(C('#e0ccd2'), 0.5 * mid * sstep(n2, 0.0, 0.5) * sstep(z, 0.8, 0.6) * sstep(y, -0.6, -0.4) * sstep(y, 1.1, 0.8))
        C_ = up_(C('#dfe8f0'), 0.97 * sstep(ax + 0.07 * n2, 0.5, 0.34) * sstep(z, 1.3, 1.1) * sstep(y + 0.08 * n2, -0.42, -0.6)); C_ = up_(C('#ffffff'), 0.8 * sstep(n2, 0.1, 0.5) * sstep(ax, 0.42, 0.26) * sstep(z, 1.16, 0.98) * sstep(y, -0.5, -0.66))
        for q in CREASE: C_ = up_(C('#2b2430'), 0.9 * np.exp(-(far(A_, q) / 0.034) ** 2) * sstep(z, 0.9, 0.7))
        for nm in QUAD:
            _, kn, an, sx = pts[nm]; F_ = nm[0] == 'F'; d = np.linalg.norm((P_ - np.array(an + V((sx * 0.02, -0.3 if F_ else -0.42, 0.1 if F_ else -0.04)))) / np.array((0.3, 0.26, 0.11)), axis=1); C_ = up_(C('#a4adb8'), 0.8 * sstep(d + 0.25 * n2, 1.05, 0.6))      # frost on the toes
            d = np.linalg.norm((P_ - np.array(kn + V((sx * 0.14, -0.14, 0.02)))) / np.array((0.14, 0.13, 0.2)), axis=1); C_ = up_(C('#9aa4b6'), 0.6 * sstep(d + 0.2 * n, 1.15, 0.5))
            if F_:                                                             # rime all the way down the front of the foreleg, where the cold blows back at him
                t_ = np.clip((z - an.z) / (hp_[nm].z - an.z), 0, 1); yf = np.where(z > kn.z, kn.y + (hp_[nm].y - kn.y) * np.clip((z - kn.z) / (hp_[nm].z - kn.z), 0, 1), an.y + (kn.y - an.y) * np.clip((z - an.z) / (kn.z - an.z), 0, 1))
                C_ = up_(C('#c9d3de'), 0.8 * sstep(y - yf + 0.1 * n + 0.05 * n2, -0.06, -0.2) * sstep(sx * x, 0.55, 0.72) * sstep(z, 1.25, 0.95)); C_ = up_(C('#8d97aa'), 0.6 * sstep(sx * x + 0.06 * n, 0.98, 1.1) * sstep(z, 0.2, 0.34) * sstep(z, 1.2, 1.0))
        C_ = up_(PADD, 0.9 * sstep(z, 0.05, 0.03))
        for q in SCARS: C_ = up_(C('#c2949c'), np.exp(-(far(P_, q) / 0.04) ** 2) * 0.9)
        return C_
    hp_ = {nm: pts[nm][0] for nm in QUAD}; m.pattern(g, coat)
    def loosen(skins):                                                         # the groin and the armpit give over a hand's width, not along a line: he has to be able to lie on his side
        sk = skins['hide']; ay = np.abs(sk.V[:, 1] - 0.45); az = sk.V[:, 2]; k = np.maximum(sstep(ay, 0.75, 0.4) * sstep(az, 0.35, 0.55), sstep(np.abs(sk.V[:, 1] + 0.4), 0.5, 0.25) * sstep(np.abs(sk.V[:, 0]), 0.3, 0.45) * sstep(az, 0.6, 0.8))[:, None]
        W2 = sk.smooth(sk.W, 90, 0.8); sk.W = sk.W * (1 - k) + W2 * k; sk.W /= np.maximum(sk.W.sum(1), 1e-9)[:, None]
    m.later(loosen)
    # ---- the flukes: a walrus's hind flippers. Bare dark hide, a thick leading edge, five fingers in each, a notch in the middle; ice only at the tips
    g = m.group('fluke', voxel=0.024, tris=1150, smooth=4); SKIN = C('#3a3540'); FNG = {}
    for sx in (1, -1):
        r0 = V((sx * 0.07, 1.84, 0.36)); E = [V((sx * x, y, z)) for x, y, z in ((0.86, 2.04, 0.17), (0.88, 2.36, 0.12), (0.7, 2.64, 0.1), (0.45, 2.78, 0.1), (0.2, 2.72, 0.11))]; FNG[sx] = (r0, E)
        for i, e in enumerate(E):
            c = r0.lerp(e, 0.5) + V((0, 0, 0.07)); m.tube([r0, c, e], ([0.12, 0.1, 0.055] if i == 0 else [0.085, 0.056, 0.04]), SKIN, 'fluke', fuse=g, mat=W_, n=8)
            if i: h = E[i - 1]; w = h.lerp(e, 0.5).lerp(r0, 0.17); hc = r0.lerp(h, 0.5) + V((0, 0, 0.05)); m.fin([r0, hc, h, w, e, c - V((0, 0, 0.02))], 0.05, SKIN, 'fluke', fuse=g, mat=W_)
            if i % 2 == 0: icicle(m, e, (e - c) + V((0, 0, 0.12)), 0.17 - 0.02 * i, 0.05, 'fluke', ICEL, ICE, n=5)
    m.tube([(0, 1.66, 0.5), (0, 1.86, 0.37), (0, 2.0, 0.3)], [0.17, 0.15, 0.06], SKIN, 'tail', fuse=g, mat=W_, n=10)
    def leather(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; A_ = np.stack([np.abs(P_[:, 0]), P_[:, 1], P_[:, 2]], 1); r0, E = FNG[1]; n = vnoise(P_, 8, 4); d = np.min([far(A_, [r0, r0.lerp(e, 0.5) + V((0, 0, 0.1)), e]) for e in E], axis=0)
        C_ = up_(C('#15131b'), 0.85 * sstep(d, 0.06, 0.13)); C_ = up_(C('#7d7280'), 0.75 * np.exp(-(d / 0.05) ** 2) * sstep(n, -0.5, 0.2)); return up_(C('#8c6470'), 0.6 * sstep(far(A_, E), 0.16, 0.03))      # the webs dark, the fingers worn, the rims raw
    m.sculpt(g, s_lumps(7, 0.008, seed=5)); m.pattern(g, leather)
    # ---- the head
    g = m.group('head', voxel=0.022, tris=2700, smooth=5)
    m.ell(HD + V((0, 0.06, 0.04)), (0.45, 0.44, 0.38), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((0, 0.28, 0.02)), (0.42, 0.28, 0.4), HIDE, 'head', fuse=g, mat=H_); m.cap(HD + V((-0.28, -0.25, 0.27)), HD + V((0.28, -0.25, 0.27)), 0.125, 0.125, HIDE, 'head', fuse=g, mat=H_)
    m.ell(HD + V((0, -0.32, -0.02)), (0.2, 0.24, 0.18), HIDE, 'head', fuse=g, mat=H_)
    for sx in (1, -1):
        m.ell(HD + V((sx * 0.21, -0.42, -0.08)), (0.2, 0.18, 0.15), HIDE, 'head', fuse=g, mat=H_); m.ell(HD + V((sx * 0.36, -0.2, -0.1)), (0.17, 0.24, 0.17), HIDE, 'head', fuse=g, mat=H_)
        m.ell(HD + V((sx * 0.42, 0.12, 0.35)), (0.15, 0.08, 0.17), HIDE, 'head', rot=(0, sx * 28, 0), fuse=g, mat=H_); m.sculpt(g, s_bulge(HD + V((sx * 0.44, 0.03, 0.38)), (0.09, 0.07, 0.11), -0.05))
        m.sculpt(g, s_bulge(EY[sx] + V((0, -0.03, 0)), (0.13, 0.12, 0.11), -0.075))       # the socket: a hole, not a ring
    m.sculpt(g, s_wrinkle(HD + V((0, -0.3, 0.36)), (0, 0.4, 1), 0.075, 0.014, 0.26)); m.sculpt(g, s_lumps(6, 0.012, seed=3))
    def mask(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; Q = P_ - np.array(HD); ax = np.abs(Q[:, 0]); n = vnoise(P_, 6, 4); A_ = np.stack([ax, Q[:, 1], Q[:, 2]], 1)
        C_ = up_(C('#a2abba'), 0.75 * sstep(Q[:, 2] + 0.1 * n, 0.06, 0.32)); C_ = up_(C('#232735'), 0.7 * sstep(Q[:, 2] + 0.04 * n, -0.12, -0.26)); C_ = up_(C('#e3eaf0'), 0.75 * sstep(n, 0.1, 0.3) * np.exp(-(far(A_, [(0.0, -0.2, 0.4), (0.16, 0.05, 0.42), (0.1, 0.3, 0.4)]) / 0.07) ** 2))      # a thin broken line of frost over the skull
        C_ = up_(C('#a4adbc'), 0.8 * np.exp(-(((ax - 0.42) / 0.16) ** 2 + ((Q[:, 1] + 0.02) / 0.2) ** 2 + ((Q[:, 2] - 0.05) / 0.17) ** 2))); C_ = up_(C('#a8717f'), 0.85 * np.exp(-(far(A_, [(0.3, -0.5, -0.1), (0.46, -0.3, -0.14), (0.5, -0.08, -0.16)]) / 0.1) ** 2))      # the cheekbone; and the old pink lip, right back to the corner of the jaw
        C_ = up_(C('#8e6573'), 0.75 * np.exp(-((ax / 0.17) ** 2)) * sstep(-Q[:, 1], 0.28, 0.42) * sstep(Q[:, 2], 0.24, 0.12)); C_ = up_(C('#07070d'), 0.97 * sstep(np.linalg.norm((A_ - np.array((0.245, -0.4, 0.185))) / np.array((0.165, 0.16, 0.135)), axis=1), 1.05, 0.72))
        return up_(PAD, 0.95 * sstep(np.linalg.norm((A_ - np.array((0.44, 0.04, 0.37))) / np.array((0.09, 0.08, 0.12)), axis=1), 1.1, 0.7))
    m.pattern(g, mask)
    # ---- the muzzle: two fat pads of old pink skin, whiskers in rows, frost on top where he breathes on it
    g = m.group('muzzle', voxel=0.02, tris=1000, smooth=5); NOSE = C('#160f1a'); PINK = C('#b3808c')
    for sx in (1, -1): m.ell(HD + V((sx * 0.195, -0.45, -0.1)), (0.215, 0.205, 0.155), PINK, 'head', fuse=g, mat=H_)
    m.ell(HD + V((0, -0.46, -0.0)), (0.115, 0.15, 0.09), PINK, 'head', fuse=g, mat=H_); m.sculpt(g, s_groove([HD + V((0, -0.72, -0.02)), HD + V((0, -0.66, -0.26))], 0.036, 0.06))
    for sx in (1, -1):
        for z, y0 in ((0.02, -0.6), (-0.06, -0.64), (-0.13, -0.62)): m.sculpt(g, s_groove([HD + V((sx * 0.07, y0, z)), HD + V((sx * 0.2, y0 - 0.02, z - 0.02)), HD + V((sx * 0.38, y0 + 0.17, z - 0.02))], 0.022, 0.014))
    def snout(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; Q = P_ - np.array(HD); n = vnoise(P_, 11, 4); ax = np.abs(Q[:, 0])
        C_ = up_(PINK, np.ones(len(P_))); C_ = up_(C('#7d5564'), 0.8 * sstep(Q[:, 2], -0.12, -0.2)); C_ = up_(C('#eef2f5'), 0.92 * sstep(Q[:, 2] + 0.05 * n, -0.03, 0.04) * sstep(ax + 0.05 * n, 0.1, 0.2))
        for z in (0.0, -0.07, -0.14): C_ = up_(C('#6f4757'), 0.6 * np.exp(-((Q[:, 2] - z) / 0.014) ** 2) * sstep(ax, 0.06, 0.12) * sstep(ax, 0.36, 0.28))
        return up_(C('#1c0f18'), 0.95 * np.exp(-(ax / 0.022) ** 2) * sstep(Q[:, 2], 0.0, -0.05))
    m.pattern(g, snout)
    m.ell(HD + V((0, -0.625, 0.005)), (0.092, 0.05, 0.056), NOSE, 'head', fuse=None, mat=W_)
    for sx in (1, -1):
        m.ball(HD + V((sx * 0.042, -0.668, -0.006)), (0.021, 0.01, 0.017), C('#05030a'), 'head', mat=W_, sub=1)
        for i, (x, y, z, a) in enumerate(((0.2, -0.62, -0.02, 0.2), (0.27, -0.6, -0.07, 0.04), (0.22, -0.64, -0.12, -0.12), (0.31, -0.55, -0.13, -0.26))):     # whiskers: long bent needles of ice
            p = HD + V((sx * x, y + 0.03, z)); d = V((sx * 1.0, -0.55 + 0.12 * i, a)).normalized(); L = (0.46, 0.56, 0.4, 0.5)[i]
            pc = m.tube([p + d * L * x + V((0, 0, -0.26 * L * x * x)) for x in (0, 0.28, 0.54, 0.79, 1)], [0.022, 0.019, 0.015, 0.009, 0.001], ICEL, 'whL' if sx > 0 else 'whR', fuse=None, mat=I_, n=3, sub=1); pc['vc'] = [mix(C('#c8d4dc'), C('#ffffff'), min(1, (v - p).length / L * 1.4)) for v in pc['v']]
    BW = {}
    # eyes: one lamp in a black hole. A single disc, pale in the middle and blue at the rim, one upright slit, one glint; the lid is a straight, angry shelf
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        ec = EY[sx] + V((0, 0.035, 0)); ed = V((sx * 0.2, -1, 0.2)).normalized(); up = (V((0, 0, 1)) - ed * ed.z).normalized(); sd = ed.cross(up); R_ = 0.096
        m.lathe([(R_ * math.sin(rad(a)), R_ * math.cos(rad(a)) * 0.8) for a in (100, 78, 56, 34, 14)] + [(0, R_ * 0.8)], GLOW, 'eyes', base=ec, axis=ed, n=16, mat='glow', thr=180)
        pc = m.lathe([(R_ * 1.02 * math.sin(rad(a)), R_ * 0.815 * math.cos(rad(a))) for a in (80, 62, 44, 26, 12)] + [(0, R_ * 0.815)], C('#f2feff'), 'eyes', base=ec, axis=ed, n=16, mat=GLASS, thr=180); clear(m, pc, lambda p, ec=ec, ed=ed: 0.92 * (1 - seg(((p - ec) - ed * (p - ec).dot(ed)).length / R_, 0.1, 0.8)), 2.2)
        pc = m.lathe([(R_ * 1.03 * math.sin(rad(a)), R_ * 0.825 * math.cos(rad(a))) for a in (100, 78, 60, 42, 24)], C('#0a3f8c'), 'eyes', base=ec, axis=ed, n=16, mat=GLASS, thr=180); clear(m, pc, lambda p, ec=ec, ed=ed, up=up: max(0.9 * seg(((p - ec) - ed * (p - ec).dot(ed)).length / R_, 0.66, 0.96), 0.7 * seg((p - ec).dot(up) / R_, 0.25, 0.8)))      # blue at the rim, and the shadow of the lid across the top
        F = Matrix((sd, up, sd.cross(up))).transposed(); m.ell(ec + ed * 0.068, (0.015, 0.064, 0.018), C('#02030a'), 'eyes', fuse=None, mat=W_, rot=F.to_4x4(), sub=1); clear(m, m.ball(ec + ed * 0.08 + up * 0.012 + sd * 0.04, 0.012, (1, 1, 1), 'eyes', mat=GLASS, sub=1), 1.0, 3.0)
        n = Matrix.Rotation(rad(sx * 24), 3, ed) @ up; R2 = 0.118; e_ = math.degrees(math.acos(1 - 2 * 0.35))
        m.lathe([(0.0, R2 * math.cos(rad(e_)) + 0.004)] + [(R2 * math.sin(rad(e_ * (1 - i / 3))), R2 * math.cos(rad(e_ * (1 - i / 3)))) for i in range(4)], C('#4a5164'), 'lid' + s_, base=ec, axis=n, n=12, mat=H_, thr=50)
        # the scowl: snow that has fallen on a bearskin and frozen, thawed and frozen again: a lumpy crust with a chewed lower edge, blue under it, thin icicles, and his own dark hair coming through
        q0, q1, q2 = (HD + V((sx * a, b__, c)) for a, b__, c in ((0.09, -0.475, 0.265), (0.27, -0.43, 0.365), (0.45, -0.24, 0.41))); rb = random.Random(5 + sx); bw = lambda u, q0=q0, q1=q1, q2=q2: q0.lerp(q1, u * 2) if u < 0.5 else q1.lerp(q2, u * 2 - 1); BW[sx] = bw
        for u, r_, dz in ((0.02, 0.034, 0.0), (0.17, 0.056, 0.006), (0.34, 0.05, 0.022), (0.5, 0.078, 0.012), (0.68, 0.062, 0.03), (0.84, 0.066, 0.008), (0.99, 0.036, 0.004)): m.ell(bw(u) + V((0, 0, dz)), (r_ * 1.3, r_ * 0.95, r_ * rb.uniform(0.7, 1.0)), SNOW, 'brow' + s_, rot=(0, sx * rb.uniform(-34, -4), 0), fuse='brow', mat=S_, sub=1)
        for u, L, r_ in ((0.1, 0.07, 0.024), (0.24, 0.05, 0.02), (0.42, 0.075, 0.026), (0.58, 0.05, 0.02), (0.76, 0.1, 0.028), (0.93, 0.07, 0.022)): c = bw(u) + V((0, -0.025, -0.03)); m.tube([c + V((0, 0.01, 0.03)), c + V((sx * 0.01, -0.01, -L * 0.5)), c + V((sx * 0.015, 0, -L))], [r_ * 1.5, r_, 0.006], SNOW, 'brow' + s_, fuse='brow', mat=S_, n=6)
        for u, L, r_ in ((0.17, 0.09, 0.013), (0.33, 0.05, 0.01), (0.5, 0.13, 0.016), (0.68, 0.2, 0.021), (0.84, 0.12, 0.015), (0.98, 0.16, 0.017)): icicle(m, bw(u) + V((0, -0.035, -0.045)), (sx * 0.1, -0.08, -1), L, r_, 'brow' + s_, C('#dfeaf2'), C('#8fd0f2'), n=4, mat=I_)
        for u, d, L in ((0.0, (-0.5, -0.5, 0.35), 0.13), (0.12, (-0.2, -0.45, 0.8), 0.15), (0.27, (0.15, -0.5, 0.9), 0.12), (0.43, (-0.15, -0.35, 1), 0.17), (0.6, (0.35, -0.4, 0.9), 0.13), (0.78, (0.3, 0.1, 1), 0.16), (0.96, (0.9, 0.1, 0.45), 0.17), (1.0, (0.9, 0.35, -0.1), 0.13)): d = V((sx * d[0], d[1], d[2])).normalized(); c = bw(u) + V((0, 0, 0.01)); m.cone(c, c + d * L, 0.022, 0.0, C('#3b4254'), 'brow' + s_, n=3, mat=H_)
    g = m.group('brow', voxel=0.013, tris=760, smooth=2, cavity=0.7); m.sculpt(g, s_lumps(13, 0.016, seed=4)); m.sculpt(g, s_planes(17, 0.017, seed=8)); m.sculpt(g, s_lumps(34, 0.006, seed=2))
    def crust(P_, C_):
        up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; n = vnoise(P_, 21, 3); c_ = np.array([min((BW[1 if q[0] > 0 else -1](i / 12) for i in range(13)), key=lambda k: (k[0] - q[0]) ** 2 + (k[1] - q[1]) ** 2) for q in P_]); dz = P_[:, 2] - c_[:, 2]
        C_ = up_(C('#cfdbe6'), sstep(n, -0.1, 0.35)); C_ = up_(C('#8ea9c6'), sstep(dz + 0.012 * n, 0.0, -0.03)); C_ = up_(C('#3f6494'), 0.9 * sstep(dz + 0.012 * n, -0.03, -0.075)); return up_(C('#535d72'), 0.75 * sstep(n, -0.28, -0.5) * sstep(dz, -0.01, 0.02))      # blue underneath, and thin where the hair shows
    m.pattern(g, crust)
    rnd = random.Random(11)                                                    # icicles off the lip: a frozen walrus moustache
    for sx in (1, -1):
        for i in range(8):
            u = i / 7; a = rad(-72 + 144 * u); p = HD + V((sx * (0.21 + 0.2 * math.sin(a)), -0.47 - 0.15 * math.cos(a), -0.2 + 0.05 * abs(u - 0.4)))
            icicle(m, p, (sx * math.sin(a) * 0.32, -0.2 * math.cos(a) - 0.05, -1), 0.12 + 0.12 * (i % 2) + rnd.uniform(0, 0.05) + 0.12 * (u > 0.75), 0.042, 'head', SNOW, ICE)
    for sx in (1, -1):
        # the tusks: brown and grooved where they leave the gum, old ivory below, worn pale, and clear ice by the time they get to the point; the left one is cracked right through and has not noticed yet
        tp = [HD + V((sx * 0.4, -0.42, -0.1)), HD + V((sx * 0.45, -0.56, -0.42)), HD + V((sx * 0.45, -0.72, -0.76)), HD + V((sx * 0.38, -0.94, -1.04 if sx > 0 else -0.95))]; GRV = 7; cu, ca_ = 0.4, -0.4 * sx
        def trad(u, a, sx=sx):
            r_ = float(np.interp(u, [0, 0.12, 0.33, 0.6, 0.82, 0.93, 1.0], [0.112, 0.122, 0.118, 0.092, 0.058, 0.032 if sx > 0 else 0.046, 0.006 if sx > 0 else 0.034])); g_ = max(0.0, math.cos(GRV * a + 1.2 * math.sin(3 * u + sx))) ** 3; chip = math.exp(-((u - cu + 0.06 * sx) / 0.045) ** 2 - ((math.remainder(a - ca_, math.tau)) / 0.42) ** 2)
            return r_ * (1 - 0.1 * g_ * (1 - seg(u, 0.55, 0.85)) + 0.025 * math.sin(u * 31 + 2 * a) - 0.3 * chip)
        def tcol(u, a, sx=sx):
            g_ = max(0.0, math.cos(GRV * a + 1.2 * math.sin(3 * u + sx))) ** 3; chip = math.exp(-((u - cu + 0.06 * sx) / 0.05) ** 2 - ((math.remainder(a - ca_, math.tau)) / 0.45) ** 2); st = 0.5 + 0.5 * math.sin(a * 5 + 2 * sx)
            c = mix(C('#5a3c22'), C('#d8bf86'), seg(u, 0.03, 0.2 + 0.16 * st)); c = mix(c, C('#f3e9cd'), seg(u, 0.3, 0.6)); c = mix(c, C('#6b4a2c'), 0.6 * g_ * (1 - seg(u, 0.4, 0.75))); c = mix(c, C('#f8f0da'), 0.8 * chip); return mix(c, mix(C('#8ccdf0'), C('#f0fcff'), seg(u, 0.86, 1.0)), seg(u, 0.6, 0.8))
        US_ = [0.0, 0.07, 0.16, 0.26, 0.34, 0.4, 0.47]; jag = lambda a: 0.5 + 0.022 * math.sin(3 * a + 1) + 0.014 * math.sin(5 * a); N__ = 14; low = [0.56, 0.64]; end = [0.64, 0.74, 0.85, 0.94, 1.0]; W2 = 'tusk' if sx > 0 else 'head'
        if sx > 0: sf = sweep(m, tp, US_ + [jag], N__, trad, tcol, 'head', W_, caps=((-1, C('#d9c8a0')),)); sweep(m, tp, [jag] + low, N__, trad, tcol, 'tusk', W_, caps=((0, C('#d9c8a0')),))
        else: sf = sweep(m, tp, US_ + [0.52] + low, N__, trad, tcol, 'head', W_)
        sweep(m, tp, end, N__, trad, tcol, W2, I_, thr=70, caps=((-1, C('#f4fdff')),))
        u0 = cu - 0.06 * sx; K_ = C('#23160e'); KL = C('#fff8e6'); a0 = ca_
        crack(m, sf, [(u0, a0), (u0 - 0.05, a0 + 0.24), (u0 - 0.085, a0 + 0.02), (u0 - 0.14, a0 + 0.2), (u0 - 0.18, a0 + 0.02), (u0 - 0.24, a0 + 0.14), (max(0.03, u0 - 0.3), a0 + 0.02)], 0.022, K_, KL, 'head', W_)
        crack(m, sf, [(u0 - 0.05, a0 + 0.24), (u0 - 0.075, a0 + 0.5), (u0 - 0.06, a0 + 0.72)], 0.012, K_, KL, 'head', W_); crack(m, sf, [(u0 - 0.14, a0 + 0.2), (u0 - 0.17, a0 + 0.44), (u0 - 0.2, a0 + 0.56)], 0.01, K_, KL, 'head', W_); crack(m, sf, [(u0 - 0.085, a0 + 0.02), (u0 - 0.1, a0 - 0.24), (u0 - 0.13, a0 - 0.34)], 0.01, K_, KL, 'head', W_)
        crack(m, sf, [(jag(a_) - 0.012, a_) for a_ in [a0 - 0.3 + 0.3 * i for i in range(8)]] if sx > 0 else [(u0, a0), (u0 + 0.04, a0 - 0.2), (u0 + 0.1, a0 - 0.12)], 0.016, K_, KL, 'head', W_)
        rc_ = random.Random(3 + sx)                                            # the frost that has crept down from the gum, further on some sides than on others
        pc = m.lathe([(0.118, -0.03), (0.15, 0.0), (0.148, 0.04), (0.122, 0.075)], SNOW, 'head', base=tp[0] + V((0, -0.035, -0.085)), axis=(sx * 0.1, -0.4, -1), n=11, mat=S_, thr=60); ax_ = V((sx * 0.1, -0.4, -1)).normalized(); o_ = tp[0] + V((0, -0.035, -0.085))
        jt = [rc_.uniform(-0.2, 1.0) for _ in range(11)]; pc['v'] = [v + ax_ * (0.075 * jt[i % 11] if (v - o_).dot(ax_) > 0.02 else 0.02 * jt[(i * 3) % 11]) + (v - o_ - ax_ * (v - o_).dot(ax_)) * 0.1 * jt[(i * 5) % 11] for i, v in enumerate(pc['v'])]; pc['vc'] = [mix(C('#f4f8fb'), C('#8fb4d6'), seg((v - o_).dot(ax_), 0.03, 0.1)) for v in pc['v']]
        m.lathe([(0.12, 0), (0.15, 0.02), (0.145, 0.09), (0.11, 0.12)], PADD, 'head', base=HD + V((sx * 0.4, -0.42, -0.1)), axis=(sx * 0.1, -0.4, -1), n=8, mat=W_, thr=180)      # gum
    # ---- the jaw: a shovel of dark gum set all round with icicles
    J = V((0, -1.2, 1.09)) + FW; g = m.group('jaw', voxel=0.022, tris=900, smooth=4)
    m.ell(J + V((0, -0.3, -0.2)), (0.35, 0.46, 0.13), HIDE, 'jaw', fuse=g, mat=H_); m.ell(J + V((0, -0.62, -0.17)), (0.27, 0.17, 0.13), HIDE, 'jaw', fuse=g, mat=H_)
    m.sculpt(g, s_bulge(J + V((0, -0.35, -0.04)), (0.24, 0.34, 0.1), -0.08)); m.paint(J + V((0, -0.35, -0.06)), (0.34, 0.5, 0.11), GUM, 0.97, group=g); m.paint(J + V((0, -0.66, -0.2)), (0.32, 0.2, 0.09), PAD, 0.8, group=g); m.paint(J + V((0, -0.4, -0.36)), (0.4, 0.5, 0.12), HIDED, 0.7, group=g)
    for i in range(13):
        a = rad(-118 + 236 * i / 12); p = J + V((0.31 * math.sin(a), -0.34 - 0.4 * math.cos(a), -0.12)); L = (0.36, 0.22, 0.3, 0.18)[i % 4] * (0.7 if abs(i - 6) > 4 else 1.0)
        icicle(m, p, (0.75 * math.sin(a), -0.75 * math.cos(a), 1), L, 0.06, 'jaw', SNOW, ICEL if i % 2 else C('#8fd0f2'))
    for i in range(6): a = rad(-75 + 30 * i); icicle(m, J + V((0.27 * math.sin(a), -0.38 - 0.36 * math.cos(a), -0.26)), (0.1 * math.sin(a), -0.1, -1), 0.2 + 0.13 * ((i * 5) % 3) / 2, 0.045, 'jaw', SNOW, C('#8fd0f2'))      # a beard of them
    m.tube([J + V((0, -0.12, -0.1)), J + V((0, -0.4, -0.02)), J + V((0.03, -0.62, -0.04)), J + V((0.07, -0.76, -0.12))], [0.11, 0.13, 0.11, 0.05], C('#c25a72'), 'tong', fuse=None, mat=W_, n=8, sub=2)
    m.ball(V((0, -1.27, 1.1)) + FW, (0.13, 0.12, 0.1), GLOW, 'throat', mat='glow', sub=2)
    # what the light in his throat does to his chest: a soft patch that lies on the bib, shut away in the neck until it is wanted
    def bibglow(skins):
        sk = skins['hide']; vs_, f_ = [], []; nu, nv = 8, 6; al = {}; key = lambda c: (round(c[0], 4), round(c[1], 4), round(c[2], 4))
        for j in range(nv + 1):
            for i in range(nu + 1):
                x, y = (i / nu - 0.5) * 0.92, -1.22 + 1.12 * j / nv; hit, n, _, _ = sk.cast((x, y, 0.1), (0, 0, 1)); q = hit + n * 0.045; vs_.append(q); al[key(q)] = 0.36 * max(0.0, 1 - (x / 0.46) ** 2) ** 1.6 * max(0.0, 1 - (j / nv * 2 - 0.8) ** 2 / 1.44) ** 1.2 * (0 if i in (0, nu) or j in (0, nv) else 1)
        for j in range(nv):
            for i in range(nu): o = j * (nu + 1) + i; f_.append([o, o + nu + 1, o + nu + 2, o + 1])
        a, b_, c_ = (vs_[i] for i in f_[20][:3])
        if (b_ - a).cross(c_ - a).z > 0: f_ = [q[::-1] for q in f_]
        pc = dict(v=vs_, f=f_, col=GLOW, bone='bibg', mat=GLASS, fuse=None, thr=180, tint=0.0, aok=0.0); m.pieces.append(pc); clear(m, pc, lambda c: al.get(key(c), 0.0), 2.6)
    m.later(bibglow)
    # ---- the coat: a mane in big frozen locks, near black at the root, frosted grey-white for the outer two thirds
    ROOT_ = C('#0a0c14'); YN = -0.74
    def flow(p, n): return V((p.x * 0.75, 0.6 if p.y > -0.6 else 0.28, -0.8))
    def region(p, n):
        if n.z < -0.35 or p.z < 0.7: return 0
        return 1.0 if -1.0 < p.y < -0.42 else 0.6 if -0.42 <= p.y < 0.12 and p.z > 0.9 else 0.0
    nk = lambda p, n: region(p, n) if p.y <= YN else 0; sh_ = lambda p, n: region(p, n) if p.y > YN else 0
    locks(m, 'hide', 18, 0.36, 0.085, flow, sh_, (C('#1b1f2c'), C('#3a4152'), C('#6c7483')), seed=6, spacing=0.17, cell=0.4, gather=0.4, lift=0.16, twist=0.4); shut(m, 10)       # undercoat, dark
    locks(m, 'hide', 9, 0.32, 0.08, flow, nk, (C('#1b1f2c'), C('#3a4152'), C('#6c7483')), seed=9, spacing=0.16, cell=0.34, gather=0.4, lift=0.16, twist=0.4); shut(m, 10)
    BL = []; rm = random.Random(41); MANE = (C('#262b3a'), C('#a3aec0'), C('#ffffff'), C('#333b50'))
    for sx, rf in ((1, ('ruffL', 'rtL')), (-1, ('ruffR', 'rtR'))):                               # great locks, middling ones and wisps, no two sides alike: long over the shoulder, short on the neck, and never in rows
        j_ = lambda x, y, z: V((sx * (x + rm.uniform(-0.03, 0.03)), y + rm.uniform(-0.07, 0.07), z + rm.uniform(-0.06, 0.06))); jf = lambda x, y, z: (sx * (x + rm.uniform(-0.12, 0.12)), y + rm.uniform(-0.2, 0.2), z)
        def add(x, y, z, fx, fy, L, W, b__, n, ice): BL.append((j_(x, y, z), jf(fx, fy, -0.85), 0.84 * L * rm.uniform(0.9, 1.12), W * rm.uniform(0.92, 1.1), b__, n, ice))
        for q in ((0.92, -0.2, 1.42, 0.3, 0.3, 0.72, 0.34, rf, 3, 0), (0.94, -0.74, 1.46, 0.25, 0.1, 0.84, 0.36, rf, 3, 1), (0.84, 0.08, 1.7, 0.45, 0.5, 0.62, 0.26, rf, 2, 0), (0.8, -0.34, 1.86, 0.5, 0.35, 0.98, 0.4, rf, 3, 1), (0.6, -0.8, 1.94, 0.55, 0.1, 0.88, 0.36, rf, 3, 0),
                  (0.9, -0.5, 1.66, 0.4, 0.15, 0.56, 0.24, rf, 2, 0), (0.52, -0.42, 2.12, 0.7, 0.3, 0.52, 0.24, rf, 2, 0), (0.98, -0.44, 1.18, 0.1, 0.15, 0.5, 0.24, rf, 2, 1), (0.86, -0.96, 1.62, 0.3, 0.0, 0.46, 0.2, rf, 2, 0),
                  (0.46, -0.94, 1.76, 0.7, 0.15, 0.66, 0.3, 'ruffn', 3, 0), (0.56, -0.92, 1.36, 0.35, 0.1, 0.62, 0.3, 'ruffn', 3, 1), (0.4, -0.98, 1.08, 0.2, 0.1, 0.42, 0.22, 'ruffn', 2, 0), (0.22, -0.98, 1.9, 0.9, 0.3, 0.4, 0.2, 'ruffn', 2, 0),
                  *(((0.97, y, z, 0.3, 0.2, rm.uniform(0.26, 0.4), 0.14, rf, 1, 0)) for y, z in ((-0.05, 1.28), (-0.6, 1.34), (0.2, 1.5), (-0.2, 1.62), (-0.86, 1.32), (-0.58, 1.86), (-0.1, 1.94)))): add(*q)
    BL += [((0.05, -0.96, 0.78), (0.1, 0.15, -1), 0.44, 0.32, 'ruffn', 3, 1)]; mane(m, 'hide', BL, MANE)
    # the ruff of his cheeks: a collar of pale frosted fur behind the jaw that parts the head from the neck
    CK = [((sx * x, HD.y + y, HD.z + z), (sx * fx, 0.62, fz), L, W, 'head', n, 0) for sx in (1, -1) for x, y, z, fx, fz, L, W, n in ((0.4, 0.2, 0.2, 0.55, 0.1, 0.32, 0.2, 2), (0.45, 0.12, 0.02, 0.6, -0.35, 0.4, 0.22, 2), (0.42, 0.1, -0.16, 0.45, -0.75, 0.38, 0.2, 2), (0.3, 0.26, 0.3, 0.4, 0.4, 0.24, 0.15, 1), (0.46, 0.02, -0.07, 0.6, -0.5, 0.26, 0.14, 1))]; mane(m, 'head', CK, (C('#5d6779'), C('#b9c3cf'), C('#ffffff'), C('#5a6478')), seed=17)
    # the crest: ragged pale tufts down the spine to the tail; and matted lumps frozen to his behind, no two alike, with ice hanging from them
    m.scatter('hide', 44, 0.34, 0.085, lambda p, n: V((p.x * 1.2, 0.8, 0.1)), region=lambda p, n: 1.0 if abs(p.x) < 0.17 and 0.62 < p.y < 1.66 and n.z > -0.1 else 0, lift=0.5, bend=0.25, seed=5, spacing=0.085, col=C('#8a93a0'), tip=C('#f2f5f7'), mat=H_, vary=0.45, bone='body', sink=0.75); shut(m, 7)
    mane(m, 'hide', [((0.34, 1.3, 1.12), (0.35, 0.5, -0.8), 0.52, 0.24, 'body', 2, 1), ((-0.44, 1.22, 1.08), (-0.4, 0.4, -0.8), 0.7, 0.28, 'body', 3, 1), ((0.62, 1.02, 0.98), (0.4, 0.4, -0.8), 0.42, 0.22, 'body', 2, 0), ((-0.14, 1.52, 0.94), (-0.25, 0.4, -0.9), 0.4, 0.19, 'body', 2, 1)], MANE, seed=12)
    for x, y, z, L in ((0.5, 1.36, 0.66, 0.3), (0.4, 1.44, 0.62, 0.44), (0.29, 1.5, 0.6, 0.24), (-0.56, 1.28, 0.66, 0.24), (-0.36, 1.46, 0.6, 0.34), (-0.27, 1.5, 0.58, 0.18), (0.3, 1.0, 0.42, 0.18), (-0.36, 0.96, 0.42, 0.24)): icicle(m, (x, y, z + 0.04), (x * 0.12, 0.1, -1), L, 0.055, 'body', SNOW, C('#8fd0f2'))
    m.scatter('hide', 26, 0.26, 0.075, lambda p, n: V((p.x * 0.5, 0.5, -0.8)), region=lambda p, n: 1.0 if abs(p.x) < 0.42 and -1.2 < p.y < -0.5 and 0.6 < p.z < 1.05 and n.z < 0.1 else 0, lift=0.3, bend=0.3, seed=8, spacing=0.13, col=C('#aab6c4'), tip=C('#ffffff'), mat=H_); shut(m, 7)      # the bib, clotted with frost
    m.scatter('hide', 16, 0.2, 0.06, lambda p, n: V((p.x * 0.3, 0.2, -1)), region=lambda p, n: 1.0 if 0.4 < p.z < 0.7 and p.y > 0.8 and abs(p.x) > 0.4 else 0, lift=0.25, bend=0.4, seed=9, spacing=0.12, col=C('#20232e'), tip=C('#7f8899'), mat=H_)
    m.scatter('head', 40, 0.15, 0.036, lambda p, n: V((p.x, 0.5, -0.5)), region=lambda p, n: 1.0 if abs(p.x) > 0.26 and p.y < HD.y + 0.02 and p.z < HD.z + 0.05 else 0, lift=0.12, bend=0.3, seed=10, spacing=0.07, col=C('#3a3e4b'), tip=C('#b9c1ca'), mat=H_)      # frost creeping in from the cheeks
    # ---- the glacier on its back: four slabs down the spine, big, bigger, middling, small, and one off each shoulder. Each is
    # ---- its own bone, so he can bristle with them. Clear and pale in the middle of every face, deep blue along the edges, and the edges themselves chipped bright.
    # ---- Drawn tail first: glass has no depth of its own, and he is mostly seen from the front
    TOPS = []; DEEP = C('#0f2f74'); BODY = C('#1766d8')
    def slab(name, c, s, rot, par, seed, L=1, gl=None, win=0.36, half=0, core=0):
        F = Fr(c, rot); w, d, h = s; up = F.d(0, 0, 1); q_ = lambda v: (v - F.o).dot(up) / h + 0.5
        if name not in m.bones: m.bone(name, F.p(0, 0, -h * 0.42), par)
        cuts = [((-w * 0.06 * L, 0, h * 0.5), (0.8 * L, 0, 0.6)), ((-w * 0.2 * L, 0, h * 0.5), (-0.7 * L, 0, 0.71)), ((0, -d * 0.1, h * 0.5), (0, -0.92, 0.4)), ((w * 0.33, -d * 0.5, 0), (0.75, -0.66, 0)), ((-w * 0.36, -d * 0.5, 0), (-0.6, -0.8, 0)),
                ((w * 0.36, d * 0.5, 0), (0.6, 0.8, 0)), ((-w * 0.32, d * 0.5, 0), (-0.76, 0.65, 0)), ((w * 0.5, 0, -h * 0.1), (1, 0, 0.3)), ((-w * 0.5, 0, -h * 0.1), (-1, 0, 0.22))]
        if half: cuts.append(((0.06 * w, 0, 0.1 * h), (half, 0.12 * half, 0.24 * half)))
        if core:                                                               # milk behind whatever is in it, where the air froze in: the shopping stands against something pale
            x0, x1 = (-0.42, 0.42) if not half else (-0.42, 0.06) if half > 0 else (0.06, 0.42); tp_ = lambda x: 0.4 - 0.75 * max(0, x * L - 0.1) - 0.8 * max(0, -x * L - 0.14); xs = [x for x in (x0, -0.14, 0.1, x1) if x0 <= x <= x1]
            clear(m, m.fin([F.p(x * w, 0.27 * d, tp_(x) * h) for x in xs] + [F.p(x1 * w, 0.27 * d, -0.36 * h), F.p(x0 * w, 0.27 * d, -0.36 * h)], 0.012, C('#cfe6f4'), name, mat=GLASS), 0.62, core)
        pc = m.chunk(c, s, BODY, name, rot=F.R.to_4x4(), cuts=cuts, n=0 if half else 1, seed=seed, mat=GLASS, bevel=0.034, low=DEEP, edge=1.7, depth=(0.04, 0.08))
        def look(v, in_):
            k = q_(v); c_ = mix(DEEP, BODY, seg(k, 0.08, 0.6)); solid = 1 - seg(k, 0.1, 0.3)
            return (mix(c_, C('#9fdcf6'), 0.95 * seg(k, 0.12, 0.6)), 0.95 * solid + win * (1 - solid)) if in_ else (mix(c_, C('#a9def8'), 0.92 * seg(k, 0.22, 0.7)), 0.96 - 0.42 * seg(k, 0.25, 0.8))
        panes(m, pc, look, 0.05 * w, 0.62); m.al[-1] = (pc, m.al[-1][1], 1.5)
        for x0, x1, z0, z1, y in (((-0.4, -0.12, 0.02, 0.34, 0.3), (0.42, 0.24, -0.22, 0.14, -0.28)) if half != 1 else ((0.4, 0.16, 0.0, 0.3, 0.2),)):      # white planes where it cracked and held: thin, forked
            for j in range(1):
                e = 0.05 * j; clear(m, m.fin([F.p(x0 * w, y * d * 0.8, (z0 + e) * h), F.p((x0 * 0.4 + x1 * 0.6 + e) * w, y * d * 0.1, (z0 + 0.12 - e) * h), F.p((x1 + e) * w, -y * d * 0.5, (z1 - 2 * e) * h), F.p((x0 * 0.55 + x1 * 0.45) * w, y * d * 0.3, (z0 * 0.4 + z1 * 0.6) * h)], 0.004, C('#f4fcff'), name, mat=GLASS), 0.6, 1.3)
        if gl:                                                                  # the light that comes up in it when he is angry
            m.bone(gl, F.p(0, 0, -h * 0.2), name); rnd = random.Random(seed)
            for j in range(4):
                x = (j - 1.5) * 0.2 * w; q = [F.p(x * (1 + (0.3, 0.12, -0.1, -0.35)[i]) + rnd.uniform(-0.07, 0.07) * w, rnd.uniform(-0.4, -0.1) * d, (-0.3 + (0.2 if j in (1, 2) else 0.17) * i) * h) for i in range(4 if j in (1, 2) else 3)]; m.tube(q, [0.06 * h ** 0.5, 0.048 * h ** 0.5, 0.034 * h ** 0.5, 0.005][-len(q):], GLOW, gl, fuse=None, mat='glow', n=4, sub=1)
        if half != 1: TOPS.append((F, w, d, h, L, name, par))
        return F
    def price(F, bone, w=0.62, h=0.56):
        """A shelf price card: red board, white panel, a fat 99 on it that can be read from across the hall."""
        t = 0.05; Q = lambda x, y, z: F.p(-x, y, z); K = C('#d81f2a')
        m.bx(F.p(0), (w, t, h), K, bone, rot=F.R.to_4x4(), mat=W_, bevel=0.02); m.bx(Q(0, t * 0.5, -0.05 * h), (w * 0.86, 0.016, h * 0.68), C('#fff8e4'), bone, rot=F.R.to_4x4(), mat=W_, bevel=0); m.bx(Q(0, t * 0.5, h * 0.39), (w * 0.6, 0.018, h * 0.1), C('#ffd42a'), bone, rot=F.R.to_4x4(), mat=W_, bevel=0)
        a, b__, s = 0.17 * w / 0.62, 0.15 * h / 0.56, 0.05
        for cx in (-0.125 * w / 0.62, 0.125 * w / 0.62):
            for x, z, l, v_ in ((0, b__, a, 0), (0, 0, a, 0), (0, -b__, a, 0), (-a * 0.42, b__ * 0.5, b__, 1), (a * 0.42, b__ * 0.5, b__, 1), (a * 0.42, -b__ * 0.5, b__, 1)):
                m.bx(Q(cx + x, t * 0.5 + 0.012, z - 0.05 * h), (s, 0.014, l + s * 0.6) if v_ else (l, 0.014, s), K, bone, rot=F.R.to_4x4(), mat=W_, bevel=0)
    SH = dict(E=((0.1, 1.3, 1.24), (0.46, 0.32, 0.56), (-38, 10, 0)), D=((-0.05, 0.92, 1.78), (0.98, 0.42, 1.06), (-6, 4, 6)), B=((0.0, 0.34, 2.44), (1.42, 0.72, 1.56), (-10, 2, -7)), A=((0.04, -0.64, 2.1), (0.7, 0.42, 0.74), (-32, 4, 8)))
    e_ = Fr(SH['E'][0], SH['E'][2]); d_ = Fr(SH['D'][0], SH['D'][2]); m.bone('slE', e_.p(0, 0, -0.24), 'body'); m.bone('slD', d_.p(0, 0, -0.44), 'body')
    with m.st(aok=0.0):
        lolly(m, Fr(e_.p(0, 0, 0.08), e_.R @ Euler((0, -0.25, 0)).to_matrix()), 1.2, C('#ff8a2a'), C('#ffd84a'), 'slE'); price(Fr(d_.p(0.02, 0.15, 0.13), d_.R @ Euler((0, 0.16, 0)).to_matrix()), 'slD')
    slab('slE', *SH['E'], 'body', 31, -1, 'gl3'); slab('slD', *SH['D'], 'body', 25, -1, 'gl2', 0.22)
    B = slab('slB2', *SH['B'], 'chest', 14, 1, None, 0.14, half=1, core=0.8); slab('slB', *SH['B'], 'chest', 14, 1, 'gl1', 0.14, half=-1, core=0.8)
    for sx in (1, -1):
        nm = 'slL' if sx > 0 else 'slR'; q_ = ((sx * 0.8, -0.1, 1.94), (0.54, 0.38, 0.8), (-10, sx * 38, sx * 10)); a = Fr(q_[0], q_[2]); m.bone(nm, a.p(0, 0, -0.38), 'chest')
        with m.st(aok=0.0): lolly(m, Fr(a.p(0, -0.02, 0.06), a.R), 1.5, C('#ff3f6a'), C('#ffe9f0'), nm) if sx > 0 else peas(m, Fr(a.p(0, 0.0, 0.08), a.R), 1.05, nm)
        slab(nm, *q_, 'chest', 40 + sx, -sx, 'gl%d' % (4 + (sx < 0)), 0.2, core=0.7)
    A = slab('slA', *SH['A'], 'chest', 3, -1, 'gl0', 0.14, core=0.85)
    with m.st(aok=0.0): turkey(m, Fr(A.p(-0.02, -0.02, -0.03), A.R @ Euler((0.4, 0.3, 0.5)).to_matrix()), 0.94, 'slA', C('#ffa050'))
    # somebody's whole trolley, nose down in the biggest one, with the shopping still in it: plain steel, the ice alone makes it blue
    CZ = 0.1; m.bones['cart'] = (B.p(0.02, 0, CZ), 'slB'); cy = V((0.26, 0.1, 0.96)).normalized(); cz = V((0, -1, 0.1)); cz = (cz - cy * cz.dot(cy)).normalized(); cf = Fr(B.p(0.02, 0.04, CZ), B.R @ Matrix((cy.cross(cz), cy, cz)).transposed())      # the open top of it turned to the front
    with m.st(aok=0.0):
        cart(m, cf, 1.0, 'cart', wire=C('#8c949c')); carton(m, Fr(cf.p(0.03, -0.12, 0.2), cf.R @ Euler((0, 0, 0.3)).to_matrix()), (0.24, 0.2, 0.3), C('#e23a2a'), C('#ffd42a'), 'cart'); carton(m, Fr(cf.p(-0.02, 0.16, 0.2), cf.R @ Euler((0.2, 0, -0.2)).to_matrix()), (0.22, 0.17, 0.26), C('#ffc62e'), C('#e2362e'), 'cart')
    for i, (x, y, z, a, L) in enumerate(((-0.12, -0.31, 0.44, -80, 0.6), (0.24, -0.29, 0.36, -108, 0.42), (-0.12, 0.31, 0.46, -100, 0.55), (0.16, 0.31, 0.4, -74, 0.4))):      # cracks run down from where the metal went in
        p0 = V((x, y, z)); d1 = V((math.cos(rad(a)), 0, math.sin(rad(a)))); sd = V((-d1.z, 0, d1.x)); q = [p0 - sd * 0.016, p0 + d1 * L * 0.45 + sd * 0.035, p0 + d1 * L * 0.72 - sd * 0.02, p0 + d1 * L, p0 + d1 * L * 0.7 - sd * 0.036, p0 + d1 * L * 0.42 + sd * 0.012, p0 + sd * 0.016]
        clear(m, m.fin([B.p(*v) for v in q], 0.006, C('#ffffff'), 'slB', mat=GLASS), 0.75, 1.3)
    # ---- snow: a rime skirt where each slab comes up through the hide, and a drift on the big one
    g = m.group('snow', voxel=0.034, tris=620, smooth=4)
    for F, w, d, h, L, bn, par in TOPS:
        k = 6 if h > 0.8 else 4
        for i in range(k): a = math.tau * (i + 0.5 * (h > 1.2)) / k; q = 1 + 0.12 * math.sin(i * 2.3 + h * 7); m.ell(F.p(0.5 * w * q * math.cos(a), 0.62 * d * q * math.sin(a), -h * (0.36 + 0.03 * math.sin(i * 1.7))), (0.16 * w ** 0.5 * q, 0.13, 0.085 + 0.03 * (i % 2)), SNOW, par, rot=F.R.to_4x4(), fuse=g, mat=S_, sub=1)
        if bn == 'slB':
            bn = 'capB'; m.bone(bn, F.p(-0.2 * w * L, 0.05 * d, 0.36 * h), 'slB')      # its own bone: the snow is shaken off when the slab splits
            m.ell(F.p(-0.14 * w * L, 0.08 * d, 0.47 * h), (w * 0.16, d * 0.32, 0.075), SNOW, bn, rot=F.R.to_4x4(), fuse=g, mat=S_); m.ell(F.p(-0.31 * w * L, 0.02 * d, 0.38 * h), (w * 0.18, d * 0.32, 0.055), SNOW, bn, rot=(F.R @ Euler((0, -0.78 * L, 0)).to_matrix()).to_4x4(), fuse=g, mat=S_)
    m.sculpt(g, s_lumps(5, 0.03, seed=6)); m.paint((0, 0.2, 1.2), (1.5, 2.5, 0.72), C('#6f7f90'), 0.9, group=g)
    BS = [(F.p(0, 0, -h * 0.36), w * 0.5 + 0.12, d * 0.6 + 0.14) for F, w, d, h, *_ in TOPS]
    def near(p, n):
        for c, a, b__ in BS:
            q = ((p.x - c.x) / a) ** 2 + ((p.y - c.y) / b__) ** 2
            if 0.5 < q < 2.0 and n.z > 0.1 and abs(p.z - c.z) < 0.3: return 1.0
        return 0.0
    m.scatter('hide', 50, 0.26, 0.07, lambda p, n: (p - min(BS, key=lambda q: (q[0] - p).length)[0]) * -0.4 + V((0, 0.2, 0.3)), region=near, lift=0.75, bend=0.1, seed=21, spacing=0.12, col=C('#3c414e'), tip=C('#ced6dd'), mat=H_, vary=0.4, sink=0.7); shut(m, 7)      # fur frozen up against the ice
    # a yellow markdown sticker nobody dared to peel off
    m.stud('hide', (0.8, 0.86, 1.02), (1, 0.15, 0.35), lambda p, n: burst(m, p + n * 0.02, n, 0.2, C('#ffd42a'), C('#d3202c'), 'body', k=10, th=0.02, mat=W_))
    # the breath: two ragged cones of cold that thin away to nothing, and puffs with splinters in them, all kept pea-sized in the mouth
    KB = 0.03; bx_ = V((1, 0, 0)); bz_ = bx_.cross(BD)
    for k, (r1, L, a0) in enumerate(((0.95, 3.1, 0.5), (0.5, 2.7, 0.7))):
        def cone(u, v, k=k, r1=r1, L=L): a = math.tau * u; r_ = (0.07 + r1 * v ** 0.9) * (1 + (0.05 + 0.17 * v) * math.sin(5 * a + 5 * v + k * 2)); return MT + (BD * L * v + bx_ * r_ * math.cos(a) + bz_ * r_ * math.sin(a)) * KB
        pc = m.sheet(cone, 15, 6, 0.004 * KB, C('#dff5ff'), 'cn%d' % k, mat=GLASS, closed=True, vc=lambda u, v, k=k: mix(C('#5cc8ff'), C('#d8f6ff'), 0.5 + 0.5 * math.sin(math.tau * u * 5 + k)), thr=180); clear(m, pc, lambda p, L=L, a0=a0: a0 * max(0.0, 1 - (p - MT).dot(BD) / KB / L * 1.02) ** 1.1, 4.5)
    for k in range(6): puff(m, 'br%d' % k, MT, 0.03, 70 + k, C('#b8ecff'), 0.3, GLOW, 5, n=3, gain=5.0)

    # frost that leaps out of the floor under two paws: a ring of spikes and a skin of rime, pea-sized in his chest until then
    KR = 0.05; RP = V((0, -0.2, 1.3)); m.bone('ring', RP); rnd = random.Random(3)
    # and nine spikes that burst out round the paws, one after another: (from the paw it belongs to, place, height, girth, when)
    SPK = [(0.0, -1.95, 1.25, 0.22, 0.1)] + [(sx * x, y, h, r, t0) for sx in (1, -1) for x, y, h, r, t0 in ((0.52, -1.68, 0.92, 0.18, 0.05), (1.12, -1.72, 1.25, 0.21, 0.0), (1.62, -1.2, 0.92, 0.17, 0.07), (1.74, -0.55, 0.58, 0.14, 0.14))]
    for i, (_, _, h, r, _) in enumerate(SPK):
        nm = 'sp%d' % i; m.bone(nm, RP); pc = m.lathe([(r * 0.92 * KR, -0.3 * KR), (r * KR, 0.0), (r * 0.94 * KR, h * 0.3 * KR), (r * 0.72 * KR, h * 0.62 * KR), (0, h * KR)], ICE, nm, base=RP, n=6, mat=I_, thr=20, rot=(0, 0, 17 * i)); o_ = RP.z
        pc['vc'] = [mix(C('#1a4fc4'), C('#5fd0ff'), k / 0.34) if k < 0.34 else mix(C('#5fd0ff'), C('#f0fdff'), min(1, (k - 0.34) / 0.5)) for k in [max(0, min(1, (v.z - o_) / (h * KR))) for v in pc['v']]]
        for j in range(3): a = 2.1 * j + i; o = V((math.cos(a), math.sin(a), 0)); p_ = RP + o * r * 0.8 * KR; q_ = m.lathe([(r * 0.42 * KR, -0.2 * KR), (r * 0.4 * KR, h * 0.16 * KR), (0, h * (0.34 + 0.08 * j) * KR)], ICE, nm, base=p_, axis=o * 0.45 + V((0, 0, 1)), n=5, mat=I_, thr=20); q_['vc'] = [mix(C('#1a4fc4'), C('#a8ecff'), seg((v.z - o_) / KR, 0, h * 0.4)) for v in q_['v']]
    clear(m, m.lathe([(0.35 * KR, 0.0), (0.72 * KR, 0.03 * KR), (0.95 * KR, 0.05 * KR), (1.12 * KR, 0.0)], C('#eaf8ff'), 'ring', base=RP, n=20, mat=GLASS, thr=180), lambda p: 0.8 * bump((p - RP).length / KR, 0.35, 0.95, 1.13), 1.6)
    # ---- motion
    small = {'ring': P(s=0.4), 'bibg': P(s=0.05), **{'sp%d' % i: P(s=0.4) for i in range(9)}, **{'br%d' % k: P(s=0.02) for k in range(6)}, 'cn0': P(s=0.02), 'cn1': P(s=0.02), **{'gl%d' % k: P(s=0.01) for k in range(6)}}
    def L4(p):
        for k, v in small.items(): p.setdefault(k, list(v))
        return legs(m, p, sides=QUAD)
    def hung(fn, k=0.64, d=0.05):
        """The great locks have weight: when he stands up they go on hanging, a moment late, and their ends later still."""
        pitch = lambda q: q.get('body', P())[3] + q.get('chest', P())[3]
        def g_(t):
            p = fn(t); a, e = pitch(fn(max(0.0, t - d))), pitch(fn(max(0.0, t - 2.4 * d))); a0 = pitch(p)
            for sx, s_ in ((1, 'L'), (-1, 'R')): p = merge(p, {'ruff' + s_: R(-k * a, sx * 0.16 * abs(a), 0), 'rt' + s_: R(max(-26, min(26, -0.2 * a + 0.5 * (a - e))), 0, 0)})
            return p
        return g_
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
    PH = {'HL': 0.0, 'HR': 0.9, 'FL': 0.5, 'FR': 0.38}; DUR, ST_ = 0.78, 0.41; STEP = 4.4 * DUR * ST_ / 1.3 * 1.02
    def move(t):
        c = lambda at, k=1: math.cos(math.tau * k * (t - at)); q = c(0.74); dip = max(0, c(0.66)) ** 3
        p = {'body': T(0.03 * sn(t), 0, 0.0 + 0.06 * c(0.4) - 0.07 * dip, 8.5 * q, 2.5 * sn(t), 0), 'chest': R(6 * c(0.8), 0, 4 * sn(t)), 'neck': R(-7 * c(0.76) + 6 * dip, 0, -2 * sn(t)), 'head': R(-6 * c(0.84), 3 * sn(t), -3 * sn(t)), 'jaw': R(17 + 9 * c(0.86), 0, 0),
             'belly': P(loc=(0, 0, -0.05 * c(0.82) - 0.01), rot=(4 * c(0.9), 0, 0), s=(1 + 0.05 * c(0.84), 1, 1)), 'ruff': P(loc=(0, 0.02, -0.03 * c(0.84)), rot=(-7 * c(0.92) + 3, 0, 0), s=1.03 + 0.03 * c(0.95)), 'ruffn': P(rot=(-6 * c(0.95), 0, 0), s=1.03 + 0.03 * c(0.98)), 'tail': R(16 * c(0.95), 0, 6 * sn(t)), 'fluke': R(20 * c(0.08), 0, 8 * sn(t, -0.1)), 'browL': R(8, 0, 0), 'browR': R(8, 0, 0)}
        for k, ph in PH.items(): p['@' + k] = feet_at(t + ph, STEP, 0.34 if k[0] == 'F' else 0.24, ST_, 5, 13)
        return L4(p)
    m.clip('move', DUR, move)
    def fan(k, wob=0.0):
        """How far each slab bristles: k is a number, or a function of the slab's name."""
        K_ = k if callable(k) else (lambda n: k); a, b_, l, r_, d, e = (K_(n) for n in ('A', 'B', 'L', 'R', 'D', 'E'))
        return {'slA': P(loc=(0, 0.1 * a, 0.02 * a), rot=(-16 * a + wob, 0, 0), s=1 + 0.06 * a), 'slB': P(loc=(0, 0, 0.26 * b_), rot=(10 * b_, 0, 0), s=1 + 0.2 * b_), 'slB2': P(loc=(0, 0, 0.26 * b_), rot=(10 * b_, 0, 0), s=1 + 0.2 * b_),
            'slL': P(loc=(0.18 * l, -0.02 * l, 0.24 * l), rot=(6 * l + wob, 16 * l, 0), s=1 + 0.45 * l), 'slR': P(loc=(-0.18 * r_, -0.02 * r_, 0.24 * r_), rot=(6 * r_ - wob, -16 * r_, 0), s=1 + 0.45 * r_), 'slD': P(loc=(0, 0, 0.14 * d), rot=(20 * d, 0, 0), s=1 + 0.34 * d), 'slE': P(rot=(16 * e, 0, 0), s=1 + 0.15 * e)}
    def frost(p, t, at, r1, y, k=1.0):
        """What two paws knock out of the floor: a skin of rime that runs outward, and nine spikes, from the paws round to the sides,
        leaning away from him; they stand a moment and sink back in the same order."""
        u = max(0.0, min(1.0, t / at))
        if 0 < u < 1:
            r_ = (0.5 + (r1 - 0.5) * (1 - (1 - u) ** 2.2)) / KR; put(m, p, 'ring', (0, y, 0.014), (0, 0, 14), 1.0, (r_, r_, 1.4 / KR * (1 - seg(u, 0.7, 1)) + 0.4))
            for i, (x, yy, h, r, t0) in enumerate(SPK):
                a = t0 * 1.6; up_ = seg(u, a, a + 0.13); w = up_ * (1 + 0.16 * bump(u, a + 0.08, a + 0.15, a + 0.3)); dn = seg(u, 0.56 + a * 0.6, 0.76 + a * 0.6)
                if up_ <= 0 or dn >= 1: continue
                o = V((x, yy - y, 0)).normalized(); put(m, p, 'sp%d' % i, (x * k, y + (yy - y) * k, -0.03 - h * k * (1 - w * (1 - dn)) * 1.02), (-o.y * 27, o.x * 27, 0), 1.0, k / KR)
        return p
    # rears up on its behind, then the whole freezer section comes down tusks first
    UP_ = {'body': T(0, 0.2, 0.08, -20, 0, 0), 'chest': R(-22, 0, 0), 'neck': R(6, 0, 0), 'head': R(26, 0, 0), 'jaw': R(24, 0, 0), '@FL': T(0.12, -0.35, 0.95, 40, 0, 0), '@FR': T(-0.12, -0.35, 0.85, 40, 0, 0), 'tail': R(20, 0, 0), 'browL': R(-14, 0, 0), 'browR': R(-14, 0, 0)}
    DN_ = {'body': T(0, -0.2, -0.1, 10, 0, 0), 'chest': R(13, 0, 0), 'neck': P(loc=(0, -0.3, 0.1), rot=(-4, 0, 0)), 'head': P(loc=(0, -0.26, 0.1), rot=(-30, 0, 0)), 'jaw': R(24, 0, 0), '@FL': T(0.08, -0.32, 0, 0, 0, 0), '@FR': T(-0.08, -0.32, 0, 0, 0, 0), 'tail': R(-16, 0, 0), 'fluke': R(-14, 0, 0), 'browL': R(10, 0, 0), 'browR': R(10, 0, 0)}
    def attack(t):
        p = seq(t, [(0, {}), (0.34, UP_, 'o'), (0.5, DN_, 'I'), (0.58, {**DN_, 'chest': R(9, 0, 0), 'jaw': R(4, 0, 0)}, 'o'), (0.68, DN_, 's'), (1, {})])
        u = seg(t, 0.44, 0.78)
        if 0 < u < 1: p = merge(p, {'br%d' % k: P(loc=((k - 2.5) * 0.45 * u, -0.5 - 0.5 * u, -0.72 + 0.2 * u), s=(4 + 15 * u) * (1 - u) + 0.03) for k in range(6)})
        p = merge(p, {'ruff': P(rot=(10 * bump(t, 0.4, 0.56, 0.9), 0, 0), s=1 + 0.12 * bump(t, 0.1, 0.34, 0.6) + 0.08 * bump(t, 0.5, 0.6, 0.9)), 'belly': T(0, 0, -0.07 * bump(t, 0.46, 0.58, 0.8)), 'bibg': P(s=0.05 + 0.8 * bump(t, 0.12, 0.34, 0.5)), **fan(0.7 * bump(t, 0.1, 0.5, 0.95))})
        return frost(L4(p), t - 0.485, 0.46, 1.9, -1.0)
    m.clip('attack', 0.86, hung(attack), False)
    m.clip('hit', 0.38, lambda t: L4(seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.03, -4, -3, 5), 'chest': R(-6, 0, 6), 'neck': R(-8, 0, 10), 'head': R(-8, 12, 14), 'jaw': R(26, 0, 0), 'lidL': R(44, 0, 0), 'lidR': R(44, 0, 0), 'ruff': P(s=1.1), 'tail': R(18, 0, 0), 'browL': R(-16, 0, 0), 'browR': R(-16, 0, 0)}, 'o'), (1, {})])), False)
    # a breath in and a breath out: he sits back with his head up, swells, the light climbs his throat and the mist in the air runs in
    # between his teeth; then the head snaps forward, the jaw drops open and the cold comes out in one long cone that he sweeps
    # across whoever is there; the jaw shuts and the last of it drips off his chin
    IN_ = {'body': T(0, 0.3, 0.0, -8, 0, 0), 'chest': R(-7, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-6, 0, 0), 'jaw': R(16, 0, 0), 'belly': P(s=(1.1, 1.02, 1.16)), 'ruff': P(rot=(-5, 0, 0), s=1.13), 'ruffn': P(rot=(-5, 0, 0), s=1.12), 'browL': R(-8, 0, 0), 'browR': R(-8, 0, 0), 'tail': R(24, 0, 0), '@FL': T(0.1, -0.06, 0), '@FR': T(-0.1, -0.06, 0)}
    OUT_ = {'body': T(0, -0.16, -0.08, 5, 0, 0), 'chest': R(4, 0, 0), 'neck': R(8, 0, 0), 'head': R(-20, 0, 0), 'jaw': R(42, 0, 0), 'belly': P(s=(0.95, 1, 0.96)), 'ruff': P(rot=(9, 0, 0), s=1.06), 'ruffn': P(rot=(8, 0, 0), s=1.05), 'browL': R(12, 0, 0), 'browR': R(12, 0, 0), 'tail': R(6, 0, 0), '@FL': T(0.16, -0.16, 0), '@FR': T(-0.16, -0.16, 0)}
    def roar(t):
        i_ = seg(t, 0.0, 0.26); go = seg(t, 0.31, 0.37); on = go * (1 - seg(t, 0.82, 0.9)); q = sn(t * 16) * on; sw = -11 * math.cos(math.pi * seg(t, 0.38, 0.8)) * on
        p = merge(seq(t, [(0, {}), (0.24, IN_, 'o'), (0.3, {**IN_, 'body': T(0, 0.34, 0.0, -9, 0, 0)}), (0.365, OUT_, 'I'), (0.82, OUT_), (0.9, {**OUT_, 'jaw': R(2, 0, 0), 'head': R(-10, 0, 0)}, 'o'), (1, {})]),
                  {'body': T(0, 0, 0, 0, 0.6 * q, 0), 'neck': R(0, 0, sw * 0.8), 'head': R(1.2 * q, 0.2 * sw, sw * 0.9), 'jaw': R(2 * q, 0, 0), 'throat': P(loc=(0, -0.08 * i_, 0.02 * i_), s=max(0.5, 0.6 + 1.5 * i_ * (1 - seg(t, 0.82, 0.92)) + 0.15 * q))})
        out = breath(t * 1.6, 6, on)
        for k in range(6):
            if on < 0.03:
                u = (t / 0.26 * 1.5 + k / 6) % 1.0; w = bump(u, 0.0, 0.4, 1.0) * seg(t, 0.0, 0.06) * (1 - seg(t, 0.24, 0.3))      # drawn in
                o = BD * (1.7 * (1 - u) ** 1.3) + V((0.55 * math.sin(k * 2.4) * (1 - u), 0, 0.5 * math.cos(k * 1.7) * (1 - u))); out['br%d' % k] = P(loc=tuple(o), rot=(90 * u, 60 * k, 0), s=max(0.02, 11 * w))
        d = seg(t, 0.87, 1.0)
        if 0 < d < 1: out['br5'] = P(loc=(0.04, -0.3, -0.12 - 0.75 * d * d), s=max(0.02, 5 * math.sin(math.pi * d)))
        return L4(merge(p, out, lit(t * 2, max(0.01, 0.85 * i_ * (1 - seg(t, 0.82, 0.95))), 6)))
    m.clip('cast', 2.4, hung(roar, d=0.02))
    # down on his elbows with his back up, so everything he carries fans out behind his head; the light climbs it one slab at a
    # time, tail to shoulders; then up, and both paws into the floor
    LOW = {'body': T(0, 0.12, -0.08, 9, 0, 0), 'chest': R(7, 0, 0), 'neck': P(loc=(0, -0.2, 0.06), rot=(-10, 0, 0)), 'head': P(loc=(0, -0.18, 0.06), rot=(-24, 0, 0)), 'jaw': R(42, 0, 0), 'browL': R(3, 0, 0), 'browR': R(3, 0, 0), 'ruff': P(rot=(4, 0, 0), s=1.05), 'ruffn': P(rot=(6, 0, 0), s=1.1), 'tail': R(26, 0, 0), 'fluke': R(12, 0, 0), '@FL': T(0.24, -0.3, 0, 0, 0, 10), '@FR': T(-0.24, -0.3, 0, 0, 0, -10), '@HL': T(0.06, 0.04, 0), '@HR': T(-0.06, 0.04, 0)}
    BK = {**LOW, 'body': T(0, 0.34, -0.2, 11, 0, 0), 'chest': R(13, 0, 0), 'neck': P(loc=(0, -0.26, 0.08), rot=(0, 0, 0)), 'head': P(loc=(0, -0.24, 0.1), rot=(-38, 0, 0)), 'jaw': R(14, 0, 0), 'browL': R(6, 0, 0), 'browR': R(6, 0, 0), 'ruff': P(rot=(-8, 0, 0), s=1.14), 'ruffn': P(rot=(-8, 0, 0), s=1.16), 'tail': R(34, 0, 0), '@FL': T(0.26, -0.24, 0, 0, 0, 12), '@FR': T(-0.26, -0.24, 0, 0, 0, -12)}      # chin to the chest, everything drawn back over the haunches
    HI = {**LOW, 'body': T(0, 0.42, 0.2, -36, 0, 0), 'chest': R(-28, 0, 0), 'neck': R(16, 0, 0), 'head': R(30, 0, 0), 'jaw': R(44, 0, 0), '@FL': T(0.34, -0.1, 1.75, 50, 0, 0), '@FR': T(-0.34, -0.1, 1.65, 50, 0, 0), '@HL': T(0.1, 0.1, 0), '@HR': T(-0.1, 0.1, 0), 'ruff': P(rot=(4, 0, 0), s=1.24), 'ruffn': P(s=1.18), 'tail': R(34, 0, 0), 'fluke': R(-20, 0, 0)}
    SL = {**LOW, 'body': T(0, -0.06, -0.2, 14, 0, 0), 'chest': R(13, 0, 0), 'neck': R(-8, 0, 0), 'head': R(-22, 0, 0), 'jaw': R(30, 0, 0), 'ruff': P(rot=(14, 0, 0), s=1.1), 'tail': R(-8, 0, 0)}
    CLIMB = {3: 0.05, 2: 0.11, 1: 0.17, 0: 0.23, 4: 0.28, 5: 0.32}; WHEN = dict(E=0.04, D=0.1, B=0.16, A=0.22, L=0.27, R=0.31)
    def rage(t):
        q = sn(t * 16) * (1 - seg(t, 0.38, 0.46)) * seg(t, 0.04, 0.14); sh = bump(t, 0.2, 0.3, 0.42); hi = seg(t, 0.42, 0.56) * (1 - seg(t, 0.62, 0.7)); sl = bump(t, 0.68, 0.73, 0.98); w = math.sin(math.tau * (t - 0.2) * 9) * sh
        def op(n): a = WHEN[n]; return 0.3 + seg(t, a, a + 0.05) * (1 - seg(t, 0.84, 0.99)) * (0.75 + 0.3 * bump(t, a, a + 0.05, a + 0.12) + 0.25 * sl)
        p = merge(seq(t, [(0, LOW), (0.2, BK), (0.38, {**BK, 'body': T(0, 0.38, -0.23, 12, 0, 0)}), (0.56, HI, 'o'), (0.62, {**HI, 'body': T(0, 0.42, 0.22, -38, 0, 0)}), (0.715, SL, 'I'), (0.79, {**SL, 'body': T(0, -0.04, -0.17, 13, 0, 0)}, 'o'), (1, LOW)]), {'body': T(0, 0, 0.01 * q, 0.5 * q, 0, 0), 'neck': R(0, 9 * w, 12 * w), 'head': R(1.6 * q, 12 * w, 13 * w), 'jaw': R(3 * q, 0, 0), 'throat': P(loc=(0, -0.08, 0.02), s=1.8 + 0.15 * q),
                  'ruff': P(rot=(0, -12 * math.sin(math.tau * (t - 0.225) * 9) * sh, 9 * math.sin(math.tau * (t - 0.225) * 9) * sh), s=1 + 0.06 * sh), 'ruffn': P(rot=(0, -16 * math.sin(math.tau * (t - 0.215) * 9) * sh, 0), s=1 + 0.06 * sh)}, fan(op, 1.5 * q))
        p['bibg'] = P(s=max(0.05, hi * (1.0 + 0.05 * q)))
        for i, a in CLIMB.items(): p['gl%d' % i] = P(s=max(0.01, seg(t, a, a + 0.06) * (1 - seg(t, 0.8, 0.96)) * (0.9 + 0.14 * bump(t, a + 0.02, a + 0.08, a + 0.2) + 0.14 * bump(t, 0.68, 0.73, 0.88) + 0.04 * q)))
        for i in range(6):
            u = seg(t, 0.715, 0.95)
            if 0 < u < 1: a = math.tau * (i + 0.5) / 6; tgt = V((1.7 * math.cos(a) * (0.4 + 0.6 * u), -0.9 + 1.5 * math.sin(a) * (0.4 + 0.6 * u), 0.3 + 0.3 * u)); p['br%d' % i] = P(s=0.02); p['_f%d' % i] = (tgt, (5 + 15 * u) * (1 - u) + 0.03)
        fx = {k: p.pop(k) for k in [k for k in p if k[0] == '_']}; p = L4(p)
        for k, (tgt, s) in fx.items(): put(m, p, 'br' + k[2:], tuple(tgt), (90 * t, 40, 0), 1.0, s)
        return frost(p, t - 0.71, 0.27, 2.7, -0.95, 1.22)
    m.clip('rage', 2.5, hung(rage, d=0.02))
    # the front goes first, the behind stays up a moment out of habit; he comes down with one paw thrown out, the big slab
    # splits, and the trolley gets out of the ice at last
    KN = {'body': T(0, -0.06, -0.06, 15, 0, 0), 'chest': R(12, 0, 0), 'neck': R(-6, 0, 0), 'head': R(-18, 10, 8), 'jaw': R(22, 0, 0), '@FL': T(0.16, 0.0, 0, 0, 0, 14), '@FR': T(-0.3, -0.1, 0, 0, 0, -22), 'tail': R(30, 0, 0)}
    # over he goes, right onto his side, belly and pads to the room: cheek on the floor, the upper arm limp across the chest
    # the head has come to rest on the tusks, tipped half over, so what one sees is a shut eye, a slack jaw and the tongue in the snow
    FL_ = {'body': T(0.2, 0.0, -0.06, 2, 64, 5), 'chest': R(2, 3, -4), 'neck': P(loc=(0.12, 0, 0), rot=(8, 6, 6)), 'head': P(loc=(0.12, 0, 0), rot=(0, 24, 4)), 'jaw': R(26, 8, 10), 'tong': P(loc=(0.05, -0.2, 0.03), rot=(14, 0, 18), s=0.95), 'whL': R(0, 14, 62), 'whR': R(0, -14, -62), 'tail': R(-8, -34, 12), 'fluke': R(6, -26, 14), 'ruffL': P(rot=(0, 26, 0), s=(0.5, 1, 0.9)), 'ruffR': P(rot=(4, -10, 0), s=(1, 1, 1)), 'rtR': R(0, -14, 0), 'ruffn': R(4, -14, 0), 'belly': P(loc=(0.08, 0, -0.13), s=(1.2, 1.12, 1.12)), 'browL': R(-8, 0, 0), 'browR': R(-8, 0, 0), **{'cl' + nm: R(72, 0, 0) for nm in QUAD},
           '@FL': T(0.35, -0.85, 0.02, -8, 88, 30), '@FR': T(0.05, -0.5, 0.0, 30, 84, 34), '@HL': T(0.2, -0.45, 0.0, -10, 88, 14), '@HR': T(-0.1, -0.35, 0.06, 24, 80, 12)}
    def death(t):
        p = seq(t, [(0, {}), (0.08, {'body': T(0, 0.08, 0.02, -5, 0, 0), 'neck': R(-16, 0, 0), 'head': R(-10, 0, 0), 'jaw': R(38, 0, 0)}, 'o'), (0.25, KN, 'I'), (0.31, {**KN, 'body': T(0, -0.06, -0.02, 13, 0, 0)}, 'o'), (0.49, FL_, 'I'), (0.545, {**FL_, 'body': T(0.2, 0, 0.0, 2, 58, 5), 'head': P(loc=(0.08, 0, 0), rot=(-4, 14, 6))}, 'o'), (0.61, FL_, 'I'), (0.84, FL_), (0.9, {**FL_, 'belly': P(loc=(0.08, 0, -0.1), s=(1.12, 1.1, 1.04)), 'jaw': R(19, 4, 8)}, 's'), (1, {**FL_, 'belly': P(loc=(0.08, 0, -0.11), s=(1.15, 1.1, 1.07))})])
        e = seg(t, 0.32, 0.52); p = legs(m, p, sides=QUAD); p['throat'] = P(s=max(0.03, 1 - e)); p = {**{k: list(v) for k, v in small.items()}, **p}
        p['eyes'] = P(loc=(0, 0.1 * e, 0), s=max(0.02, 1 - seg(e, 0.6, 1))); p['lidL'] = R(70 * seg(e, 0, 0.75), 0, 0); p['lidR'] = R(70 * seg(e, 0.1, 0.85), 0, 0)
        for i in range(6): p['gl%d' % i] = P(s=max(0.01, 0.9 * bump(t, 0.02, 0.08, 0.4) * abs(math.cos(t * 40 + i))))                                             # it gutters, and goes
        cr = seg(t, 0.47, 0.57); st = 0.12 * bump(t, 0.57, 0.6, 0.67); p['slB'] = P(loc=(-0.1 * cr, 0, -0.04 * cr), rot=(-4 * cr, -9 * cr * (1 - st), 0)); p['capB'] = P(loc=(0, 0, -0.1 * cr), s=max(0.04, 1 - seg(t, 0.46, 0.54))); p['slB2'] = P(loc=(0.14 * cr, 0, -0.1 * cr), rot=(6 * cr, 34 * cr * (1 - st), 12 * cr)); sg = seg(t, 0.49, 0.67); sg = sg * (1 + 0.12 * bump(t, 0.64, 0.68, 0.76)); p['slD'] = P(loc=(0.03 * sg, 0, -0.1 * sg), rot=(-6 * sg, 12 * sg, 6 * sg)); p['slA'] = P(loc=(0.04 * sg, -0.02 * sg, -0.08 * sg), rot=(12 * sg, 14 * sg, 0)); p['slE'] = P(loc=(0, 0, -0.05 * sg), rot=(-14 * sg, 12 * sg, 0)); p['slR'] = P(loc=(0.02 * sg, 0, -0.1 * sg), rot=(10 * sg, 18 * sg, 0))
        k = max(0.0, min(1.0, (t - 0.48) / 0.12))                               # the chin hits the floor and the old crack goes
        if k > 0: p['tusk'] = P(); a = _wm(m, p, 'tusk').translation; w = V((1.9, -2.2, 0.09)); q = a.lerp(w, k); put(m, p, 'tusk', (q.x, q.y, max(0.1, a.z + (w.z - a.z) * k * k + 0.9 * k * (1 - k))), (-64 * k, 0, 130 * k + 14 * seg(t, 0.6, 0.67)), 1.0)
        u = max(0.0, min(1.0, (t - 0.5) / 0.15)); v = seg(t, 0.65, 0.74)
        if u > 0:
            p['cart'] = P(); a = _wm(m, p, 'cart').translation; w = V((1.0, -3.3, 0.31)); q = a.lerp(w, u); put(m, p, 'cart', (q.x + 0.12 * v, q.y - 0.06 * v, a.z + (w.z - a.z) * u * u + 3.0 * u * (1 - u) + 0.1 * math.sin(math.pi * min(1, v * 1.4)) * (v < 0.72)), (-90 * u, -360 * u * u, 34 * u + 14 * v), 1.0)
        o = max(0.0, min(1.0, (t - 0.74) / 0.12)); a = _wm(m, p, 'slL'); g_ = V((2.35, -0.35, 0.27)); q = a.translation.lerp(g_, o ** 1.3)      # one last slab lets go, slides down him and lies there
        if o > 0: put(m, p, 'slL', (q.x + 0.1 * seg(t, 0.86, 0.93), q.y, a.translation.z + (g_.z - a.translation.z) * o * o), (-80, 0, 194), o ** 0.7)      # face up, its foot turned away
        f = max(0.0, min(1.0, (t - 0.83) / 0.17))                               # and one last breath
        if 0 < f < 1:
            for i in range(3): p['br%d' % i] = P(loc=(0.05 * i, -0.16 - (0.5 + 0.22 * i) * f ** 0.6, 0.1 * i * f - 0.06), rot=(40 * f, 90 * i, 0), s=max(0.02, (3 + 9 * f) * math.sin(math.pi * f ** 0.7)))
        return p
    m.clip('death', 2.6, death, False)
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
    RED_ = C('#d3142c'); M_ = 'srfw_ice'; q = lambda x, y, z: V(top) + V((x, y, z)) * K; st = steel(top); lz = lambda pts: [(r * K, z * K) for r, z in pts]; n = 18
    def turned(prof, frost=None, crease=()):
        pc = m.lathe(lz(prof), STEEL_[1], bone, base=q(0, 0, 0), n=n, mat=M_, thr=38); z0 = V(top).z
        pc['vc'] = [mix(dark(st(v), 0.5) if any(abs((v.z - z0) / K - c) < 0.006 for c in crease) else st(v), C('#f4fbff'), frost((v.z - z0) / K) if frost else 0) for v in pc['v']]; return pc
    pc = turned([(0.025, 0.02), (0.055, -0.01), (0.06, -0.05), (0.1, -0.075), (0.105, -0.095), (0.155, -0.11), (0.2, -0.13), (0.245, -0.175), (0.25, -0.2)], crease=(-0.05, -0.095))
    for i, v in enumerate(pc['v']):                                            # the lid has been dropped at least once, and nobody has defrosted it since
        o = (v - V(top)) / K; a = math.degrees(math.atan2(o.y, o.x)); r_ = math.hypot(o.x, o.y); dn = math.exp(-((a + 62) / 24) ** 2) * bump(r_, 0.09, 0.19, 0.26)
        fr = min(1, max(0, 0.55 + 0.6 * math.sin(a * 0.071 + 1) + 0.35 * math.sin(a * 0.19 + r_ * 30))) * seg(r_, 0.04, 0.12) * (1 - 0.9 * dn); pc['v'][i] = v + V((-o.x * 0.22, -o.y * 0.22, -0.075)) * dn * K; pc['vc'][i] = mix(mix(pc['vc'][i], STEEL_[0], 0.75 * dn), C('#f6fcff'), 0.9 * fr)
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
    al = {}; hi = lambda u, v: ctr + V((0.236 * math.cos(rad(-128 + 26 * u + 5 * v)), 0.236 * math.sin(rad(-128 + 26 * u + 5 * v)), -0.29 - 0.255 * v)) * K      # one long highlight, bent with the drum
    pc = m.sheet(hi, 6, 6, 0.003, (1, 1, 1), bone, mat=GLASS, thr=180)
    for i, (u, v) in enumerate([(i / 6, j / 6) for i in range(7) for j in range(7)] * 2): al[tuple(round(c, 4) for c in pc['v'][i])] = 0.85 * math.sin(math.pi * u) ** 1.5 * math.sin(math.pi * min(1, v * 0.9 + 0.08)) ** 0.7
    clear(m, pc, lambda q: al.get(tuple(round(c, 4) for c in q), 0.0), 1.3)
    for z in (-0.262, -0.57): m.torus(q(0, 0, z), 0.232 * K, 0.008 * K, C('#f2fbff'), bone, mat=M_, n=n, m=4)
    for a in (90, 210, 330):
        c, s = math.cos(rad(a)), math.sin(rad(a)); m.cone(q(0.252 * c, 0.252 * s, -0.2), q(0.252 * c, 0.252 * s, -0.6), 0.014 * K, 0.014 * K, STEEL_[0], bone, n=5, mat=M_, cap=False)
        m.cone(q(0.225 * c, 0.225 * s, -0.15), q(0.0, 0.0, 0.16), 0.01, 0.01, STEEL_[1], bone, n=4, mat=M_, cap=False)
        icicle(m, q(0.2 * math.cos(rad(a + 30)), 0.2 * math.sin(rad(a + 30)), -0.66), (0, 0, -1), 0.17 + 0.07 * (a == 210), 0.036, bone, C('#f4fbff'), C('#8fd0f4'), mat='srfw_ice')
    # a price label, half peeled
    lb = lambda u, v: ctr + V(((0.272 + 0.045 * max(0, u - 0.6) ** 1.2) * math.cos(rad(-52 + 34 * u)), (0.272 + 0.045 * max(0, u - 0.6) ** 1.2) * math.sin(rad(-52 + 34 * u)), -0.175 - 0.115 * v)) * K
    m.sheet(lb, 4, 2, 0.006, C('#ffd42a'), bone, mat=M_, thr=60, vc=lambda u, v: C('#c2132c') if v == 0.5 and 0 < u < 1 else C('#ffd42a'))
    # the tap, big enough to read from the ceiling: block, spout, a red lever with a yellow knob, and the drip that froze
    m.bx(q(0, -0.29, -0.615), (0.11 * K, 0.12 * K, 0.085 * K), STEEL_[1], bone, mat=M_, bevel=0.012); m.cone(q(0, -0.345, -0.6), q(0, -0.345, -0.72), 0.04 * K, 0.03 * K, STEEL_[2], bone, n=8, mat=M_)
    m.cone(q(0, -0.33, -0.57), q(0, -0.43, -0.4), 0.02 * K, 0.016 * K, RED_, bone, n=6, mat=M_); m.ball(q(0, -0.435, -0.385), 0.045 * K, C('#ffc81e'), bone, mat=M_, sub=1)
    icicle(m, q(0, -0.345, -0.71), (0, 0, -1), 0.17, 0.03, bone, C('#c80a20'), C('#ff5a5a'), n=6, mat=M_)


def grid(m, fn, us, vs, col, mat, vc, wfn, thr=30, axis=(0, 0), closed=True):
    """A crisp single skin from fn(u, v) over given columns and rows, wound to face away from the axis: folds whose ridges stay ridges."""
    nu = len(us); nv = len(vs); v_ = [V(fn(u, w)) for u in us for w in vs]; f_ = []
    for i in range(nu if closed else nu - 1):
        for j in range(nv - 1):
            a, b_, c, d = i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + j + 1, i * nv + j + 1
            for t in ((a, b_, c), (a, c, d)):
                n = (v_[t[1]] - v_[t[0]]).cross(v_[t[2]] - v_[t[0]]); o = v_[t[0]] - V((axis[0], axis[1], v_[t[0]].z)); f_.append(list(t) if n.dot(o) > 0 else [t[0], t[2], t[1]])
    pc = dict(v=v_, f=f_, col=col, bone='root', mat=mat, fuse=None, thr=thr, tint=m.tint, aok=m.aok, w=[wfn(q) for q in v_], vc=[vc(u, w) for u in us for w in vs]); m.pieces.append(pc); return pc


def wisp(m, bone, at, seed, col, a, H=0.9, W=0.17, k=0.05):
    """A strand of cold: two crossed ribbons that lean and curl, solid nowhere, gone at every edge. Made pea-sized at `at`."""
    at = V(at); rnd = random.Random(seed); p1, p2 = rnd.uniform(0, 6), rnd.uniform(0, 6)
    for q in range(2):
        s = V((math.cos(1.57 * q + 0.4), math.sin(1.57 * q + 0.4), 0)); al = {}; vs_, f_ = [], []; nu, nv = 4, 8
        for j in range(nv + 1):
            z = j / nv; mid = V((0.1 * math.sin(3.4 * z + p1) * z, 0.1 * math.sin(2.9 * z + p2) * z, z * H)); w = W * (0.35 + 0.65 * math.sin(math.pi * min(1, z * 0.75 + 0.12))) * (1 + 0.25 * math.sin(7 * z + p2))
            for i in range(nu + 1): x = i / nu * 2 - 1; vs_.append(at + (mid + s * x * w) * k); al[len(vs_) - 1] = a * (1 - x * x) ** 1.3 * math.sin(math.pi * z ** 0.7) ** 1.2
        for j in range(nv):
            for i in range(nu): o = j * (nu + 1) + i; f_.append([o, o + 1, o + nu + 2, o + nu + 1])
        n = V((s.y, -s.x, 0.6)).normalized(); key = lambda c: (round(c[0], 5), round(c[1], 5), round(c[2], 5)); tab = {key(v): al[i] for i, v in enumerate(vs_)}
        pc = dict(v=vs_, f=f_, col=col, bone=bone, mat=GLASS, fuse=None, thr=180, tint=m.tint, aok=0.0, vn=[V((0, -0.5, 0.86))] * len(vs_)); m.pieces.append(pc); clear(m, pc, lambda c, tab=tab: tab.get(key(c), 0.0), 2.0)


@model('boss_sister_slush', tris=27300, size=3.1)
def boss_sister_slush(m):
    """The last sister of the Slush Chapel. Above the knee her habit is black ice in seven great folds, with what people left in the
    cooler frozen between them; below it is blue raspberry, running. A starched cornette, a crown of ice standing round it, the big
    cup, and a slush machine for a censer. Her mouth is a thin prim line until she has something to say."""
    b(m); m.seethru = {GLASS: 0.24}; m.floor = False; m.gmat = {}
    NAVY = C('#101a3e'); NAVD = C('#050816'); INK = C('#03050f'); MID = C('#24427e'); WET = C('#1a4aa6'); SLUSH = C('#2aa0f2'); SLUL = C('#a6e8ff'); CHER = C('#c3122f'); CHED = C('#6a0620'); CHEL = C('#ff6a72'); WHITE_ = C('#f2f7fc'); SHD = C('#9db9d8'); FACE = C('#d3e6f2'); FACEL = C('#ffffff'); RED = C('#e2203c'); GLOW = C('#6fe6ff'); ICE = C('#86cdf2'); ICEL = C('#e2f7ff'); FROST = C('#a9c8ea'); DEEP = C('#0c1f5c')
    m.keep_col(WHITE_, FACE, RED); m.wsmooth = 40; m.cavity = 0.55; m.hue = 0.06; m.ao = 0.45; m.cool = 0.14; I_ = 'srfw_ice'; S_ = 'srfw_paper'; W_ = I_; B_ = 'srfw_bone'      # six stuffs: linen frozen stiff (no weave left to see), ice, bone, clear ice and two lights
    NS = 6; ang = [rad(-90 + 60 * i) for i in range(NS)]                    # 0 = the front
    HC = V((0, -0.14, 2.82)); K = 1.32; hq = lambda x, y, z: HC + V((x, y, z)) * K; hr = lambda *r: tuple(x * K for x in r)                      # the head, drawn big: it has to be read from the ceiling
    m.bone('base', (0, 0.02, 1.5)); m.bone('body', (0, 0.02, 1.5), 'base'); m.bone('chest', (0, 0.02, 1.78), 'body'); m.bone('neck', (0, 0.0, 2.22), 'chest'); m.bone('head', (0, -0.04, 2.46), 'neck'); m.bone('jaw', hq(0, 0.02, -0.075), 'head'); m.bone('pool', (0, 0, 0))
    EY = {sx: hq(sx * 0.082, -0.142, 0.04) for sx in (1, -1)}; m.bone('eyes', hq(0, -0.14, 0.04), 'head'); m.bone('lidL', EY[1], 'head'); m.bone('lidR', EY[-1], 'head'); m.bone('tongue', hq(0.03, -0.13, -0.17), 'jaw'); m.bone('spill', (0, 0, 0))
    for i, a in enumerate(ang):
        m.bone('sk%d' % i, (0.34 * math.cos(a), 0.3 * math.sin(a), 1.02), 'base'); m.bone('hm%d' % i, (0.62 * math.cos(a), 0.56 * math.sin(a), 0.48), 'sk%d' % i)
    HB = HC + V((0, 0.44, 0.44)); HBO = HB - HC; hn = V((0, -0.97, 0.243)).normalized(); F = frame_zy(hn, (0, 0, 1)); RH = 0.84; m.bone('halo', HB, 'neck'); m.bone('ring', HB, 'halo'); m.bone('seam', HB, 'ring')
    WR = V((0, 0.02, 3.2)); ringp = lambda v: min(((v - (HB + F @ V((math.sin(rad(a)), math.cos(rad(a)), 0)) * (RH - 0.1))).length for a in range(-110, 111, 11)))
    def bounce(v, c, k=0.75, far=0.5): return mix(c, C('#4fe2ff'), k * max(0.0, 1 - ringp(v) / far) ** 1.4)      # what the halo throws on whatever stands near it
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('wing' + s_, WR + V((sx * 0.1, 0, 0)), 'head'); m.bone('tip' + s_, WR + V((sx * 0.6, 0.0, 0.2)), 'wing' + s_)
    for i, p in enumerate(((0, 0.2, 2.8), (0, 0.34, 2.1), (0, 0.5, 1.5))): m.bone('veil%d' % i, p, 'head' if i == 0 else 'veil%d' % (i - 1))
    # long arms with an elbow you can see: one offers the cup, the other holds the machine well out from her side
    AR = {1: [V((0.25, 0.0, 2.03)), V((0.75, 0.08, 1.74)), V((0.74, -0.52, 1.93))], -1: [V((-0.25, 0.0, 2.03)), V((-0.78, 0.1, 1.8)), V((-1.0, -0.46, 2.05))]}
    for sx, s_ in ((1, 'L'), (-1, 'R')): m.bone('arm' + s_, AR[sx][0], 'chest'); m.bone('fore' + s_, AR[sx][1], 'arm' + s_); m.bone('hand' + s_, AR[sx][2], 'fore' + s_); m.bone('bl' + s_, AR[sx][1].lerp(AR[sx][2], 0.72) + V((0, 0, -0.1)), 'fore' + s_)
    HR = V((-1.03, -0.7, 2.03)); LK = 0.34; m.bone('ch1', HR, 'handR'); m.bone('ch2', HR + V((0, 0, -LK)), 'ch1'); m.bone('cen', HR + V((0, 0, -2 * LK)), 'ch2'); m.bone('pad', HR + V((0, 0, -1.2)), 'cen')
    m.bone('fist', HR, 'handR'); m.bone('open', HR, 'handR')                   # the hand that holds the chain, and the one that has let go
    m.bone('ln1', HR, 'ch1'); m.bone('ln2', HR + V((0, 0, -LK)), 'ch2')         # the links alone: they stretch, what hangs on them does not
    for k in range(3): m.bone('br%d' % k, HR + V((0, 0, -0.98)), 'cen')
    PK = V((0, 0.05, 1.32)); m.bone('arc', PK); m.bone('jet', PK); m.bone('spl', PK)   # the swing's smear, its splash and the thrown slush wait pea-sized inside the habit
    WK = V((0, 0.1, 0.03)); NW = 4
    for i in range(NW): m.bone('wk%d' % i, WK)                                 # patches that freeze behind her as she goes

    def w_hab(p):
        out = {}; a = (math.atan2(p.y, p.x) - ang[0]) / math.tau * NS % NS; i = int(a) % NS; f = a - int(a); f = f * f * (3 - 2 * f)
        t1 = 1 - seg(p.z, 0.8, 1.35); t2 = 1 - seg(p.z, 0.2, 0.8); up = seg(p.z, 1.5, 1.85); bs = 1 - seg(p.z, 1.15, 1.6)
        out['chest'] = up; out['body'] = (1 - up) * (1 - t1) * (1 - bs); out['base'] = (1 - up) * (1 - t1) * bs
        for k, q in ((i, 1 - f), ((i + 1) % NS, f)):
            out['sk%d' % k] = t1 * (1 - t2) * q; out['hm%d' % k] = t1 * t2 * q
        return {k: v for k, v in out.items() if v > 0.01} or {'body': 1.0}
    # ---- the habit: black ice. Seven folds with a hard pale ridge each, valleys nearly black, chipped flat between
    NF = 7; ZS = [2.26, 2.2, 2.06, 1.88, 1.68, 1.57, 1.46, 1.33, 1.18, 1.0, 0.8, 0.52]; KA_ = [0, 0.035, 0.2, 0.42, 0.6, 0.8, 0.965]; rc = random.Random(9)
    R_ = lambda z: float(np.interp(z, [0.4, 0.8, 1.15, 1.48, 1.68, 1.86, 2.02, 2.2, 2.26], [0.76, 0.6, 0.47, 0.35, 0.295, 0.3, 0.29, 0.14, 0.02])); AF = lambda z: float(np.interp(z, [0.5, 1.0, 1.45, 1.7, 1.95, 2.1], [0.34, 0.33, 0.26, 0.12, 0.05, 0.0]))
    def rid(x): return max(0.0, 1 - 2 * abs(x - round(x))) ** 1.35              # 1 on a ridge, 0 in the valley
    def hab_r(x, z): return R_(z) * (1 + AF(z) * (rid(x + 0.035 * math.sin(z * 5)) - 0.45))
    jit_ = {}
    def hab(x, z):
        a = rad(-90 + 180 / NF + 360 * x / NF + 5 * math.sin(z * 2.6 + 1.3 * (round(x) % NF))); k = (round((x % NF) * 1000), round(z * 1000)); flat = 0.2 < x % 1 < 0.85 and 0.6 < z < 1.6; j, dz = jit_.setdefault(k, (rc.uniform(-1, 1) * 0.016 * flat, 0.03 * rc.uniform(-1, 1) * flat)); r_ = hab_r(x, z) + j
        return V((r_ * math.cos(a), r_ * 0.93 * math.sin(a), z + dz))
    HOT = V((-0.98, -0.68, 0.95)); red_ = lambda p: 0.62 * max(0.0, 1 - (p - HOT).length / 0.95) ** 1.1      # the machine shines on whatever is next to it
    def hcol(x, z):
        k = rid(x); lo = seg(z, 1.2, 0.55); c = mix(NAVD, NAVY, seg(k, 0.0, 0.5)); c = mix(c, MID, 0.55 * seg(k, 0.35, 0.95) * (1 - 0.6 * lo)); c = mix(c, C('#3f86d8'), 0.18 * max(0, math.sin(z * 13 + round(x) * 2.1)) ** 4 * k)
        if k > 0.985: c = mix(C('#7fc4f0'), C('#dff6ff'), 0.4 + 0.6 * seg(z, 1.9, 1.2)) if z < 2.0 else mix(NAVY, FROST, 0.5)
        return mix(c, C('#c01a2c'), red_(hab(x, z)))
    US = [i + q for i in range(NF) for q in KA_]; grid(m, hab, [i + q for i in range(NF) for q in (0, 0.2, 0.42, 0.6, 0.8)], ZS[:6], NAVY, S_, hcol, w_hab, thr=24); grid(m, hab, US, ZS[5:], NAVY, I_, hcol, w_hab, thr=38)
    # clear ice over three of the valleys, and what is in it
    def window(x0, z0, z1, item):
        mid = hab(x0, (z0 + z1) / 2); a = math.atan2(mid.y, mid.x); zc = (z0 + z1) / 2; o = V((math.cos(a), math.sin(a), 0)); wt = w_hab(o * 0.45 + V((0, 0, zc)))
        FR = Fr(o * (hab_r(x0, zc) + 0.075) + V((0, 0, zc)), (-9, 0, math.degrees(a) + 90)); k0 = len(m.pieces); item(FR)
        for pc in m.pieces[k0:]: pc['w'] = [wt] * len(pc['v']); pc['aok'] = 0.0; pc['vc'] = [mix(c, C('#2a6fd0'), 0.22) for c in pc.get('vc') or [pc['col']] * len(pc['v'])]
        def pane(u, v):
            z = z0 + (z1 - z0) * v; e = 0.1 + 0.05 * math.sin(v * 9 + x0) + 0.12 * (1 - math.sin(math.pi * min(1, max(0, 0.12 + 0.76 * v)))); p = hab(x0 - 0.5 + e, z).lerp(hab(x0 + 0.5 - e, z), u); return p + o * (0.03 + 0.035 * math.sin(math.pi * u) + 0.012 * math.sin(v * 7 + u * 5))
        edge = lambda u, v: 1.0 if u in (0, 1) or v in (0, 1) else 0.0; al = {}; pc = m.sheet(pane, 4, 4, 0.018, C('#8fd0f6'), 'body', mat=GLASS, thr=22, vc=lambda u, v: C('#a9dcf8') if edge(u, v) else mix(C('#1c62c8'), C('#6fbcf2'), 0.5 + 0.5 * math.sin(u * 9 + v * 5)), wfn=lambda u, v: w_hab(pane(u, v)))
        for i, (u, v) in enumerate([(i / 4, j / 4) for i in range(5) for j in range(5)] * 2): al[tuple(round(c, 4) for c in pc['v'][i])] = 0.85 if edge(u, v) else 0.36 if i < 25 else 0.1
        clear(m, pc, lambda q: al.get(tuple(round(c, 4) for c in q), 0.3), 1.15)
        for i in range(3): p, q = pane(0.2 + 0.25 * i, 0.12 + 0.2 * i), pane(0.42 + 0.2 * i, 0.5 + 0.17 * i); f_ = m.fin([p + o * 0.012, p.lerp(q, 0.5) + V((0.03, 0, 0.03)) + o * 0.012, q + o * 0.012, p.lerp(q, 0.5) + V((0.012, 0, -0.01)) + o * 0.012], 0.003, WHITE_, 'body', mat=GLASS); f_['w'] = [wt] * len(f_['v']); clear(m, f_, 0.7, 1.3)
    def tag(Q):
        Y = C('#ffc81e'); m.fin([Q.p(x, 0, z) for x, z in ((-0.085, -0.17), (0.085, -0.17), (0.085, 0.08), (0.04, 0.15), (-0.04, 0.15), (-0.085, 0.08))], 0.016, Y, 'body', mat=W_); m.bx(Q.p(0, -0.014, 0.025), (0.13, 0.008, 0.04), RED, 'body', rot=Q.R.to_4x4(), mat=W_, bevel=0)
        for i, w in enumerate((0.11, 0.07, 0.1)): m.bx(Q.p(0.01 * (i - 1), -0.014, -0.045 - 0.04 * i), (w, 0.008, 0.017), C('#1b1b2c'), 'body', rot=Q.R.to_4x4(), mat=W_, bevel=0)
    def lid_(Q):
        R3 = Q.R @ Euler((0.25, 0.2, 0)).to_matrix(); pc = m.lathe([(0, 0.03), (0.035, 0.03), (0.04, 0.005), (0.1, 0.0), (0.112, 0.014), (0.118, -0.012), (0, -0.012)], WHITE_, 'body', base=Q.p(0, 0, 0.03), axis=R3 @ V((0, -1, 0)), n=12, mat=W_, thr=35)
        for i in range(5): d = R3 @ V((0.35, -0.2, 1)).normalized(); a = Q.p(0, 0, 0.03) - d * 0.22; m.cone(a + d * 0.085 * i, a + d * 0.085 * (i + 1), 0.02, 0.02, RED if i % 2 else WHITE_, 'body', n=5, mat=W_, cap=False)
    def pea(Q):
        for i in range(8): a = math.tau * i / 8; m.bx(Q.p(0.085 * math.cos(a), 0, 0.04 + 0.12 * math.sin(a)), (0.045,) * 3, C('#ff4a5c') if i % 2 else C('#ffd0d8'), 'body', rot=(20 * i, 40, 30 * i), mat=W_, bevel=0)
        m.bx(Q.p(0, 0, -0.17), (0.026, 0.02, 0.15), C('#ffd76a'), 'body', rot=Q.R.to_4x4(), mat=W_, bevel=0); m.bx(Q.p(0, 0, -0.15), (0.09, 0.02, 0.026), C('#ffd76a'), 'body', rot=Q.R.to_4x4(), mat=W_, bevel=0)
    window(0.5, 0.92, 1.42, lid_); window(NF - 1.5, 0.92, 1.42, tag); window(2.5, 0.9, 1.4, pea)
    # ---- from the knee down it runs: thick lobes of slush, one over the other, with a heavy drip at the end of each
    LB = []; rl = random.Random(4)
    # each layer: (top, radius there, mean hem, radius there, fingers, phase); a finger is where it ran on before it set
    LAY = ((1.0, 0.5, 0.63, 0.7, 8, 0.3), (0.7, 0.64, 0.33, 0.87, 9, 0.75), (0.42, 0.8, 0.02, 1.02, 11, 0.1))
    fk_ = [[(rl.uniform(0.5, 1.25), rl.uniform(-0.2, 0.2), rl.uniform(0.75, 1.3)) for _ in range(l[4])] for l in LAY]
    def finger(q, a):                                                          # (how far it ran, how fat it is) at angle a
        n = LAY[q][4]; x = (a / math.tau + LAY[q][5] / n) * n; best = (0.0, 0.0)
        for j in range(int(x) - 1, int(x) + 3):
            L, o, w = fk_[q][j % n]; k = max(0.0, 1 - (abs(x - j - o) / (0.52 * w)) ** 2.2)
            if k * L > best[0]: best = (k * L, k)
        return best
    def syrup(p, n=0.0):
        """(how much cherry syrup, how thin): it has run out from under the stole, wider the lower it gets, and off the machine at her side, dark at the source and pink where it gives out."""
        a = math.atan2(p.y, p.x); lo = seg(p.z, 0.95, 0.05); w = 0.4 + 0.42 * lo; x = abs(math.remainder(a + math.pi / 2, math.tau)) / w + 0.3 * n; k = seg(1.25 - x, 0.0, 0.45) * seg(p.z, 1.0, 0.8)
        h = 1 - math.hypot(p.x - HOT.x * 0.8, p.y - HOT.y * 0.8) / 0.55 + 0.22 * n; k2 = seg(h, 0.05, 0.45) * seg(p.z, 0.85, 0.5); return max(k, k2), min(1.0, max(0.0, 1 - max(seg(1.2 - x, 0.1, 0.9), 0.9 * seg(h, 0.15, 0.7)) + 0.15 * lo))
    LV = [0.0, 0.3, 0.58, 0.78, 0.9, 0.98, 1.0]; NC_ = 32; rg = [[rl.uniform(-1, 1) for _ in LV] for _ in range(NC_ * 3)]
    for q, (z0, r0, z1, r1, n_, ph) in enumerate(LAY):
        def layer(u, v, q=q, z0=z0, r0=r0, z1=z1, r1=r1):                       # hangs from under the one above, swells to a fat rolled edge, and turns in under itself
            a = math.tau * u; L, k = finger(q, a); j = LV.index(v); hem = max(0.035, z1 + 0.09 - 0.25 * L); z = z0 + (hem - z0) * (v if j < 6 else 1.0) + (0.045 if j == 6 else 0) + 0.02 * math.sin(a * 5 + q) * (1 - v)
            r_ = r0 + (r1 - r0) * min(1.12, (z0 - z) / (z0 - z1)) + (0.02, 0.035, 0.05, 0.09, 0.12, 0.085, -0.09)[j] * (0.4 + 0.6 * k) + 0.011 * rg[int(round(u * NC_)) % NC_ + NC_ * q][j] * (0 < j < 6); return V((r_ * math.cos(a), r_ * 0.93 * math.sin(a), z))
        def lcol(u, v, q=q):
            L, k = finger(q, math.tau * u); j = LV.index(v); n = rg[int(round(u * NC_)) % NC_ + NC_ * q][j]      # dark where it leaves the robe, milky and pale by the time it gets to the rim, and the rim itself frozen white in broken lengths
            # three values, one to a layer: the habit runs out in near black, then milky slush, then slush so pale it is almost snow; every rim frozen white
            c = ((C('#050a1e'), C('#081232'), C('#0e2150'), C('#1f4a86'), C('#a9d6ee'), C('#f4fbff'), C('#0a1640')), (C('#1d3f74'), C('#4a7fb0'), C('#7fb4d6'), C('#a9d2e8'), C('#e4f4fb'), C('#ffffff'), C('#1c3a70')), (C('#3c6fa4'), C('#86b6d6'), C('#b4d8ea'), C('#d6ecf6'), C('#ffffff'), C('#ffffff'), C('#1c3a70')))[q][j]
            c = mix((C('#060c24'), C('#3a6da2'), C('#79a9cc'))[q], c, 0.35 + 0.65 * k) if j < 4 else mix((C('#2a5c9c'), C('#8fbfdc'), C('#c4e0ee'))[q], c, 0.5 + 0.5 * k) if j < 6 else c
            c = mix(c, C('#ffffff'), 0.4 * max(0, n - 0.4) * (0 < j < 6) * (q > 0))
            if j < 6: s_, d_ = syrup(layer(u, v), n); c = mix(c, mix(C('#b80f30'), C('#f7a3b8'), d_), s_ * (0.95 if j < 5 else 0.7))
            return c
        grid(m, layer, [i / NC_ for i in range(NC_)], LV, SLUSH, I_, lcol, w_hab, thr=58)
        if q:                                                                   # the frozen edge itself: a bright bead of ice along it, broken off here and there
            run_ = []
            for i in range(NC_ + 1):
                u = (i % NC_) / NC_; on = math.sin(math.tau * u * 7 + 2.1 * q) + 0.8 * math.sin(math.tau * u * 17 + q) > -0.75 and i < NC_
                if on: a_ = layer(math.floor(u * NC_) / NC_, 0.98); b__ = layer(math.ceil(u * NC_) / NC_ % 1, 0.98); p_ = a_; run_.append(p_ + V((p_.x, p_.y, 0)).normalized() * 0.012 + V((0, 0, 0.012)))
                elif len(run_) > 2: pc = m.tube(run_, [0.006] + [0.034 + 0.01 * math.sin(3 * k) for k in range(len(run_) - 2)] + [0.006], C('#dff4ff'), 'body', fuse=None, mat=GLASS, n=3, sub=1); pc['w'] = [w_hab(v) for v in pc['v']]; clear(m, pc, 0.95, 2.2); run_ = []
                else: run_ = []
        for j in range(n_): a = math.tau * (j + fk_[q][j][1] - ph) / n_; u = round(a / math.tau * NC_) / NC_ % 1; LB.append((layer(u, 0.98), a, q))
    for p, a_, q in LB[:17:2]: pc = icicle(m, p + V((-0.05 * math.cos(a_), -0.05 * math.sin(a_), 0.0)), (0.1 * math.cos(a_), 0.1 * math.sin(a_), -1), 0.22, 0.045, 'body', C('#3f9cf0'), ICEL, n=4); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(9):                                                        # the edge where ice turns to slush: a fringe of teeth
        a = math.tau * (i + 0.5) / 9; x = ((math.degrees(a) + 90 - 180 / NF) / 360 * NF) % NF; p = hab(x, 1.03) + V((math.cos(a), math.sin(a), 0)) * 0.03; pc = icicle(m, p, (0.25 * math.cos(a), 0.25 * math.sin(a), -1), 0.17 + 0.12 * (i % 3) / 2, 0.045, 'body', C('#dff6ff'), C('#5fb8f0'), n=4); pc['w'] = [w_hab(p)] * len(pc['v'])
    # ---- the slush it stands in: a wide thin puddle, dark in the middle, one crisp rim of foam, cherry stirred in
    g = m.group('pool', voxel=0.032, tris=900, smooth=2); rim = lambda a: 1.19 + 0.07 * math.sin(3 * a + 1) + 0.05 * math.sin(7 * a) + 0.03 * math.sin(13 * a + 2)
    m.fin([(rim(math.tau * i / 40) * math.cos(math.tau * i / 40), rim(math.tau * i / 40) * math.sin(math.tau * i / 40) * 0.95, 0.03) for i in range(40)], 0.075, SLUSH, 'pool', fuse=g, mat=I_); m.ell((0, 0, 0.02), (1.02, 0.96, 0.11), SLUSH, 'pool', fuse=g, mat=I_)
    m.sculpt(g, s_lumps(13, 0.04, seed=2)); m.sculpt(g, s_lumps(27, 0.02, seed=6)); m.sculpt(g, s_planes(19, 0.026, seed=3))
    def stir(P_, C_):
        a = np.arctan2(P_[:, 1] / 0.95, P_[:, 0]); r = np.hypot(P_[:, 0], P_[:, 1] / 0.95) / (1.19 + 0.07 * np.sin(3 * a + 1) + 0.05 * np.sin(7 * a) + 0.03 * np.sin(13 * a + 2)); up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; g_ = vnoise(P_, 24, 5)
        C_ = up_(C('#5f9cc8'), sstep(r, 1.0, 0.86)); C_ = up_(C('#2a5f9a'), sstep(r, 0.86, 0.68)); C_ = up_(C('#b8def0'), 0.6 * sstep(g_, 0.25, 0.6) * sstep(r, 0.95, 0.8))
        run = [syrup(V(p), 0.6 * float(q)) for p, q in zip(P_, g_)]; ks = np.array([k for k, _ in run]); th = np.array([d for _, d in run])[:, None]; C_ = C_ + (np.array(C('#c0143a')) * (1 - th) + np.array(C('#ee8ca6')) * th - C_) * (0.95 * ks * sstep(r, 1.0, 0.95))[:, None]
        C_ = up_(C('#c81a3c'), 0.7 * sstep(np.sin(3 * a + 9 * r + 1.2 * vnoise(P_, 3, 8)), 0.72, 0.95) * sstep(r, 0.68, 0.78) * sstep(r, 0.93, 0.88)); return up_(C('#f2fbff'), sstep(r + 0.02 * g_, 0.905, 0.94))
    m.pattern(g, stir); rnd = random.Random(5)
    for i in range(10):                                                       # cubes nobody finished, half gone under
        a = math.tau * (i + rnd.random() * 0.8) / 10; r_ = rnd.uniform(0.98, 1.08); s = rnd.uniform(0.085, 0.125); m.bx((r_ * math.cos(a), r_ * math.sin(a) * 0.95, 0.05 + s * 0.16), (s, s, s), (C('#bfeaff'), ICE, C('#5fb8f0'), CHEL)[(i * 5) % 7 % 4], 'pool', rot=(rnd.uniform(18, 60), rnd.uniform(15, 55), rnd.uniform(0, 90)), mat=I_, bevel=0)
    # five waves that froze as they broke, counted from the front to the back. Their feet go through the floor: grown tall they still show no underside
    CRS = ((-38, 0.55), (222, 0.62), (14, 0.9), (166, 0.9), (90, 1.2))
    for k, (deg, H_) in enumerate(CRS):
        a0 = rad(deg); m.bone('cr%d' % k, (0.8 * math.cos(a0), 0.76 * math.sin(a0), 0.0))
        for j in range(4):
            a = a0 + (j - 1.5) * 0.21; c, s = math.cos(a), math.sin(a) * 0.95; h = H_ * (0.5, 1.0, 0.72, 0.36)[j if k % 2 else 3 - j]; o = V((c, s, 0)); p0 = o * 0.88 + V((0, 0, -0.18)); w = 0.095 + 0.04 * h
            pts = [p0, p0 + o * h * 0.1 + V((0, 0, h * 0.42 + 0.1)), p0 + o * h * 0.22 + V((0, 0, h * 0.8 + 0.16)), p0 + o * h * 0.5 + V((0, 0, h + 0.18))]
            pc = m.tube(pts, [w, w * 0.85, w * 0.5, 0.004], ICE, 'cr%d' % k, fuse=None, mat=I_, n=5, sub=1, thr=15); pc['vc'] = [mix(mix(C('#0a1f5a'), C('#2f96ea'), min(1, max(0, v.z) / (h * 0.75))), C('#d8f7ff'), min(1, max(0, v.z / h - 0.42) * 2.2)) for v in pc['v']]
    # what she leaves behind on the move: a skin of slush that throws up a spray of ice as it freezes, then sinks
    KW = 0.05
    for i in range(NW):
        bn = 'wk%d' % i; rw = random.Random(50 + i); sp_ = lambda a: 0.34 + 0.07 * math.sin(3 * a + i) + 0.04 * math.sin(5 * a + 2 * i)
        pc = m.lathe([(1, 0.0), (0.86, 0.05), (0.72, 0.035), (0, 0.03)], SLUSH, bn, n=12, mat=I_, thr=70); pc['vc'] = [C('#eefaff') if 0.8 < math.hypot(v.x, v.y) < 0.95 else mix(WET, SLUSH, 0.5) if math.hypot(v.x, v.y) < 0.8 else C('#bfe4fa') for v in pc['v']]; pc['v'] = [WK + V((v.x * sp_(math.atan2(v.y, v.x)), v.y * 1.25 * sp_(math.atan2(v.y, v.x)), v.z)) * KW for v in pc['v']]
        for j in range(3):
            a = math.tau * (j + rw.uniform(-0.2, 0.2)) / 3; o = V((math.cos(a), math.sin(a), 0)); h = (0.62, 0.34, 0.5, 0.26, 0.42)[(j + i) % 5]; crystalish(m, WK + o * 0.13 * KW, (o * 0.45 + V((0, 0.25, 1))), h * KW, 0.075 * KW, bn, C('#1450b8'), C('#4fb4f4'), C('#eafaff'), I_, 5)
    # ---- a scapular of cherry slush down the front, frozen in folds, frosted at the edge
    def scap(u, v):
        x = (u - 0.5) * 2; z = 2.08 - 1.4 * v; r_ = np.interp(z, [0.4, 0.8, 1.15, 1.48, 1.68, 1.86, 2.08], [0.9, 0.72, 0.56, 0.415, 0.325, 0.335, 0.32]); a = rad(-90) + x * (0.56 - 0.15 * v); r_ += (0.012 + 0.05 * v) * math.cos(x * 8.2 + 0.7 * math.sin(3 * v)) + 0.02 * v
        return V((r_ * 1.09 * math.cos(a), r_ * 1.03 * math.sin(a) - 0.02, z - 0.07 * math.sin(u * 19) * v))
    def scol(u, v):
        x = (u - 0.5) * 2; f = math.cos(x * 8.2 + 0.7 * math.sin(3 * v)); c = mix(mix(CHED, CHER, min(1, v * 1.7)), CHEL, max(0, v - 0.7) * 1.4); c = mix(dark(c, 0.4), c, 0.5 + 0.5 * f)
        return mix(C('#f0b83c'), C('#fff0b8'), 0.5 + 0.5 * math.sin(v * 23)) if u < 0.072 or u > 0.928 else c
    UB = [0, 0.07, 0.085, 0.17, 0.27, 0.36, 0.45, 0.55, 0.64, 0.73, 0.83, 0.915, 0.93, 1.0]; ub = lambda u: float(np.interp(u, [i / 13 for i in range(14)], UB))      # a gold braid down each side makes a vestment of it
    m.sheet(lambda u, v: scap(ub(u), v), 13, 7, 0.055, CHER, 'body', mat=S_, wfn=lambda u, v: w_hab(scap(ub(u), v)), vc=lambda u, v: scol(ub(u), v), flip=False, thr=70)
    m.sheet(scap, 12, 7, 0.055, CHER, 'body', mat=S_, wfn=lambda u, v: w_hab(scap(u, v)), vc=scol, flip=False, thr=70)
    # the sign of her order: a snowflake that is also a cross, cut from six price tags
    def emb(x, z, o=0.0): r_ = float(np.interp(z, [0.8, 1.15, 1.48, 1.68], [0.78, 0.615, 0.465, 0.38])) * 1.04 + 0.03 + o; a = rad(-90) + x / r_; return V((r_ * math.cos(a), r_ * math.sin(a), z))
    EZ = 1.24; ew = w_hab(emb(0, EZ))
    def flat(pts, col, o, th=0.012): pc = m.fin([emb(x, z, o) for x, z in pts], th, col, 'body', mat=W_); pc['w'] = [ew] * len(pc['v']); return pc
    flat([(0.042 * math.sin(rad(60 * i + 30)), EZ + 0.042 * math.cos(rad(60 * i + 30))) for i in range(6)], C('#ffffff'), 0.001)
    for i in range(6):                                                         # six arms alike: a stalk, one pair of barbs, and a price tag at the end with its corners cut and a hole for the string
        a = rad(60 * i); w = 0.05; Q = lambda s, t, a=a: (s * math.cos(a) + t * math.sin(a), EZ + t * math.cos(a) - s * math.sin(a)); flat([Q(-0.017, 0.02), Q(0.017, 0.02), Q(0.017, 0.14), Q(-0.017, 0.14)], C('#ffffff'), 0.0)
        flat([Q(-0.02, 0.128), Q(0.02, 0.128), Q(w, 0.155), Q(w, 0.262), Q(-w, 0.262), Q(-w, 0.155)], C('#ffffff'), 0.002)
        for sg in (1, -1): flat([Q(sg * 0.012, 0.06), Q(sg * 0.012, 0.084), Q(sg * 0.05, 0.118), Q(sg * 0.062, 0.1)], C('#ffffff'), 0.0)
        for poly, c_ in (([(0.017 * math.cos(math.tau * j / 6), 0.158 + 0.017 * math.sin(math.tau * j / 6)) for j in range(6)], '#7a0a20'), ([(-0.034, 0.19), (-0.034, 0.208), (0.034, 0.208), (0.034, 0.19)], '#16204a'), ([(-0.034, 0.22), (-0.034, 0.246), (0.012, 0.246), (0.012, 0.22)], '#e2203c')):      # the hole, a bar, a price
            vs_ = [emb(*Q(s, t), 0.0105) for s, t in poly]; n_ = (vs_[1] - vs_[0]).cross(vs_[2] - vs_[0]); f_ = list(range(len(vs_))); m.pieces.append(dict(v=vs_, f=[f_ if n_.y < 0 else f_[::-1]], col=C(c_), bone='body', mat=W_, fuse=None, thr=40, tint=m.tint, aok=0.0, w=[ew] * len(vs_)))
    for i in range(7):
        p = scap((i + 0.5) / 7, 1.0); pc = icicle(m, p, (0, -0.12, -1), 0.13 + 0.1 * (i % 3), 0.045, 'body', CHER, CHEL); pc['w'] = [w_hab(p)] * len(pc['v'])
    for i in range(13):
        a = math.tau * i / 13
        if math.sin(a) > 0.2: continue                                        # the veil lies on the back of the belt
        p = V((0.325 * math.cos(a), 0.3 * math.sin(a) - 0.01, 1.66 - 0.05 * max(0, -math.sin(a)))); m.bx(p, (0.075, 0.075, 0.075), ICEL if i % 2 else ICE, 'body', rot=(20 * i, 33 * i, 47 * i), mat=I_, bevel=0)
    m.bone('ros', (0.29, -0.28, 1.6), 'body')                                 # the rosary: ice cubes, and two crossed scoops of a paddle for a cross
    for i in range(6): m.bx((0.31 + 0.02 * i, -0.36 - 0.025 * i, 1.52 - 0.085 * i), (0.055,) * 3, ICEL if i % 2 else ICE, 'ros', rot=(30 * i, 20, 40 * i), mat=I_, bevel=0)
    m.bx((0.43, -0.54, 0.95), (0.045, 0.03, 0.2), ICEL, 'ros', rot=(-14, 0, 0), mat=I_, bevel=0); m.bx((0.43, -0.54, 0.985), (0.14, 0.03, 0.045), ICEL, 'ros', rot=(-14, 0, 0), mat=I_, bevel=0)
    def straw3(a, b_, bone, r_=0.022, k=7):
        a, b_ = V(a), V(b_)
        for i in range(k): m.cone(a.lerp(b_, i / k), a.lerp(b_, (i + 1) / k), r_, r_, WHITE_ if i % 2 == 0 else RED, bone, n=6, mat=W_, cap=i in (0, k - 1))
    # ---- sleeves: a tight one to the wrist, sloped off the shoulder and sharp at the elbow, and over it a bell that hangs half a metre and drips
    dg = [((['ros'], (0.43, -0.53, 0.87)), dict(freq=1.2, damp=0.25, lim=30))]
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        sh, el, wr = AR[sx]; g = m.group('slv' + s_, voxel=0.018, tris=460, smooth=3); d1 = (el - sh).normalized(); d2 = (wr - el).normalized()
        m.tube([sh + V((-sx * 0.1, 0, 0.06)), sh + d1 * 0.12, sh.lerp(el, 0.6), el], [0.135, 0.14, 0.105, 0.084], NAVY, 'arm' + s_, fuse=g, mat=S_, n=10); m.ell(el + (d1 - d2).normalized() * 0.045, (0.07, 0.07, 0.07), NAVY, 'fore' + s_, fuse=g, mat=S_)
        m.tube([el, el.lerp(wr, 0.5), wr], [0.082, 0.068, 0.052], NAVY, 'fore' + s_, fuse=g, mat=S_, n=10)
        def coil(P_, sh=sh, d1=d1, el=el, sx=sx):                               # folds that wind down the arm from the shoulder, tightest at the elbow
            q = P_ - np.array(sh); t = q @ np.array(d1); s1 = V((0, 1, 0)); s2 = d1.cross(s1).normalized(); a = np.arctan2(q @ np.array(s2), q @ np.array(s1)); L = (el - sh).length; k = t / L; w = np.sin(k * 27 + 2.1 * np.cos(a + 0.6 * sx) + 1.1 * np.sin(2 * a + 9 * k)); return np.sign(w) * np.abs(w) ** np.where(w > 0, 1.0, 0.6), np.clip(k, -0.2, 1.4)      # pressed together, never rings: each fold runs askew and into the next
        def swrap(P_, N_, coil=coil): w, t = coil(P_); return 0.0145 * np.where(w > 0, w, 1.5 * w) * sstep(t, 0.0, 0.3)
        def spaint(P_, C_, coil=coil):
            w, t = coil(P_); up_ = lambda c, k: C_ + (np.array(c) - C_) * np.clip(k, 0, 1)[:, None]; C_ = up_(C('#26407c'), np.ones(len(P_))); C_ = up_(C('#0a1230'), 0.8 * sstep(w, -0.1, -0.9)); C_ = up_(C('#5a80ba'), 0.7 * sstep(w, 0.1, 0.95)); return up_(C('#dcecf8'), 0.9 * sstep(t + 0.1 * w, 0.75, 0.0) ** 1.3)
        m.sculpt(g, swrap); m.pattern(g, spaint); m.paint(el + (d1 - d2).normalized() * 0.09, (0.09, 0.09, 0.09), C('#bfe2fa'), 0.8, group=g)
        side = d2.cross(V((0, 0, 1))).normalized(); upv = side.cross(d2).normalized(); A0 = el.lerp(wr, 0.3); L0 = (wr - el).length * 0.76; drop = 0.5 if sx < 0 else 0.44
        def bell(u, v, A0=A0, side=side, upv=upv, d2=d2, L0=L0, drop=drop, sx=sx):
            a = math.tau * u; dn = max(0.0, -math.sin(a)); r_ = 0.085 + 0.13 * v ** 1.3; fold = 0.018 * v * math.cos(a * 7 + 1); h = drop * v ** 1.5 * dn ** 1.6 * (1 + 0.1 * math.sin(a * 5 + sx)) + 0.035 * v ** 5 * (max(0.0, math.sin(a * 9 + 1.4 * math.sin(2 * a) + sx)) ** 2 + 0.4 * math.sin(a * 23))
            return A0 + d2 * (L0 * v - 0.1 * v * dn) + side * ((r_ + fold) * math.cos(a) * (1 - 0.25 * v * dn)) + upv * ((r_ + fold) * math.sin(a)) * (1 if math.sin(a) > 0 else 0.7) + V((0, 0, -h))
        def bw(u, v, s_=s_, A0=A0):
            k = seg(v, 0.35, 0.95) * max(0.0, -math.sin(math.tau * u)) ** 0.7; return {'fore' + s_: 1 - k, 'bl' + s_: k} if k > 0.01 else {'fore' + s_: 1.0}
        def bcol(u, v):
            dn = max(0.0, -math.sin(math.tau * u)); f = 0.5 + 0.5 * math.cos(math.tau * u * 7 + 1); c = mix(mix(NAVD, NAVY, 0.35 + 0.65 * f), MID, 0.5 * f * v); c = mix(c, SLUSH, seg(v, 0.55, 0.92) * (0.35 + 0.6 * dn)); return mix(SLUL, WHITE_, 0.4) if v > 0.97 else c
        pc = m.sheet(bell, 21, 5, 0.022, NAVY, 'fore' + s_, mat=S_, closed=True, wfn=bw, vc=bcol, thr=60, back=0.45)
        for i in range(5): u = 0.57 + 0.36 * i / 4; p = bell(u, 1.0); icicle(m, p, (0, -0.05, -1), (0.12, 0.2, 0.29, 0.17, 0.12)[i], 0.03, 'bl' + s_, C('#9fe0ff'), ICEL, n=4)
        dg.append(((['bl' + s_], tuple(m.bones['bl' + s_][0] + V((0, 0, -0.45)))), dict(freq=1.5, damp=0.3, lim=62)))
        m.tube([wr - d2 * 0.06, wr + d2 * 0.05, wr + d2 * 0.12], [0.036, 0.048, 0.044], FACE, 'hand' + s_, fuse=None, mat=I_, n=7, sub=1)
    FN = C('#6fb0dc'); fing = lambda pts, bone, r_=0.021, k=1.0: tint_f(m.tube(pts, [r_ * k, r_ * 1.12 * k, r_ * 0.78 * k, 0.003 * k], FACE, bone, fuse=None, mat=I_, n=5, sub=1), pts)
    def tint_f(pc, pts):                                                       # blue at the knuckle, white at the nail
        a, L = V(pts[0]), max(1e-6, (V(pts[-1]) - V(pts[0])).length); pc['vc'] = [mix(FN, WHITE_, min(1, (v - a).length / L)) for v in pc['v']]; return pc
    # right hand: thumb and two long fingers pinch the chain, the other two are held well away from it, as if it smelt; or open, once there is nothing left to hold
    wr = AR[-1][2]; kn = lambda x, z=0.0: wr + V((x, -0.11, z))
    fing([kn(0.03, 0.02), HR + V((0.055, 0.03, 0.075)), HR + V((0.05, -0.05, 0.045)), HR + V((0.0, -0.045, -0.05))], 'fist'); fing([kn(0.0, 0.03), HR + V((0.012, 0.0, 0.1)), HR + V((0.004, -0.085, 0.05)), HR + V((-0.012, -0.05, -0.06))], 'fist')
    fing([kn(-0.035, 0.03), HR + V((-0.06, 0.02, 0.11)), HR + V((-0.09, -0.12, 0.12)), HR + V((-0.1, -0.2, 0.03))], 'fist'); fing([kn(-0.06, 0.02), HR + V((-0.12, 0.03, 0.13)), HR + V((-0.18, -0.07, 0.2)), HR + V((-0.23, -0.15, 0.17))], 'fist', 0.018); fing([kn(0.045, -0.02), HR + V((0.07, 0.07, -0.01)), HR + V((0.05, 0.0, -0.02)), HR + V((0.012, -0.03, -0.045))], 'fist', 0.022)
    KO = 0.05
    for i, (x, L, z) in enumerate(((-0.07, 0.3, 0), (-0.025, 0.36, 0.01), (0.022, 0.35, 0.01), (0.066, 0.28, 0), (0.1, 0.2, -0.03))):
        q = lambda y, dz, x=x, i=i: HR + V((x * (1 + 2.4 * y) + (0.5 * y if i == 4 else 0), 0.12 - y, z + dz)); fing([HR + (p - HR) * KO for p in (q(0, 0), q(L * 0.45, 0.05), q(L * 0.8, 0.03), q(L, -0.035))], 'open', 0.022, KO)
    CP = V((0.7, -0.84, 1.96)); m.bone('cup', CP + V((0, 0, -0.1)), 'handL')
    for i in range(4):
        z = -0.12 + 0.058 * i; r_ = 0.12 + 0.012 * i; fing([CP + V((0.05 - 0.01 * i, 0.2, z * 0.6)), CP + V((r_ + 0.035, 0.06, z)), CP + V((r_ * 0.9, -r_ * 0.75, z + 0.02)), CP + V((-0.01, -r_ - 0.035, z + 0.03))], 'handL', 0.02)
    fing([CP + V((0.0, 0.2, -0.02)), CP + V((-0.13, 0.12, 0.0)), CP + V((-0.17, 0.0, 0.03)), CP + V((-0.12, -0.1, 0.07))], 'handL', 0.021)
    pc = m.lathe([(0, -0.24), (0.095, -0.24), (0.1, -0.22), (0.118, -0.06), (0.121, -0.055), (0.135, 0.06), (0.138, 0.065), (0.155, 0.17), (0.17, 0.175), (0.17, 0.2), (0, 0.2)], WHITE_, 'cup', base=CP, n=14, mat=W_, thr=40); pc['vc'] = [dark(RED if -0.07 < (v - CP).z < 0.062 else WHITE_ if (v - CP).z < 0.17 else C('#d4eefc'), 0.72 + 0.28 * max(0, math.cos(math.atan2(v.y - CP.y, v.x - CP.x) - rad(-70)))) for v in pc['v']]
    m.ball(CP + V((0, 0, 0.21)), (0.13, 0.13, 0.12), CHER, 'cup', mat=I_, sub=2); straw3(CP + V((0.02, 0, 0.2)), CP + V((0.06, 0.02, 0.56)), 'cup', 0.024, 8); straw3(CP + V((0.06, 0.02, 0.56)), CP + V((0.0, -0.17, 0.64)), 'cup', 0.024, 4)
    # ---- the censer
    chain(m, [HR + V((0, 0, 0.02)), HR + V((0, 0, -LK))], 0.032, C('#8fa0b0'), 'ln1', mat=W_); chain(m, [HR + V((0, 0, -LK)), HR + V((0, 0, -0.5))], 0.032, C('#8fa0b0'), 'ln2', mat=W_); drum(m, HR + V((0, 0, -0.7)), 'cen', 'pad')
    clear(m, m.lathe([(0.155, 0.2), (0.15, 0.27), (0.11, 0.35), (0.05, 0.385), (0, 0.39)], C('#e6f6ff'), 'cup', base=CP, n=12, mat=GLASS, thr=180), 0.4)
    KB = 0.05
    for k in range(3): wisp(m, 'br%d' % k, HR + V((0, 0, -0.98)), 30 + k, C('#e6ecff'), 0.3, H=0.7, W=0.12, k=KB)
    # the swing leaves a sickle of cherry slush in the air: leading edge at -Y, thinning away behind it
    KA = 0.05
    def sick(u, v): a = rad(-90 - 118 * u); r_ = 1.02 + (v - 0.5) * 0.62 * (1 - u) ** 0.8 + 0.05 * math.sin(u * 23) * (1 - u); return PK + V((r_ * math.cos(a), r_ * math.sin(a), 0.05 * math.sin(u * 9))) * KA
    pc = m.sheet(sick, 11, 2, 0.05 * KA, CHER, 'arc', mat=GLASS, vc=lambda u, v: mix(mix(CHER, C('#ff5a74'), abs(2 * v - 1)), CHEL, u), thr=180); clear(m, pc, lambda p: 0.92 * (1 - ((-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 / 118 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 119 else 0)) ** 0.8 if (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 < 118 or (-90 - math.degrees(math.atan2(p.y - PK.y, p.x - PK.x))) % 360 > 300 else 0.0, 1.8)
    for i in range(7):                                                        # and flecks that come off its outer edge
        u = 0.12 + 0.6 * i / 7; q = sick(u, 1.05 + 0.2 * (i % 3)); clear(m, m.ball(q + V((0, 0, rnd.uniform(-0.05, 0.05))) * KA, rnd.uniform(0.016, 0.034) * KA, C('#ff4a68'), 'arc', mat=GLASS, sub=1), 0.9, 1.6)
    KS2 = 0.05; rs = random.Random(8)                                          # where the machine lands: a burst of slush thrown forward and up
    for i in range(10):
        a = math.tau * i / 10 + rs.uniform(-0.15, 0.15); d = V((math.cos(a), -0.45, math.sin(a) * 0.8 + 0.35)).normalized(); L = rs.uniform(0.42, 0.85); clear(m, m.lathe([(0.11 * KS2, 0), (0.085 * KS2, L * 0.4 * KS2), (0.03 * KS2, L * 0.78 * KS2), (0.045 * KS2, L * 0.9 * KS2), (0, L * KS2)], C('#e81c3c') if i % 3 else C('#ffc6d0'), 'spl', base=PK, axis=d, n=5, mat=GLASS, thr=180), 0.95, 1.6)
        clear(m, m.ball(PK + d * L * 1.25 * KS2 + V((0, 0, -0.04)) * KS2, rs.uniform(0.03, 0.055) * KS2, C('#ff4a60'), 'spl', mat=GLASS, sub=1), 0.95, 1.6)
    # what the cup throws: a fat arc of cherry that leaves going up and comes down two and a half metres ahead, white along its back
    KP = 0.05; JL = V((0, -2.45, -2.42)); jp = lambda u: V((0.05 * math.sin(u * 9), JL.y * u, 1.15 * u - 3.57 * u * u))
    JR = (0.045, 0.1, 0.07, 0.13, 0.085, 0.15, 0.1, 0.17, 0.26); pc = m.tube([PK + jp(i / 8) * KP for i in range(9)], [r_ * KP for r_ in JR], CHER, 'jet', fuse=None, mat=GLASS, n=6, sub=1); vc = []
    for v in pc['v']:
        q = (v - PK) / KP; u = max(0, min(1, q.y / JL.y)); up = (q.z - jp(u).z) / 0.13; vc.append(mix(mix(C('#8e0a24'), C('#f01e3c'), min(1, max(0, 0.6 + 0.5 * up))), C('#fff4f4'), min(1, max(0, up - 0.45) * 2.2)))
    pc['vc'] = vc; clear(m, pc, 0.96, 1.7)
    for sx in (1, -1):                                                        # two thinner ropes that come loose from it and wander
        pc = m.tube([PK + (jp(0.06 + 0.86 * i / 9) + V((sx * (0.05 + 0.2 * math.sin(i * 0.33)), 0, 0.1 + 0.13 * math.sin(i * 0.9 + sx)))) * KP for i in range(10)], [r_ * KP for r_ in (0.01, 0.05, 0.035, 0.065, 0.03, 0.06, 0.035, 0.07, 0.04, 0.01)], C('#f22040'), 'jet', fuse=None, mat=GLASS, n=5, sub=1); clear(m, pc, 0.92, 1.7)
    for i in range(12):                                                       # drops torn off, drawn out the way they fly
        u = 0.12 + 0.8 * rnd.random(); o = jp(u) + V((rnd.uniform(-0.3, 0.3), 0, rnd.uniform(-0.12, 0.3))); d = (jp(min(1, u + 0.04)) - jp(u)).normalized(); L = rnd.uniform(0.1, 0.24); w = L * 0.24
        clear(m, m.lathe([(0, 0), (w * KP, L * 0.7 * KP), (0, L * KP)], C('#ff3a50') if i % 4 else C('#fff0f0'), 'jet', base=PK + o * KP, axis=d, n=5, mat=GLASS, thr=180), 0.95, 1.6)
    for i in range(9):                                                        # the crown it splashes up where it lands
        a = math.tau * i / 9; o = V((math.cos(a), math.sin(a), 0)); e = PK + (JL + o * 0.12) * KP; clear(m, m.cone(e, e + (o * 0.32 + V((0, 0, 0.42 + 0.14 * (i % 2)))) * KP, 0.085 * KP, 0, C('#f22a48') if i % 2 else C('#ffd4d8'), 'jet', n=4, mat=GLASS), 0.95, 1.6)
    # ---- the face: long, gaunt and disapproving, carved in pale ice. Heavy lids, high cheekbones, a blade of a nose, a mouth shut tight.
    # ---- The jaw is its own piece: the split runs right round under the cheekbones, and behind it hang the icicles
    g = m.group('face', voxel=0.0135, tris=2100, smooth=5, cavity=0.35); BLU = C('#3d64a4'); BLUD = C('#070f30')
    m.ell(hq(0, 0, 0.07), hr(0.19, 0.18, 0.265), FACE, 'head', fuse=g, mat=B_); m.tube([hq(-0.13, -0.1, 0.085), hq(-0.06, -0.158, 0.1), hq(0, -0.15, 0.106), hq(0.06, -0.158, 0.1), hq(0.13, -0.1, 0.085)], [0.024 * K, 0.036 * K, 0.03 * K, 0.036 * K, 0.024 * K], FACE, 'head', fuse=g, mat=B_)
    m.tube([hq(0, -0.14, 0.13), hq(0, -0.198, 0.035), hq(0, -0.236, -0.05), hq(0, -0.21, -0.082)], [0.014 * K, 0.018 * K, 0.021 * K, 0.013 * K], FACE, 'head', fuse=g, mat=B_, n=8); m.ell(hq(0, -0.095, -0.1), hr(0.1, 0.1, 0.066), FACE, 'head', fuse=g, mat=B_)
    m.tube([hq(x, -0.196 + 4.2 * x * x, -0.137 - 3.6 * x * x) for x in (-0.1, -0.055, 0, 0.055, 0.1)], [0.009 * K, 0.012 * K, 0.013 * K, 0.012 * K, 0.009 * K], FACE, 'head', fuse=g, mat=B_, n=8)
    for sx in (1, -1):
        m.tube([hq(sx * 0.06, -0.15, -0.052), hq(sx * 0.11, -0.148, -0.03), hq(sx * 0.152, -0.09, 0.0), hq(sx * 0.18, -0.02, 0.03)], [0.012 * K, 0.025 * K, 0.03 * K, 0.024 * K], FACE, 'head', fuse=g, mat=B_, n=8); m.sculpt(g, s_bulge(hq(sx * 0.082, -0.185, 0.038), hr(0.062, 0.085, 0.056), -0.13)); m.sculpt(g, s_bulge(hq(sx * 0.13, -0.12, -0.105), hr(0.05, 0.09, 0.06), -0.105))
        m.paint(hq(sx * 0.12, -0.125, -0.11), hr(0.05, 0.12, 0.062), BLU, 0.95, hard=0.3, group=g); m.paint(hq(sx * 0.21, -0.02, 0.05), hr(0.045, 0.2, 0.3), BLU, 0.85, group=g)
        m.paint(hq(sx * 0.082, -0.16, 0.036), hr(0.084, 0.14, 0.066), C('#02040d'), 1.0, hard=0.72, group=g)
    m.paint(hq(0, -0.19, -0.157), hr(0.06, 0.07, 0.012), BLUD, 1.0, hard=0.6, group=g)
    for sx in (1, -1): m.paint(hq(sx * 0.078, -0.17, -0.178), hr(0.04, 0.07, 0.016), BLUD, 1.0, hard=0.6, group=g)
    m.ball(hq(0, -0.02, -0.17), hr(0.112, 0.105, 0.13), C('#050817'), 'head', mat=B_, sub=2)                                                          # the dark behind it
    g = m.group('jaw', voxel=0.0135, tris=560, smooth=4, cavity=0.35)
    m.ell(hq(0, -0.09, -0.225), hr(0.096, 0.112, 0.07), FACE, 'jaw', fuse=g, mat=B_); m.tube([hq(x, -0.196 + 4.2 * x * x, -0.177 - 3.4 * x * x) for x in (-0.1, -0.055, 0, 0.055, 0.1)], [0.011 * K, 0.014 * K, 0.016 * K, 0.014 * K, 0.011 * K], FACE, 'jaw', fuse=g, mat=B_, n=8); m.ell(hq(0, -0.118, -0.292), hr(0.05, 0.045, 0.052), FACE, 'jaw', fuse=g, mat=B_)
    for sx in (1, -1): m.cap(hq(sx * 0.118, -0.03, -0.1), hq(sx * 0.055, -0.1, -0.265), 0.022 * K, 0.026 * K, FACE, 'jaw', fuse=g, mat=B_); m.paint(hq(sx * 0.108, -0.13, -0.2), hr(0.045, 0.09, 0.09), BLU, 0.9, hard=0.3, group=g)
    m.paint(hq(0, -0.17, -0.158), hr(0.12, 0.1, 0.01), BLUD, 0.95, hard=0.6, group=g)
    for i in range(8):
        x = -0.063 + 0.018 * i; icicle(m, hq(x, -0.13 + 5 * x * x, -0.128 + 1.2 * x * x), (0, -0.06, -1), (0.085 + 0.035 * ((i * 2) % 3) / 2 + 0.04 * (i in (2, 6))) * K, 0.0145 * K, 'head', WHITE_, C('#cfefff'), n=4, mat=B_)
    for i in range(7): x = -0.057 + 0.019 * i; icicle(m, hq(x, -0.13 + 5 * x * x, -0.21 + 0.8 * x * x), (0, -0.03, 1), (0.055 + 0.02 * (i % 2)) * K, 0.013 * K, 'jaw', WHITE_, C('#cfefff'), n=4, mat=B_)
    KT = 0.05; to = hq(0.03, -0.13, -0.17); m.tube([to, to + V((0.005, -0.09, -0.01)) * KT, to + V((0.01, -0.13, -0.07)) * KT, to + V((0.013, -0.12, -0.14)) * KT], [0.036 * KT, 0.04 * KT, 0.034 * KT, 0.016 * KT], C('#2f6cf0'), 'tongue', fuse=None, mat=W_, n=6, sub=1)      # blue raspberry; out only when she means it
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        ec = EY[sx]; ed = V((sx * 0.16, -1, 0.06)).normalized(); up = (V((0, 0, 1)) - ed * ed.z).normalized(); m.ball(ec, hr(0.034, 0.026, 0.028), GLOW, 'eyes', mat='glow', sub=2); clear(m, m.ball(ec + ed * 0.014 * K - up * 0.012, hr(0.017, 0.017, 0.017), C('#ffffff'), 'eyes', mat=GLASS, sub=1), 0.92, 1.6)      # a round lamp, white in the middle
        for sgn, e_, bn in ((1, 92, 'lid' + s_),):
            n = Matrix.Rotation(rad(sx * 27), 3, ed) @ ((up * (1 if sgn > 0 else -1) + ed * 0.22).normalized()); R2 = 0.0395 * K; pc = m.lathe([(R2 * 0.88 * math.sin(rad(e_)), R2 * 0.88 * math.cos(rad(e_)))] + [(R2 * math.sin(rad(e_ * f)), R2 * math.cos(rad(e_ * f))) for f in (1.0, 0.75, 0.4)] + [(0.0, R2 * 1.0 + 0.004)], FACE, bn, base=ec + ed * -0.004, axis=n, n=12, mat=I_, thr=60)
            pc['vc'] = [mix(C('#2c5fa8'), C('#8fc0de'), seg((v - ec).dot(ed) / R2, 0.45, 0.9)) for v in pc['v']]; m.lathe([(R2 * 1.012 * math.sin(rad(a_)), R2 * 1.012 * math.cos(rad(a_))) for a_ in (e_ + 1, e_ - 7)], GLOW, bn, base=ec + ed * -0.004, axis=n, n=12, mat='glow', thr=60)      # the light leaks out under them
    # one tear, years old: it ran thin, froze, and all the light of the eye has gathered in the drop at the end
    tk = [hq(0.082, -0.178, 0.0), hq(0.088, -0.2, -0.045), hq(0.083, -0.176, -0.1), hq(0.074, -0.182, -0.142)]; pc = m.tube(tk, [0.0025 * K, 0.0055 * K, 0.0085 * K, 0.014 * K], C('#9fe8ff'), 'head', fuse=None, mat=GLASS, n=6, sub=2); clear(m, pc, lambda v, tk=tk: 0.55 + 0.4 * seg(v.z, tk[0].z, tk[-1].z), 1.8); m.ell(tk[-1] + V((0, -0.002, -0.004)) * K, (0.0135 * K, 0.0125 * K, 0.0185 * K), GLOW, 'head', fuse=None, mat='glow', sub=1); clear(m, m.ball(tk[-1] + V((-0.004, -0.014, 0.004)) * K, 0.0055 * K, (1, 1, 1), 'head', mat=GLASS, sub=1), 1.0, 3.0)
    # ---- a folded white band round the dark, a flat blue collar
    g = m.group('coif', voxel=0.026, tris=260, smooth=4); m.ell(hq(0, 0.12, 0.03), hr(0.24, 0.17, 0.31), INK, 'head', fuse=g, mat=S_)
    def band(u, v):
        a = math.tau * u; pl = math.cos(a * 9 + 0.6 * math.sin(a * 2)); r_ = np.interp(v, [0, 0.35, 0.7, 1], [0.0, 0.035, 0.05, 0.03]) + 0.013 * pl * math.sin(math.pi * v) + (0.007 * math.sin(a * 13 + 1) + 0.006 * math.sin(a * 29)) * (v > 0.2); y = np.interp(v, [0, 0.35, 0.7, 1], [-0.045, -0.085, -0.03, 0.06])
        return hq((0.205 + r_) * math.cos(a), y - 0.03 * max(0, math.sin(a)) + 0.05 * max(0, -math.sin(a)), 0.01 + (0.312 + r_) * math.sin(a))
    pc = m.sheet(band, 38, 3, 0.03, WHITE_, 'head', mat=S_, closed=True, vc=lambda u, v: mix(mix(C('#04071a'), C('#ffffff'), seg(v, 0.05, 0.4)), C('#86aedd'), 0.7 * (0.5 - 0.5 * math.cos(math.tau * u * 9 + 0.6 * math.sin(math.tau * u * 2))) * (v > 0.2)), thr=80); pc['vc'] = [bounce(v, c, 0.5, 0.75) if v.z > HC.z + 0.1 else c for v, c in zip(pc['v'], pc['vc'])]
    for u, L in ((0.2, 0.08), (0.29, 0.06), (0.325, 0.1), (0.63, 0.07), (0.7, 0.13), (0.77, 0.08), (0.86, 0.09)): icicle(m, band(u, 0.4) + V((0, -0.012, -0.004)), (0, -0.12, -1), L, 0.014, 'head', WHITE_, C('#8fd0f6'), n=4)      # it dripped before it set
    PLR = 14; NR = PLR * 4; rr = random.Random(21); rag = [rr.uniform(-1, 1) for _ in range(NR)]
    def ruff(u, v):                                                            # a pleated ruff, frozen as it stood: each pleat a hard ridge, the rim chewed uneven by frost
        a = math.tau * u; k = (u * PLR) % 1; w = 1 - 4 * abs(k - 0.5); bk = max(0, math.sin(a)); r_ = 0.15 + (0.3 - 0.1 * bk) * v + 0.022 * v * rag[int(round(u * NR)) % NR]
        return V((r_ * 1.02 * math.cos(a), r_ * 0.95 * math.sin(a) - 0.015, 2.395 - 0.12 * v - 0.1 * v * v + 0.055 * v * w))
    m.sheet(ruff, NR, 2, 0.02, WHITE_, 'chest', mat=S_, closed=True, vc=lambda u, v: mix(mix(C('#0c1a48'), C('#5f8fcc'), v), mix(C('#7fa9da'), WHITE_, v), 0.5 + 0.5 * (1 - 4 * abs((u * PLR) % 1 - 0.5))), thr=40, back=0.5)
    for i in range(PLR):
        u = (i + 0.5) / PLR
        if math.sin(math.tau * u) < 0.45: icicle(m, ruff(u, 1.0) + V((0, 0, 0.005)), (0.25 * math.cos(math.tau * u), 0.25 * math.sin(math.tau * u), -1), (0.07, 0.15, 0.1, 0.2, 0.06, 0.13)[i % 6], 0.024, 'chest', WHITE_, C('#8fd0f6'), n=4)
    # ---- the great cornette: starched linen, folded over thick along the front, three pleats out along each wing, one box pleat over the crown
    VS = [0, 0.1, 0.2, 0.28, 0.36, 0.5, 0.58, 0.66, 0.8, 0.88, 1.0]; NV_ = len(VS) - 1; PLT = (0.2, 0.5, 0.8)
    def tilt(p, k=1.0): y, z = p.y - WR.y, p.z - WR.z; a = rad(-18 * k); return V((p.x, WR.y + y * math.cos(a) - z * math.sin(a) * 0.6, WR.z + z * math.cos(a) + y * math.sin(a)))
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        def wing(u, v, sx=sx):                                               # u out along the wing, v front to back
            v = float(np.interp(v, [i / NV_ for i in range(NV_ + 1)], VS)); x = 0.02 + 1.0 * u; y = -0.32 + 0.64 * v * (1 - 0.42 * u) + 0.13 * u; z = WR.z + 0.31 * math.sin(min(1.0, u * 1.1) * 2.05) - 0.24 * u ** 3 + (0.09 + 0.17 * u) * (2 * v - 1) ** 2 - 0.05 * v
            return tilt(V((sx * x, y, z + 0.07 * u + (0.035 + 0.02 * u) * max(math.exp(-((v - q) / 0.055) ** 2) for q in PLT))))
        def wcol(u, v):
            v = float(np.interp(v, [i / NV_ for i in range(NV_ + 1)], VS)); r_ = max(math.exp(-((v - q) / 0.05) ** 2) for q in PLT); return mix(mix(C('#9dbbe0'), C('#d6e6f6'), 0.3 + 0.7 * u), WHITE_, r_)
        ww = lambda u, v, s_=s_: {'head': max(0, 1 - 4 * u), 'wing' + s_: min(1, 4 * u) * (1 - seg(u, 0.45, 0.8)), 'tip' + s_: seg(u, 0.45, 0.8)}
        pc = m.sheet(wing, 8, NV_, 0.035, WHITE_, 'head', mat=S_, wfn=ww, vc=wcol, flip=sx < 0, back=0.95, thr=50); h_ = len(pc['v']) // 2
        lo = 1 if pc['v'][h_ // 2].z > pc['v'][h_ // 2 + h_].z else 0; pc['vc'] = [mix(C('#6d9be0'), C('#a9cbf2'), (i // (NV_ + 1) % 9) / 8) if (i // h_) == lo else c for i, c in enumerate(pc['vc'])]      # blue shadow in under it
        pc['vc'] = [bounce(v, c, 0.85, 0.55) for v, c in zip(pc['v'], pc['vc'])]
        ed_ = [wing(u, 0.0) + V((0, -0.012, 0.0)) for u in (0, 0.2, 0.42, 0.64, 0.84, 1.0)] + [wing(1.0, v) for v in (0.35, 0.7, 1.0)]; ws = [0, 0.2, 0.42, 0.64, 0.84, 1, 1, 1, 1]
        pc = m.tube(ed_, [0.05, 0.05, 0.048, 0.044, 0.04, 0.04, 0.034, 0.03, 0.018], WHITE_, 'head', fuse=None, mat=I_, n=6, sub=1); pc['w'] = [ww(min(range(9), key=lambda j: (ed_[j] - v).length) and ws[min(range(9), key=lambda j: (ed_[j] - v).length)], 0) for v in pc['v']]; pc['vc'] = [WHITE_ if v.z > min(ed_, key=lambda q: (q - v).length).z - 0.012 else C('#8db4e4') for v in pc['v']]
        for u, L in ((0.3, 0.1), (0.42, 0.19), (0.55, 0.13), (0.68, 0.27), (0.8, 0.17), (0.92, 0.36), (1.0, 0.22)): icicle(m, wing(u, 0.0) + V((0, -0.01, -0.03)), (sx * 0.05, -0.06, -1), L, 0.03, ('tip' if u > 0.6 else 'wing') + s_, WHITE_, C('#7fccf6'))
    def saddle(u, v): x = (u - 0.5) * 0.4; y = -0.2 + 0.68 * v; k = 1 - (abs(u - 0.5) * 2) ** 2; return tilt(V((x * (1 + 0.15 * v), y, WR.z + 0.0 + 0.1 * k + 0.09 * (2 * v - 1) ** 2 * (v < 0.5) - 0.34 * max(0, v - 0.55) ** 1.3 - 0.1 * (1 - k) * v)), 1 - 0.75 * seg(v, 0.3, 0.7))
    m.sheet(saddle, 6, 5, 0.035, WHITE_, 'head', mat=S_, vc=lambda u, v: WHITE_ if u in (0, 1) or v in (0, 1) or abs(u - 0.5) < 0.01 else C('#a9c6e8'), thr=50, back=0.8)
    # ---- the veil: dark, drawn over the crown and round the coif so the face sits in shadow, over both shoulders, and down her back
    # ---- in heavy folds: one deep one in the middle, a tear beside it that froze open, rime climbing from the hem
    VT = [0, 0.07, 0.17, 0.29, 0.42, 0.53, 0.68, 0.84, 1.0]; NVF = 7; NU_ = NVF * 4; UU = [i / NU_ for i in range(NU_ + 1)]
    TEAR = 20 / 28; tear = lambda u: max(0.0, 1 - abs(u - TEAR) / 0.062)
    FE = (0.0, 0.1, 0.3, 0.385, 0.575, 0.68, 0.9, 1.0); FA_ = (0.6, 1.25, 0.5, 1.15, 0.6, 1.3, 0.55); FS = (0.06, 0.0, 0.1, 0.03, 0.11, 0.0, 0.05)      # seven folds: three broad and deep, four narrow, each starting at its own height below the crown
    warp = lambda u: float(np.interp(u, [i / NVF for i in range(NVF + 1)], FE))
    def vfold(u, v=1.0): i = min(NVF - 1, int(u * NVF + 1e-6)); return (1 - 4 * abs((u * NVF) % 1 - 0.5)) * seg(0.5 - abs(u - 0.5), 0.02, 0.11) * FA_[i] * seg(v, FS[i], FS[i] + 0.3)      # 1 on a ridge, -1 down in the groove
    def veil(u, v):
        v = v if v < 0.5 else 0.5 + (v - 0.5) * (1 - 0.72 * tear(u)); f = lambda *q: float(np.interp(v, VT, q)); x = (warp(u) - 0.5) * 2; g_ = seg(v, 0.05, 0.75); r_ = f(0.03, 0.25, 0.385, 0.425, 0.365, 0.545, 0.6, 0.7, 0.98); z = f(3.25, 3.21, 3.07, 2.76, 2.38, 2.1, 1.66, 1.26, 0.86)
        w = vfold(u, v); a = rad(x * f(132, 130, 126, 122, 120, 110, 78, 66, 62) + 3.5 * g_ * math.sin(u * 37 + 2.2 * v)); r_ *= 1 + (0.075 * seg(v, 0.02, 0.2) + 0.095 * g_ * (0.8 + 0.35 * math.sin(u * 23 + 1))) * w; k = seg(v, 0.8, 1.0); r_ += 0.05 * tear(u) * g_; z += 0.08 * k * w + 0.05 * k * math.sin(u * 61)
        sy = f(0.8, 0.85, 0.88, 0.88, 0.82, 0.94, 0.9, 0.9, 0.98); return V((r_ * math.sin(a), 0.05 + r_ * math.cos(a) * sy, z))      # in at the nape, out over the shoulders
    def vw(u, v):
        k1, k2 = seg(v, 0.38, 0.6), seg(v, 0.68, 0.92); fr = abs(warp(u) - 0.5) * 2; on = seg(fr, 0.55, 0.9) * bump(v, 0.38, 0.53, 0.7)                             # its front corners lie on the shoulders
        q = {'veil0': 1 - k1, 'veil1': k1 * (1 - k2), 'veil2': k1 * k2}; q = {a: x * (1 - on) for a, x in q.items()}; q['chest'] = on; return {a: x for a, x in q.items() if x > 0.01}
    def vcol(u, v):
        # slate on every ridge right up to the crown, black only down in the grooves, a broken line of rime along the top of each; frost grows down out of the ice on her shoulders and up from the hem
        w = vfold(u, v); on = seg(v, 0.02, 0.12); c = mix(C('#34487a'), C('#060a1c'), seg(-w, 0.0, 0.7)); c = mix(c, mix(C('#a0b4d6'), C('#8fb0d6'), seg(v, 0.35, 0.85)), 0.95 * seg(w, 0.05, 0.6)); c = mix(c, C('#cfe4f6'), 0.7 * seg(w, 0.55, 1.0) * seg(math.sin(v * 21 + u * 40), -0.5, 0.4) * on)
        c = mix(c, C('#8fb6dc'), 0.6 * bump(v + 0.03 * math.sin(u * 53), 0.36, 0.5, 0.8) * (0.55 + 0.45 * seg(w, -0.6, 0.4))); fr = seg(v + 0.05 * math.sin(u * 47) + 0.08 * w, 0.68, 1.0); c = mix(c, C('#4f8cc8'), 0.55 * fr); c = mix(c, C('#dff2ff'), 0.9 * fr ** 2.2)
        if v > 0.5: c = mix(c, C('#e6f8ff'), 0.95 * (tear(u) > 0.02) * seg(v, 0.62, 0.8))
        return mix(c, WHITE_, 0.7) if v > 0.96 else mix(c, C('#33508c'), 0.5) if (u < 0.03 or u > 0.97) and v < 0.6 else c
    pc = m.sheet(veil, NU_, 10, 0.034, NAVY, 'veil0', mat=S_, wfn=vw, vc=vcol, flip=False, thr=34, back=0.6); pc['vc'] = [bounce(v, c, 0.4, 0.6) if v.z > 2.5 else c for v, c in zip(pc['v'], pc['vc'])]
    iu_ = lambda u: u
    # a sheet of clear ice froze over her shoulders and cracked when she moved: long splinters of it, each bridging the folds and running down into a drip, white at every break, some gone
    base_ = lambda u, v: sum((veil(min(1, max(0, u + d)), v) for d in (-0.07, 0.0, 0.07)), Vector()) / 3; rs2 = random.Random(31); CU = [0.02]
    while CU[-1] < 0.95: CU.append(CU[-1] + rs2.choice((0.045, 0.06, 0.08, 0.1)) * rs2.uniform(0.9, 1.1))
    CU[-1] = 0.985; ku = [(rs2.uniform(-0.016, 0.016), rs2.uniform(-0.02, 0.02)) for _ in CU]
    for i in range(len(CU) - 1):
        a, b__ = CU[i], CU[i + 1]
        if i in (3, 8): continue                                               # these fell off; the frost under them stayed
        lift = rs2.uniform(0.0, 0.022); t0, tm, t1 = (rs2.uniform(0.375, 0.42) for _ in range(3)); lo = rs2.uniform(0.6, 0.76); h1, h2 = rs2.uniform(0.5, 0.56), rs2.uniform(0.5, 0.56); s0, s1 = ku[i], ku[i + 1]; mx = a + (b__ - a) * rs2.uniform(0.35, 0.65); g_ = 0.0035
        q = [(a + g_, t0), ((a + b__) / 2 + rs2.uniform(-0.01, 0.01), tm - 0.012), (b__ - g_, t1), (b__ + s1[0] - g_, 0.47), (b__ + s1[1] * 0.6 - g_, h2), (mx + 0.012, lo - 0.05), (mx, lo), (mx - 0.01, lo - 0.045), (a + s0[1] * 0.6 + g_, h1), (a + s0[0] + g_, 0.47)]; n = len(q); cx, cv = (a + b__) / 2, 0.47
        def on(u, v, o): p = base_(u, v); d = V((p.x, p.y - 0.05, 0.15 * math.hypot(p.x, p.y))).normalized(); return p + d * (0.03 + o + lift)
        ins = [(cx + (u - cx) * 0.8, cv + (v - cv) * 0.86) for u, v in q]; vs_ = [on(cx, cv, 0.034)] + [on(u, v, 0.024) for u, v in ins] + [on(u, v, -0.022) for u, v in q]; f_ = []; wq = [vw(cx, cv)] + [vw(u, min(1, v)) for u, v in ins] + [vw(u, v) for u, v in q]
        for j in range(n): k = (j + 1) % n; f_ += [[0, 1 + k, 1 + j], [1 + j, 1 + k, 1 + n + k, 1 + n + j]]
        t_ = f_[0]; nn = (vs_[t_[1]] - vs_[t_[0]]).cross(vs_[t_[2]] - vs_[t_[0]])
        if nn.dot(vs_[0] - V((0, 0.05, vs_[0].z))) < 0: f_ = [f[::-1] for f in f_]
        key = lambda c: (round(c[0], 4), round(c[1], 4), round(c[2], 4)); inn = lambda v: 0.42 + 0.3 * seg(v, 0.5, 0.42)      # nearly clear in the middle, milky towards the top where it is thickest
        al = {key(p): x for p, x in zip(vs_, [0.4] + [inn(v) for u, v in ins] + [0.95 * seg(v, 0.36, 0.42) for u, v in q])}
        pc = dict(v=vs_, f=f_, col=ICE, bone='chest', mat=GLASS, fuse=None, thr=26, tint=m.tint, aok=0.2, w=wq, vc=[C('#5f9ad2')] + [mix(C('#6fa9dc'), C('#c4e4f8'), 0.5 + 0.5 * math.sin(5 * j + i)) for j in range(n)] + [C('#ffffff')] * n); m.pieces.append(pc); clear(m, pc, lambda c, al=al, key=key: al.get(key(c), 0.6), 1.25)
        if i % 4 != 1: icicle(m, on(mx, lo - 0.03, -0.012), (0, 0.06, -1), rs2.uniform(0.1, 0.24), 0.026, 'veil1', C('#e6f6ff'), C('#8fd0f4'), n=4)
        for j in range(1):                                                     # hairlines
            u0_, v0_ = q[(3 * j + i) % n]; p0 = on(u0_, v0_, 0.012); p1 = on(cx + rs2.uniform(-0.01, 0.01), cv + rs2.uniform(-0.02, 0.03), 0.037); pm = p0.lerp(p1, 0.5) + V((0.012, 0, 0.014)) + (p1 - V((0, 0.05, p1.z))).normalized() * 0.012; f2 = m.fin([p0, pm, p1, p0.lerp(p1, 0.5) + V((0.004, 0, 0.004)) + (p1 - V((0, 0.05, p1.z))).normalized() * 0.012], 0.002, WHITE_, 'body', mat=GLASS); f2['w'] = [vw(cx, cv)] * len(f2['v']); clear(m, f2, 0.85, 1.4)
    for i in range(9):
        u = (i + 0.5) / 9
        if tear(u) > 0: continue
        p = veil(iu_(u), 1.0); icicle(m, p, (p.x * 0.35, 0.3, -1), 0.2 + 0.2 * ((i * 2) % 3) / 2, 0.045, 'veil2', C('#dff6ff'), C('#6fc4f4'))
    for u, L in ((TEAR, 0.34), (TEAR - 0.025, 0.2), (TEAR + 0.025, 0.24), (TEAR - 0.045, 0.13), (TEAR + 0.045, 0.15)): icicle(m, veil(iu_(u), 1.0), (0, 0.05, -1), L, 0.034, 'veil2' if abs(u - TEAR) > 0.04 else 'veil1', WHITE_, C('#7fd0fa'))
    # ---- the halo: a broken crown of ice standing round her head and her linen, three cracks through it, a bright inner edge. Open below, so nothing ever crosses her face
    hd = lambda deg: F @ V((math.sin(rad(deg)), math.cos(rad(deg)), 0)); rq = random.Random(12)
    for a0, a1 in ((-122, -72), (-67, -14), (-9, 47), (52, 122)):
        n = max(3, int((a1 - a0) / 10)); pts = []; rs = []
        for i in range(n + 1): a = a0 + (a1 - a0) * i / n; pts.append(HB + hd(a) * (RH + 0.022 * math.sin(a * 0.31) + rq.uniform(-0.014, 0.014)) + hn * rq.uniform(-0.012, 0.012)); rs.append((0.088 - 0.034 * (abs(a) / 122) ** 2) * rq.uniform(0.84, 1.2) * (0.45 if abs(a) > 116 else 1))
        pc = m.tube(pts, rs, ICE, 'ring', fuse=None, mat=I_, n=6, sub=1, thr=14); pc['vc'] = [mix(mix(C('#f6fdff'), C('#a8dcf8'), min(1, k * 1.7)), C('#3a7cc0'), max(0, k * 1.7 - 1) * 1.1) for k in [max(0, min(1, ((v - HB).length - RH + 0.09) / 0.18)) for v in pc['v']]]
    # the light caught in it: a core that swells and thins and nearly breaks, white at its inner edge, sinking through blue into the ice, and veins of it that run up into the spikes
    lw = lambda a: max(0.12, 0.62 + 0.45 * math.sin(a * 0.115 + 1) + 0.3 * math.sin(a * 0.31 + 2)) * math.cos(rad(a * 0.82)) ** 0.6; NG = 22; AG = [-106 + 212 * i / NG for i in range(NG + 1)]
    m.tube([HB + hd(a) * (RH - 0.088 - 0.012 * lw(a)) + hn * 0.012 for a in AG], [max(0.004, 0.026 * lw(a)) for a in AG], GLOW, 'seam', fuse=None, mat='glow', n=4, sub=1)
    PG = ((-0.27, 0.0, '#5fdcff'), (-0.125, 0.95, '#f2ffff'), (-0.07, 0.85, '#38c4ff'), (0.0, 0.5, '#0f55e0'), (0.05, 0.0, '#0a2a90'))
    for sd in (1, -1):
        vs_ = []; f_ = []; vc_ = []; al = {}; key = lambda c: (round(c[0], 4), round(c[1], 4), round(c[2], 4))
        for i, a in enumerate(AG):
            e = min(1.0, (NG / 2 - abs(i - NG / 2)) / 3); k = min(1.25, 0.45 + 0.6 * lw(a))
            for r_, al_, c_ in PG: p = HB + hd(a) * (RH - 0.08 + (r_ + 0.08) * (k if r_ < -0.08 else 1)) + hn * sd * (0.03 + 0.08 * seg(r_, -0.1, 0.0)); vs_.append(p); vc_.append(C(c_)); al[key(p)] = al_ * e * min(1, k)
        nr = len(PG)
        for i in range(NG):
            for j in range(nr - 1): f_.append([i * nr + j, (i + 1) * nr + j, (i + 1) * nr + j + 1, i * nr + j + 1])
        if (vs_[1] - vs_[0]).cross(vs_[nr] - vs_[0]).dot(hn * sd) > 0: f_ = [q[::-1] for q in f_]
        pc = dict(v=vs_, f=f_, col=GLOW, bone='seam', mat=GLASS, fuse=None, thr=180, tint=m.tint, aok=0.0, vc=vc_); m.pieces.append(pc); clear(m, pc, lambda c, al=al, key=key: al.get(key(c), 0.0), 3.6)
    SH = [(-104, 0.24), (-79, 0.3), (-55, 0.26), (-30, 0.56), (0, 0.8), (30, 0.56), (55, 0.26), (79, 0.34), (104, 0.24)]
    for i, (a, L) in enumerate(SH):
        d = hd(a); o = HB + d * RH; m.bone('sh%d' % i, o, 'ring'); w = 0.05 + 0.085 * L
        pc = m.lathe([(0.0, -0.05), (w * 0.9, 0.02), (w, 0.1 + 0.12 * L), (w * 0.55, L * 0.68), (0, L + 0.05)], ICE, 'sh%d' % i, base=o, axis=d, n=5, mat=I_, thr=20); pc['vc'] = [mix(mix(C('#1f7fe0'), C('#8fd4f8'), min(1, k * 2.4)), C('#ffffff'), max(0, k * 2.0 - 0.7)) for k in [max(0, min(1, (v - o).dot(d) / L)) for v in pc['v']]]
        sv = d.cross(hn).normalized()
        for sd in (1, -1):
            for lx, kl in ((0.0, 0.62), (0.4 if i % 2 else -0.4, 0.36)):
                if lx and L < 0.3: continue
                m.tube([o - d * 0.09 + sv * lx * w * 0.5 + hn * sd * 0.05, o + d * L * kl * 0.4 + sv * (lx * w * 0.8 + 0.006) + hn * sd * w * 0.93, o + d * L * kl * 0.75 + sv * (lx * w * 0.5 - 0.008) + hn * sd * w * 0.8, o + d * L * kl + sv * lx * w * 0.4 + hn * sd * w * (0.62 if kl > 0.5 else 0.86)], [0.012, 0.0085, 0.006, 0.001], GLOW, 'sh%d' % i, fuse=None, mat='glow', n=3, sub=1)
        if i < 8:
            for q, L2 in ((8, 0.11), (17, 0.16 if i % 2 else 0.09)): d2 = hd(a + q); crystalish(m, HB + d2 * (RH + 0.03), d2 + hn * 0.25 * (-1) ** i, L2, 0.034, 'ring', C('#1d5cb4'), ICE, ICEL, I_, 4)
    # cherry that comes up through the slush when she goes under
    KS = 0.04; sp = lambda a, r_: V((r_ * math.cos(a) * (0.3 + 0.05 * math.sin(3 * a)), -0.42 + r_ * math.sin(a) * (0.52 + 0.07 * math.sin(5 * a)), 0))
    with m.paintfn(lambda v, col: mix(C('#8c0a22'), C('#e8263e'), min(1, max(0, 0.5 + 0.5 * math.sin(v.x / KS * 24 + 3 * math.sin(v.y / KS * 5)))))): m.lathe([(1, 0.0), (0.9, 0.05), (0.5, 0.075), (0, 0.085)], CHER, 'spill', n=18, mat=I_, thr=180)
    pc = m.pieces[-1]; pc['v'] = [(sp(math.atan2(v.y, v.x), math.hypot(v.x, v.y)) + V((0, 0, v.z + 0.02 * math.sin(v.x * 16) * (math.hypot(v.x, v.y) < 0.95)))) * KS for v in pc['v']]
    m.dg = dg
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
    def lids(k): return {'lidL': R(-k, 0, 0), 'lidR': R(-k, 0, 0)}             # degrees up from half shut
    def mouth(k): return P(loc=(0, 0.01 * k, -0.075 * k), rot=(27 * k, 0, 0))  # 0 = a prim line, 1 = split from ear to ear
    def crown(p, t=0.0, s=1.0, up=0.0, back=0.0, tilt=0.0, roll=0.0, f=0.75, k=1.0):
        """The halo stands by itself: upright, just behind the skull wherever the head goes."""
        q = (_wm(m, p, 'head') @ (HC - HEAD0)).lerp(HC, 1 - f); return put(m, p, 'halo', (q.x, q.y + HBO.y + 0.1 * (s - 1) + back, q.z + HBO.z + 0.25 * (s - 1) + up + 0.03 * sn(t)), (tilt, roll, 0), k, s)
    def smoke(t, n=3, k=1.0):
        out = {}
        for i in range(n): u = (t + i / n) % 1.0; q = max(NIL, k * (0.3 + 0.5 * u) / KB * (1 - seg(u, 0.62, 1.0)) * seg(u, 0, 0.12)); out['br%d' % i] = P(loc=(0.1 * math.sin(u * 5 + i * 2), 0.12 * u, -0.05 + 0.75 * u), rot=(0, 0, 70 * u + 120 * i), s=(q * (0.8 + 0.7 * u), q * (0.8 + 0.7 * u), q * 1.05))
        return out
    def hang(p, d1, d2=None, d3=None, st=0.0):                                # the chain by hand: where each length of it points in the world, and how far it is pulled out
        aim(m, p, 'ch1', d1); aim(m, p, 'ch2', d2 or d1, (0, 0, -LK * st)); aim(m, p, 'cen', d3 or d2 or d1, (0, 0, -LK * st)); p['ln1'] = P(s=(1, 1, 1 + st)); p['ln2'] = P(s=(1, 1, 1 + st)); return p
    small = {k: P(s=NIL) for k in ('arc', 'jet', 'spl', 'chip', 'spill', 'open', 'tongue', *('wk%d' % i for i in range(NW)))}; TNG = lambda k: P(s=max(NIL, k / KT)) if k > 0.03 else P(s=NIL)
    def base(t, turn=1, **k):
        return merge(small, {'base': T(0.035 * sn(t), 0, 0), 'body': T(0, 0, 0.02 * sn(t * 2), 0, 1.6 * sn(t), 0), 'chest': P(rot=(8 + 1.5 * sn(t * 2), 1.5 * sn(t, 0.1), 3 * sn(t)), s=(1 + 0.012 * sn(t * 2),) * 3), 'neck': R(16 + 2 * sn(t * 2, 0.2), 0, 0), 'head': R(-27 + 2 * sn(t, 0.2), 9 * sn(t, 0.0), 7 * sn(t, 0.0)), 'jaw': mouth(0),
            'armL': R(2 * sn(t, 0.0), 0, 2 * sn(t)), 'foreL': R(3 * sn(t * 2, 0.0), 0, 0), 'cup': R(0, 3 * sn(t, 0.0), 0), 'armR': R(6 * sn(t, 0.0), 0, 5 * sn(t, 0.0)), 'foreR': R(6 * sn(t, 0.0), 0, 0), 'wingL': R(0, -4 * sn(t * 2), 0), 'wingR': R(0, 4 * sn(t * 2), 0), 'tipL': R(0, -5 * sn(t * 2, -0.15), 0), 'tipR': R(0, 5 * sn(t * 2, -0.15), 0),
            'pad': R(0, 0, 360 * turn * t), 'ring': spin(m, 'ring', hn, 5 * sn(t))}, smoke(t))
    sway = lambda t, ph=0.0, k=1.0, y=0.0: V((D0.x + 0.13 * k * sn(t, ph) - 0.13 * k * sn(0, ph) * (k == 0), D0.y + y + 0.11 * k * sn(t, ph - 0.1), -1))
    blink = lambda t: lids(-34 * bump(t, 0.62, 0.65, 0.69) + 12 * bump(t, 0.16, 0.24, 0.4))      # a slow blink, and one look down her nose
    IDLE = lambda t: crown(hang(merge(base(t), blink(t), skirt(t), veils(t), shards(lambda i: 1 + 0.06 * sn(t * 2, -abs(i - 4) * 0.09))), sway(t, -0.05), sway(t, -0.12), sway(t, -0.2)), t); m.clip('idle', 2.9, IDLE)
    REST = lambda: merge(base(0), skirt(0), veils(0)); H0 = (sway(0, -0.05), sway(0, -0.12), sway(0, -0.2))
    # she goes like a tide: a swell runs through the hem from the front to the back, twice a clip; the ice in front of her melts as she comes to it and stands
    # up behind; and every quarter turn she leaves a patch that freezes where it lies. Those stay put on the floor while she leaves them (4.4 m/s at scale 1.1)
    DM = 1.2; VG = 4.4 / 1.1
    def move(t):
        p = merge(base(t), {'base': T(0.03 * sn(t), -0.05, 0.02 * sn(t * 2), 8, 1.5 * sn(t), 0), 'body': T(0, 0, 0.03 * sn(t * 2, 0.1), 4 + 2 * sn(t * 2), 2 * sn(t), 4 * sn(t)), 'chest': R(3 * sn(t * 2, -0.1), 0, 4 * sn(t, 0.1)), 'neck': R(-4, 0, 0), 'head': R(-3, 0, -4 * sn(t)), 'armR': R(-6 + 8 * sn(t), 0, 0), 'armL': R(-4, 0, 3 * sn(t)), 'wingL': R(0, 12 + 7 * sn(t * 2), 0), 'wingR': R(0, -12 - 7 * sn(t * 2), 0), 'tipL': R(0, 12 * sn(t * 2, -0.2), 0), 'tipR': R(0, -12 * sn(t * 2, -0.2), 0)}, veils(t * 2 % 1, 1.6, back=1.15))
        for i, a in enumerate(ang):
            far = (1 + math.sin(a)) / 2; c, d = math.cos(a), math.sin(a); w = 0.5 + 0.5 * math.cos(math.tau * (2 * t - 0.62 * far)); w = w * w * (3 - 2 * w); w2 = 0.5 + 0.5 * math.cos(math.tau * (2 * t - 0.62 * far - 0.17))       # front first, then the sides, then the back
            p['sk%d' % i] = P(loc=(c * 0.05 * w, d * 0.05 * w + 0.04, 0.07 * w), rot=((d * 9 * w + 3 + 5 * far) * (1 - 0.45 * far), -c * 9 * w, 0)); p['hm%d' % i] = P(loc=(c * 0.12 * w2, d * 0.12 * w2 + 0.05 + 0.16 * far, 0.2 * w2 * (1 - 0.6 * far) - 0.05 + 0.1 * (1 - far) - 0.13 * far), rot=((d * 13 * w2 + 10 * far) * (1 - 0.5 * far), -c * 13 * w2, 0), s=(1 + 0.1 * w2, 1 + 0.1 * w2, 1 + 0.25 * w2))
        q = 0.5 + 0.5 * math.cos(math.tau * (2 * t - 0.62)); p['pool'] = P(loc=(0, 0.2 + 0.05 * q, 0), rot=(0, 0, 0), s=(0.97 - 0.04 * q, 1.2 + 0.1 * q, 1.1 + 0.25 * q))
        for i in range(NC):
            a = rad(CRS[i][0]); far = (1 + math.sin(a)) / 2; w = 0.5 + 0.5 * math.cos(math.tau * (2 * t - 0.62 * far - 0.2)); h = (0.12 + 0.5 * w) if far < 0.4 else (0.5 + 0.75 * w) if far < 0.8 else (0.7 + 0.8 * w); p['cr%d' % i] = P(loc=(0, 0.1 + 0.3 * far * w, 0), rot=(-14 * far, 0, 0), s=(0.9 + 0.15 * w, 0.9 + 0.15 * w, h))
        for i in range(NW):                                                    # out from under her at floor speed: up in a tenth of a second, down again by the time it is two metres off
            u = (t * 2 + i / NW) % 1.0; T_ = DM / 2; y = 0.35 + VG * T_ * u; k = seg(u, 0, 0.12) * (1 - seg(u, 0.55, 0.84)); h = seg(u, 0.05, 0.22) * (1 - seg(u, 0.4, 0.8)); p['wk%d' % i] = P(loc=((0.3, -0.34, 0.12, -0.16)[i], y, -0.02), rot=(0, 0, 80 * i), s=(max(NIL, k / KW), max(NIL, k / KW), max(NIL, h / KW)))
        return crown(hang(p, *(sway(t, q_, 1.8, y=0.3 + 0.08 * i) for i, q_ in enumerate((-0.05, -0.12, -0.2)))), t, back=0.06, tilt=-7)
    m.clip('move', DM, move)
    # draws the machine back over her shoulder with her whole back in it, and brings it round flat: at the half it is dead ahead of her, at the
    # height of your chest, chain out, mouth open. It bursts there, carries on across, and swings home
    WU = {'base': T(0, 0.14, 0), 'body': T(0, 0.02, 0.05, -9, 0, -13), 'chest': R(-14, 0, -38), 'neck': R(4, 0, 20), 'head': R(-4, -10, 26), 'armL': R(10, -12, 0), 'wingL': R(0, -16, 0), 'wingR': R(0, 16, 0), **lids(20)}
    ST = {'base': T(0, -0.34, 0), 'body': T(0, -0.06, -0.06, 14, 0, 12), 'chest': R(16, 0, 26), 'neck': R(-6, 0, -12), 'head': R(-10, 5, -16), 'jaw': mouth(1), 'armL': R(-6, -26, 10), 'wingL': R(0, -14, 0), 'wingR': R(0, 14, 0), 'tipL': R(0, -16, 0), 'tipR': R(0, 16, 0), **lids(38)}
    S2 = {**ST, 'base': T(0, -0.36, 0), 'body': T(0, -0.08, -0.1, 17, 0, 18), 'chest': R(18, 0, 40)}
    HP = [(0, HRW), (0.18, (-1.12, 0.12, 2.2)), (0.34, (-1.0, 0.5, 2.42)), (0.42, (-1.16, 0.1, 2.28)), (0.5, (-0.26, -1.22, 1.92)), (0.57, (0.06, -1.24, 1.82)), (0.78, (-0.7, -0.86, 1.98)), (1, HRW)]
    def path(i): return [(0, H0[i]), (0.14, (-0.2, 0.55, -0.8)), (0.26, (-0.35, 0.95, 0.0)), (0.34, (-0.5, 0.86, 0.2)), (0.4, (-0.94, 0.4, 0.14)), (0.45, (-0.95, -0.36, -0.1)), (0.5, (0.09, -0.92, -0.38)), (0.56, (0.62, -0.74, -0.34)), (0.66, (0.4, -0.5, -0.8)), (0.78, (-0.1, 0.24, -1)), (0.89, (0.02, -0.08, -1)), (1, H0[i])]
    def attack(t):
        hb = bump(t, 0.36, 0.5, 1); p = merge(REST(), seq(t, [(0, {}), (0.3, WU, 'o'), (0.37, WU), (0.5, ST, 'I'), (0.58, S2, 'o'), (1, {})]), shards(lambda i: 1 + 0.3 * bump(t, 0.4 + 0.012 * abs(i - 4), 0.52, 1)), {k: v for k, v in skirt(0, 0, flare=0.6 * bump(t, 0.36, 0.52, 0.95), back=-0.7 * bump(t, 0.35, 0.52, 1.0), crest=1 + 0.35 * bump(t, 0.44, 0.54, 0.95)).items() if k[:2] in ('sk', 'hm', 'po', 'cr')}, veils(0, 0, back=0.95 * bump(t, 0.35, 0.52, 1.0)))
        p['tongue'] = TNG(bump(t, 0.4, 0.54, 0.95)); arm_to(m, p, 'R', track(t, HP), (50 * bump(t, 0.35, 0.52, 0.9), 0, 20 * bump(t, 0.35, 0.52, 0.9)), seg(t, 0, 0.16) * (1 - seg(t, 0.78, 1)), pole=(-0.7, 0.5, -0.5)); lag = 0.9 * (1 - seg(t, 0.8, 0.98)) * seg(t, 0.02, 0.2) * (1 - 0.8 * bump(t, 0.4, 0.5, 0.6))
        dd = [track(max(0, t - lag * q), path(i)) for i, q in enumerate((0, 0.012, 0.026))]; hang(p, *dd, st=0.22 * seg(t, 0.36, 0.5) * (1 - seg(t, 0.62, 0.82)))
        k = seg(t, 0.43, 0.48) * (1 - seg(t, 0.55, 0.64))
        if k > 0: h = _wm(m, p, 'ch1').translation; d = dd[2]; put(m, p, 'arc', (h.x, h.y, h.z - 0.3 - 0.45 * seg(t, 0.55, 0.64)), (18, 0, math.degrees(math.atan2(d.x, -d.y)) + 4), 1.0, max(NIL, (0.55 + 0.45 * k) * 1.3 / KA if k > 0.02 else NIL))
        k = seg(t, 0.47, 0.56) * (1 - seg(t, 0.62, 0.78))
        if k > 0: u = seg(t, 0.47, 0.78); put(m, p, 'spl', (0.02, -2.62 - 0.25 * u, 1.12 + 0.1 * u - 0.5 * u * u), (0, 40 * u, 0), 1.0, max(NIL, k * (0.8 + 0.45 * u) / KS2))
        return crown(p, 0, 1 + 0.12 * hb, up=0.04 * hb, back=0.1 * hb, tilt=-6 * hb)
    m.clip('attack', 0.86, attack, False)
    def hit(t):
        q = bump(t, 0, 0.22, 1); f = q * math.cos(t * 7); d = lambda j: V((D0.x - 0.42 * bump(t, 0.02 + 0.05 * j, 0.36 + 0.06 * j, 0.96) , D0.y + 0.06 * q, -1)) + (H0[j] - D0) * (1 - q)
        p = merge(REST(), lids(34 * q), {'base': T(0, 0.08 * q, 0), 'body': T(0, 0.04 * q, 0, -8 * q, 3 * q, 6 * q), 'chest': R(-12 * q, 0, 10 * q), 'neck': R(-6 * q, 0, 0), 'head': R(-8 * q, 14 * f, 14 * f), 'jaw': mouth(0.6 * q), 'armL': R(-12 * q, -18 * q, 0), 'cup': R(-16 * q, 12 * q, 0), 'armR': R(4 * q, 10 * q, 0), 'wingL': R(0, -26 * f, 0), 'wingR': R(0, 26 * f, 0), 'tipL': R(0, -24 * bump(t, 0.06, 0.34, 1), 0), 'tipR': R(0, 24 * bump(t, 0.06, 0.34, 1), 0)}, veils(0, 0, back=0.5 * q), shards(lambda i: 1 + 0.22 * bump(t, 0.03 * (i % 3), 0.25, 0.9)))
        if 0 < t < 1: put(m, p, 'chip', (0, -0.25 - 0.2 * t, 1.75 - 0.5 * t * t), (30 * t, 0, 50 * t), 1.0, (5 + 11 * t ** 0.6) * (1 - seg(t, 0.55, 1)) + NIL)
        return crown(hang(p, d(0), d(1), d(2)), 0, back=0.12 * q, tilt=-10 * q, roll=8 * f)
    m.clip('hit', 0.38, hit, False)
    # one spell, three beats: she gathers it in, folded over the cup, and everything round her sinks; she throws it, and the slush
    # stands up in turn from the front to the back; she holds, and comes back to where she began
    GA = {'body': T(0, 0.12, -0.12, 24, 0, -8), 'chest': R(20, 0, -8), 'neck': R(-8, 0, 4), 'head': R(-36, 0, 8), 'wingL': R(0, 18, 0), 'wingR': R(0, -18, 0), 'tipL': R(0, 14, 0), 'tipR': R(0, -14, 0), **lids(-14)}
    RL = {'base': T(0, -0.12, 0), 'body': T(0, -0.1, 0.1, 5, 0, 14), 'chest': R(-4, 0, 16), 'neck': R(-2, 0, -10), 'head': R(-4, 0, -14), 'jaw': mouth(1), 'wingL': R(0, -20, 0), 'wingR': R(0, 20, 0), 'tipL': R(0, -20, 0), 'tipR': R(0, 20, 0), **lids(38)}
    CUPP = [(0, HLW), (0.18, (0.52, -0.72, 1.8)), (0.35, (0.34, -0.92, 1.56)), (0.44, (0.5, -0.82, 1.66)), (0.56, (0.72, -1.02, 2.42)), (0.66, (0.74, -1.06, 2.52)), (0.78, (0.74, -0.96, 2.42)), (1, HLW)]
    def pray(t):
        ga = seg(t, 0, 0.3) * (1 - seg(t, 0.4, 0.5)); rl = seg(t, 0.44, 0.57) * (1 - seg(t, 0.76, 1)); p = merge(base(0), {'pad': R(0, 0, 720 * t)}, seq(t, [(0, {}), (0.3, GA), (0.4, {**GA, 'body': T(0, 0.14, -0.14, 27, 0, -11)}), (0.56, RL, 'I'), (0.74, {**RL, 'body': T(0, -0.1, 0.07, 6, 0, 12)}, 'o'), (1, {})]), skirt(t, 0.7, flare=0.4 * rl), veils(t, 0.8, back=0.9 * rl), shards(lambda i: 1 - 0.35 * ga + 0.35 * rl * (1 + 0.3 * sn(t * 4, -abs(i - 4) * 0.12))))
        p.update(smoke(t, k=1.2))
        for i in range(NC): a = 0.46 + 0.05 * (0, 0.4, 1.4, 1.8, 3)[i]; u = seg(t, a, a + 0.05); p['cr%d' % i] = grow((1 - 0.55 * ga * (1 - u)) * (1 + u * (0.72 + 0.4 * bump(t, a + 0.02, a + 0.06, a + 0.16)) * (1 - seg(t, 0.8, 1))))
        cr = track(t, [(0, (0, 0, 0)), (0.35, (-14, 0, 0)), (0.44, (-24, 0, 0)), (0.56, (62, 0, 0)), (0.72, (70, 0, 0)), (1, (0, 0, 0))]); arm_to(m, p, 'L', track(t, CUPP), tuple(cr), pole=(0.8, 0.5, -0.7))
        arm_to(m, p, 'R', track(t, [(0, HRW), (0.35, (-0.86, -0.62, 1.98)), (0.56, (-1.24, 0.1, 2.4)), (0.74, (-1.24, 0.08, 2.38)), (1, HRW)]), (0, 0, 0), pole=(-0.7, 0.3, -0.8))
        if 0.46 < t < 0.86:
            lip = _wm(m, p, 'cup') @ V((0, -0.05, 0.42)); g_ = seg(t, 0.47, 0.58); f_ = seg(t, 0.66, 0.84); q = Vector((JL.x, JL.y, (0.03 - lip.z))) * f_; sz = (lip.z - 0.03) / -JL.z; k = g_ * (1 - f_)
            put(m, p, 'jet', tuple(lip + q), (0, 0, 0), 1.0, tuple(max(NIL, x * k / KP) for x in (1, 1, sz)))
        return crown(hang(p, *(V((-0.04 - 0.35 * bump(t, 0.46 + x, 0.58 + x, 0.9 + x * 0.5), 0.05 + 0.3 * bump(t, 0.46 + x, 0.6 + x, 0.95), -1)) for x in (0, 0.02, 0.04))), 0, 1 - 0.08 * ga + 0.16 * rl, tilt=-5 * rl, f=0.6)
    m.clip('cast', 1.6, pray)
    # she stops pretending, in three beats. She folds in on herself and goes down into her own slush; she bursts out of it to her full height with her arms
    # flung wide, her face split open and the ice standing up round her in spikes; and she hangs there, swaying, before the next one
    SW = {'body': T(0, -0.04, 0.02, 8, 0, 0), 'chest': R(6, 0, 0), 'head': R(-10, 0, 0), 'jaw': mouth(0.75), 'wingL': R(0, -14, 0), 'wingR': R(0, 14, 0), 'tipL': R(0, -22, 0), 'tipR': R(0, 22, 0), **lids(36)}
    # folded at the waist, not at the neck: the head stays back, so from under the brim she never takes her eyes off you; the linen is laid up and back
    FO = {'base': T(0, 0.1, -0.42), 'body': T(0, 0.02, -0.06, 15, 0, 0), 'chest': R(25, 0, 0), 'neck': R(-22, 0, 0), 'head': R(-28, 0, 0), 'jaw': mouth(0), 'wingL': R(0, -46, 30), 'wingR': R(0, 46, -30), 'tipL': R(0, -16, 0), 'tipR': R(0, 16, 0), **lids(8)}
    BU = {'base': T(0, -0.06, 0.34), 'body': T(0, -0.02, 0.06, -6, 0, 0), 'chest': R(-16, 0, 0), 'neck': R(-4, 0, 0), 'head': R(-6, 0, 0), 'jaw': mouth(1.25), 'wingL': R(0, -10, 0), 'wingR': R(0, 10, 0), 'tipL': R(0, -26, 0), 'tipR': R(0, 26, 0), **lids(46)}
    HO = {**BU, 'base': T(0, -0.04, 0.2), 'body': T(0, -0.02, 0.04, 3, 0, 0), 'chest': R(-5, 0, 0), 'jaw': mouth(1.0), 'tipL': R(0, -34, 0), 'tipR': R(0, 34, 0)}
    LP = [(0, (0.92, -0.62, 2.0)), (0.15, (0.6, -0.62, 1.7)), (0.27, (0.3, -0.52, 1.42)), (0.33, (0.26, -0.5, 1.4)), (0.42, (1.2, -0.42, 2.72)), (0.52, (1.22, -0.36, 2.66)), (0.86, (1.12, -0.5, 2.4)), (1, (0.92, -0.62, 2.0))]
    RP_ = [(0, (-1.06, -0.52, 2.12)), (0.15, (-0.7, -0.62, 1.8)), (0.27, (-0.42, -0.58, 1.55)), (0.33, (-0.4, -0.56, 1.54)), (0.42, (-1.22, -0.1, 2.84)), (0.52, (-1.24, -0.06, 2.78)), (0.86, (-1.18, -0.3, 2.5)), (1, (-1.06, -0.52, 2.12))]
    CD = [(0, (0.0, 0.05, -1)), (0.27, (0.08, 0.1, -1)), (0.34, (0.15, 0.2, -1)), (0.4, (-0.8, 0.1, -0.6)), (0.46, (-0.98, 0.1, 0.3)), (0.54, (-0.8, 0.0, -0.25)), (0.63, (0.12, -0.1, -1)), (0.72, (-0.42, 0.05, -0.9)), (0.82, (0.2, 0.0, -1)), (0.92, (-0.12, 0.05, -1)), (1, (0.0, 0.05, -1))]
    def rage(t):
        fo = seg(t, 0.02, 0.26) * (1 - seg(t, 0.33, 0.39)); bu = seg(t, 0.34, 0.41) * (1 - seg(t, 0.84, 1)); pk = bump(t, 0.35, 0.44, 0.66); hold = seg(t, 0.5, 0.6) * (1 - seg(t, 0.84, 0.98)); tr = sn(t * 30) * (bump(t, 0.2, 0.31, 0.36) + 0.5 * bump(t, 0.38, 0.44, 0.6)); sy_ = math.sin(math.tau * (t - 0.5) * 2.6)
        p = merge(base(0), {'pad': R(0, 0, 1080 * t)}, seq(t, [(0, SW), (0.25, FO, 's'), (0.33, {**FO, 'base': T(0, 0.02, -0.5)}), (0.41, BU, 'I'), (0.54, HO, 'o'), (0.84, HO), (1, SW, 's')]), {'body': T(0.05 * hold * sy_, 0, 0, 1.2 * tr, 5 * hold * sy_, 0), 'chest': R(0, 4 * hold * sy_, 5 * hold * sy_), 'head': R(1.5 * tr, 5 * hold * sy_ + 2 * tr, 6 * hold * sy_)}, skirt(t, 0.8, flare=0.7 * pk + 0.25 * hold), veils(t, 0.8, back=1.5 * pk + 0.5 * hold - 0.5 * fo), shards(lambda i: 1.1 - 0.5 * fo + bu * (0.42 + 0.3 * bump(t, 0.35 + 0.012 * abs(i - 4), 0.43, 0.62) + 0.1 * sn(t * 4, -abs(i - 4) * 0.14))))
        for i in range(NS): p['hm%d' % i][2] -= 0.3 * bu * (1 - 0.35 * hold)     # her height comes out of the habit: the hem stays in the slush
        for i in range(NC): a = 0.35 + 0.012 * (0, 0.5, 2, 2.4, 4)[i]; p['cr%d' % i] = grow(1.1 * (1 - 0.7 * fo) + (0.6 + 0.45 * bump(t, a, a + 0.05, a + 0.2)) * seg(t, a, a + 0.045) * (1 - seg(t, 0.82, 1)))
        q = 1 + 0.22 * pk; p['pool'] = P(s=(q, q, 1 + 0.9 * pk + 0.3 * fo)); p.update(smoke(t, k=1.0)); p['tongue'] = TNG(bu); p['ring'] = spin(m, 'ring', hn, 7 * sn(t * 2)); p['seam'] = P(s=1 + 0.02 * tr)
        arm_to(m, p, 'L', track(t, LP) + V((0.03 * hold * sy_, 0, 0.06 * hold * sy_)), (-20 * bu, 24 * bu, -14 * bu), pole=(0.7, 0.4, -0.7)); arm_to(m, p, 'R', track(t, RP_) + V((0.03 * hold * sy_, 0, -0.06 * hold * sy_)), (0, 0, 0), pole=(-0.7, 0.4, -0.7))
        return crown(hang(p, *(track(max(0, t - x), CD) for x in (0, 0.01, 0.022)), st=0.12 * pk), t * 2, 1.05 - 0.2 * fo + 0.25 * bu + 0.1 * pk, back=0.06, up=-0.02, f=0.92)
    m.clip('rage', 2.6, rage)
    # she melts: straight down through her own puddle, which widens to take her. The veil and the starch are left lying on it, one open hand,
    # the cup, a slick of cherry. The crown falls over backwards and loses three shards. The machine hits the floor and rolls
    def death(t):
        k = seg(t, 0.14, 0.78); k = k * 0.35 + 0.65 * k * k; j = bump(t, 0.0, 0.1, 0.24); e = seg(t, 0.35, 0.68); lie = seg(t, 0.5, 0.86); L_ = 2.94
        p = {'base': P(loc=(0.03 * sn(t * 3) * (1 - k), 0.05 * j + 0.1 * k, 0.03 * j - L_ * k), rot=(-5 * j, 5 * sn(t * 1.6) * k * (1 - k) * 2, 0)), 'chest': R(-10 * j + 6 * k, 0, 6 * sn(t * 3) * k * (1 - k)), 'neck': R(6 * k, 0, 0), 'head': R(-14 - 16 * j + 6 * k, 8 * sn(t * 3) * (1 - k) + 9 * lie, 0), 'jaw': mouth(j + 0.8 * k * (1 - lie)),
             'armL': R(-30 * j, -20 * j, 0), 'wingL': R(0, -20 * j + 13 * lie, 0), 'wingR': R(0, 20 * j - 7 * lie, 0), 'tipL': R(0, 24 * lie, 0), 'tipR': R(0, -18 * lie, 0), 'eyes': P(s=max(0.03, 1 - e)), 'seam': P(s=1), **lids(38 * j + 20 * seg(t, 0.1, 0.3) * (1 - e) - 36 * e),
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
        hz = track(t, [(0, HRW), (0.12, (-1.14, -0.2, 2.36)), (0.3, (-1.1, -0.4, 2.1)), (0.55, (-0.95, -0.5, 1.0)), (0.78, (-0.66, -0.58, 0.2)), (1, (-0.66, -0.58, 0.17))]); arm_to(m, p, 'R', tuple(hz), (-20 * j + 8 * lie, -6 * lie, 24 * lie), seg(t, 0.0, 0.1), pole=(-0.6, 0.3, 0.8))
        fk_ = seg(t, 0.36, 0.48)
        if fk_ > 0: put(m, p, 'foreR', tuple(track(t, [(0.36, (-0.72, -0.1, 1.6)), (0.5, (-0.78, -0.12, 1.05)), (0.6, (-0.8, -0.16, 0.55)), (0.72, (-0.72, -0.3, 0.17)), (1, (-0.62, -0.38, 0.16))])), (4 + 18 * lie, 0, -30 + 14 * lie), fk_, 1.0); p['handR'] = R(-14 * lie, 10 * lie, 0)      # what holds it up is under the slush by now
        cz = track(t, [(0, (0.7, -0.84, 1.86)), (0.2, (0.74, -0.86, 1.8)), (0.42, (0.78, -0.86, 0.3)), (0.5, (0.8, -0.86, 0.42)), (0.6, (0.84, -0.84, 0.17)), (1, (0.86, -0.8, 0.17))]); put(m, p, 'cup', tuple(cz), (0, 78 * seg(t, 0.2, 0.6) + 4 * sn(t * 2) * lie, -35 * seg(t, 0.2, 0.7)), seg(t, 0.02, 0.18), 1.0)
        hang(p, V((-0.1 * j, 0, -1))); u = max(0.0, min(1.0, (t - 0.3) / 0.14)); v = seg(t, 0.44, 0.86)                       # let go at 0.3, lands at 0.44, tips over and rolls to rest
        if u > 0:
            h = _wm(m, p, 'ch1').translation; bz = max(0.0, math.sin(min(1.0, max(0.0, (t - 0.44) / 0.12)) * math.pi)) * 0.12; lie2 = seg(t, 0.44, 0.58)
            put(m, p, 'ch1', (h.x + (-1.15 - h.x) * u - 0.45 * v, h.y + (-0.82 - h.y) * u - 0.1 * v, (h.z + (1.62 - h.z) * u * u) * (1 - lie2) + 0.32 * lie2 + bz), (0, 86 * lie2, 0), 1.0); p['ch2'] = P(); p['cen'] = R(0, 0, -200 * v)
        return p
    m.clip('death', 1.9, death, False)
