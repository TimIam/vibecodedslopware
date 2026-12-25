"""The things that live in the rivers and lakes (docs/SWIMMING.md): six models on the second-edition kit (monlib_a).

They are fought in the water, from above: what stands over the waterline (LINE, metres above the origin; the same
number is in js/swim-lines.js) has to say who it is by itself. Everything under it is dim, but there: they roll over
when they die, and they are seen whole in portraits. None of them ever touches the floor, so m.floor is off.

  mon_w_pike      a pike whose bars are a barcode, in the white collar it was scanned by        a long arrow
  mon_w_snapper   a snapping turtle under a sunken shopping basket                               a red lattice box
  mon_w_bagjelly  a carrier bag that learned to swim, trailing till receipts                     a white puff with ears
  mon_w_lobster   half raw, half cooked: two for one. Price flag, lemon, one rubber band left    two claws and a flag
  mon_w_frog      a bullfrog under a wet-floor sign                                              a yellow roof on a green hill
  mon_w_eel       an electric eel that ate a checkout: belt, divider and all                     humps in a row

Clips: idle, swim (and the same thing again as move), attack, hit, death.
"""
import monlib_a
from monlib_a import *
from monlib import _align

LINE = dict(mon_w_pike=0.4, mon_w_snapper=0.4, mon_w_bagjelly=0.52, mon_w_lobster=0.33, mon_w_frog=0.4, mon_w_eel=0.36)
PAPER = C('#f4efe0'); INK = C('#1b1a22'); STICKER = C('#ffd21c'); PRICE = C('#d8261c')


def same(m):
    """move is swim: the game asks for either."""
    m.clips['move'] = m.clips['swim']


def ringband(m, y, zc, rx, rz, w, th, cols, bone, mat='satin', a0=-90.0, arc=360.0, lean=0.0):
    """A band round a body that lies along Y: one flat colour per segment, so print on it stays crisp."""
    n = len(cols); v, vc, f = [], [], []
    for k, c in enumerate(cols):
        o = len(v)
        for q in (k, k + 1):
            a = math.radians(a0 + arc * q / n); d = V((math.cos(a), 0, math.sin(a)))
            for (yy, t) in ((-w / 2, 0.0), (-w / 2, th), (w / 2, th), (w / 2, 0.0)):
                v.append(V((d.x * (rx + t), y + yy + lean * d.z, zc + d.z * (rz + t)))); vc.append(c if t else dark(c, 0.55))
        f += [(o + j, o + j + 1, o + 5 + j, o + 4 + j) for j in range(3)]
    ctr = V((0, y, zc)); g = []
    for q in f:
        nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]); mid = sum((v[i] for i in q), Vector()) / 4
        out = mid - ctr
        if abs(nn.normalized().y) > 0.7:
            out = V((0, mid.y - y, 0))
        g.append(q if nn.dot(out) > 0 else tuple(reversed(q)))
    return m.mesh(v, g, vc, bone, mat, 30)


def finfan(m, base, tips, cols, bone, w=None, ray=0.011, mid=0.55, va=(1.0, 0.95, 0.88), notch=0.06):
    """A fin: a web between rays that run from base[i] to tips[i]."""
    n = len(base); v, vc, a, f = [], [], [], []; W = []
    for i in range(n):
        p, q = V(base[i]), V(tips[i])
        v += [p, p.lerp(q, mid), q]; vc += [cols[0], cols[1], cols[2]]; a += list(va)
        W += [w[i] if w else {bone: 1.0}] * 3
        if i < n - 1:                                       # the web sags between two rays
            r, s = V(base[i + 1]), V(tips[i + 1]); p2, q2 = p.lerp(r, 0.5), q.lerp(s, 0.5); q2 = q2.lerp(p2, notch * 2)
            v += [p2, p2.lerp(q2, mid), q2]; vc += [cols[0], mix(cols[1], cols[2], 0.4), light(cols[2], 0.15)]; a += [va[0], va[1] - 0.12, va[2] - 0.14]
            W += [w[i] if w else {bone: 1.0}] * 3
    for i in range(2 * n - 2):
        for j in range(2):
            f.append((i * 3 + j, i * 3 + j + 1, i * 3 + 4 + j, i * 3 + 3 + j))
    m.mesh(v, f, vc, bone, 'film', 180, va=a, w=W, vt=[0.45] * len(v))
    for i in range(n):
        p, q = V(base[i]), V(tips[i])
        pc = m.ctube([p, p.lerp(q, 0.5), p.lerp(q, 1.03)], [ray, ray * 0.75, ray * 0.3], [dark(cols[0], 0.7), dark(cols[1], 0.62), cols[1]], bone, n=4, sub=1, caps=False, mat='gloss')
        if w:
            pc['w'] = [w[i]] * len(pc['v'])


def bars(m, c, u, v_, n, rows, bone, mat='paper', t=0.004):
    """Print on a flat thing: rows of (x along u, y along v_, width, height, colour) lying on the plane through c."""
    u, v_, n = V(u).normalized(), V(v_).normalized(), V(n).normalized()
    R = Matrix((u, v_, n)).transposed()
    for (x, y, w, h, col) in rows:
        m.box(V(c) + u * x + v_ * y + n * t, (w, h, t), col, bone, rot=R, mat=mat)


def pincer(m, sx, arm, hand, pin, S, elbow, palm, d, up, K, SH, TOP, PALE, TIPC):
    """A big claw: arm from S over elbow to palm, jaws along d; the upper one turns on `pin`."""
    d, u = V(d).normalized(), V(up); u = (u - d * u.dot(d)).normalized(); s_ = d.cross(u); c = V(palm)
    m.ctube([S, S.lerp(elbow, 0.5) + V((sx * 0.03, 0, 0.04)), elbow], [0.075 * K, 0.085 * K, 0.07 * K], [SH, light(SH, 0.08), PALE], arm, n=8, sub=2, mat='chitin')
    m.ctube([elbow, elbow.lerp(c, 0.45) + u * 0.03, c - d * 0.08 * K], [0.06 * K, 0.09 * K, 0.08 * K], [PALE, SH, SH], hand, n=8, sub=2, mat='chitin')
    m.ctube([c - d * 0.14 * K, c - d * 0.05 * K, c + d * 0.09 * K, c + d * 0.2 * K], [0.07 * K, 0.17 * K, 0.19 * K, 0.13 * K], [PALE, SH, TOP, SH], hand, n=12, sub=3, squash=(1.12, 0.66), mat='chitin', up=s_)
    for k in range(4):
        m.claw(c + s_ * (-sx * 0.17 * K) + d * (-0.06 + 0.075 * k) * K, s_ * -sx + d * 0.3, 0.055 * K, 0.028 * K, hand, col=light(SH, 0.3), curve=0.1, n=5, mat='chitin')
        m.ball(c + d * (-0.05 + 0.07 * k) * K + u * (0.115 - 0.012 * k) * K + s_ * (0.03 * (k % 2 * 2 - 1)) * K, 0.02 * K, light(TOP, 0.3), hand, mat='chitin', sub=1)
    lo = [c + d * 0.13 * K + s_ * sx * 0.1 * K, c + d * 0.33 * K + s_ * sx * 0.14 * K, c + d * 0.54 * K + s_ * sx * 0.03 * K]
    m.ctube(lo, [0.09 * K, 0.07 * K, 0.01 * K], [SH, SH, TIPC], hand, n=8, sub=3, mat='chitin', squash=(1.05, 0.8), up=s_)
    hi = [c + d * 0.13 * K - s_ * sx * 0.09 * K, c + d * 0.33 * K - s_ * sx * 0.15 * K, c + d * 0.57 * K - s_ * sx * 0.02 * K]
    m.ctube(hi, [0.1 * K, 0.09 * K, 0.01 * K], [SH, TOP, TIPC], pin, n=8, sub=3, mat='chitin', squash=(1.05, 0.8), up=s_)
    for k in range(4):
        t = 0.24 + 0.065 * k
        m.claw(c + d * t * K + s_ * sx * (0.07 - 0.006 * k) * K, s_ * -sx, 0.045 * K, 0.022 * K, hand, n=4, col=C('#fff2d4')); m.claw(c + d * (t + 0.03) * K - s_ * sx * (0.075 - 0.008 * k) * K, s_ * sx, 0.04 * K, 0.02 * K, pin, n=4, col=C('#fff2d4'))
    return c, d, u, s_


# ------------------------------------------------------------------ mon_w_pike
# Somebody scanned it. The bars never washed off, and neither did the grudge.

CODE = (0.07, 0.035, 0.04, 0.05, 0.11, 0.04, 0.04, 0.035, 0.04, 0.06, 0.09, 0.04, 0.04, 0.045, 0.11, 0.05, 0.04, 0.05, 0.07)


@beast('mon_w_pike', tris=8300, size=0.9)
def mon_w_pike(m):
    GOLD_ = C('#b7a63c'); OLIVE = C('#4d5f22'); DEEP = C('#1c2a18'); BELLY = C('#f0e6c0'); FIN = C('#e0561e'); MOUTH = C('#8a2436')
    m.keep_col(BELLY, MOUTH, FIN); m.floor = False
    B = m.bone
    B('body', (0, 0.0, 0.4)); B('neck', (0, -0.5, 0.42), 'body'); B('head', (0, -0.78, 0.42), 'neck'); B('jaw', (0, -0.84, 0.34), 'head'); B('lids', (0, -0.95, 0.55), 'head')
    B('t1', (0, 0.32, 0.4), 'body'); B('t2', (0, 0.72, 0.4), 't1'); B('t3', (0, 1.08, 0.4), 't2'); B('fan', (0, 1.36, 0.4), 't3')
    B('finL', (0.19, -0.42, 0.3), 'body'); B('finR', (-0.19, -0.42, 0.3), 'body'); B('sail', (0, 0.72, 0.52), 't2'); B('tag', (0.12, -0.5, 0.68), 'neck')
    m.ell((0, -0.62, 0.42), (0.235, 0.3, 0.225), OLIVE, 'neck', mat='scales', sub=3)
    # the duck's bill of a pike, flat, long, and mostly hinge
    m.ell((0, -0.9, 0.44), (0.2, 0.3, 0.15), OLIVE, 'head', mat='scales', sub=3); m.ell((0, -1.2, 0.435), (0.15, 0.32, 0.075), OLIVE, 'head', mat='scales', sub=3); m.ell((0, -1.46, 0.435), (0.125, 0.12, 0.055), OLIVE, 'head', mat='scales')
    m.ell((0, -1.13, 0.325), (0.14, 0.4, 0.06), OLIVE, 'jaw', fuse='j', mat='scales', sub=3); m.ell((0, -1.5, 0.35), (0.115, 0.1, 0.055), OLIVE, 'jaw', fuse='j', mat='scales')
    for sx in (1, -1):
        m.ell((sx * 0.105, -0.94, 0.53), (0.075, 0.13, 0.06), OLIVE, 'head', mat='scales'); m.ell((sx * 0.17, -0.78, 0.38), (0.07, 0.17, 0.13), OLIVE, 'head', mat='scales')
    m.fuse_tris = {'a': 2300, 'j': 420}; m.voxels = {'a': 0.016, 'j': 0.014}

    def skin_(y, up, p):
        c = mix(GOLD_, OLIVE, smooth01((up - 0.55) / 0.5)); k = noise.noise(p * 9); c = mix(c, light(GOLD_, 0.3), 0.55 * smooth01((k - 0.08) / 0.18) * (1 - smooth01(up)))
        return mix(c, BELLY, smooth01((-up - 0.12) / 0.4))

    def tone(p, n, c):
        c = skin_(p.y, n.z, p); return mix(c, DEEP, 0.75 * smooth01((noise.noise(p * 11 + Vector((4, 1, 0))) - 0.02) / 0.12) * smooth01((n.z + 0.1) / 0.6)) if p.z > 0.38 else mix(c, BELLY, 0.6 if p.y < -0.8 else 0)
    m.tones.append(tone)
    # ---- the long part is lofted by hand, a ring on each side of every edge, so the code on it stays sharp enough to scan
    PROF = ((-0.66, 0.235, 0.225), (-0.45, 0.262, 0.252), (-0.2, 0.275, 0.27), (0.05, 0.27, 0.27), (0.3, 0.25, 0.255), (0.55, 0.215, 0.225), (0.8, 0.168, 0.185), (1.0, 0.13, 0.15), (1.2, 0.098, 0.12), (1.4, 0.062, 0.1), (1.47, 0.02, 0.07))
    PIV = ((-0.5, 'body'), (0.32, 't1'), (0.72, 't2'), (1.08, 't3'), (1.36, 'fan'))
    ys = [-0.66, -0.52, -0.42] + [y for i in range(len(CODE) + 1) for y in [-0.36 + sum(CODE[:i]) + e for e in (-0.003, 0.003)]]
    ys += [y for y in (0.68, 0.78, 0.88, 0.98, 1.08, 1.18, 1.28, 1.36, 1.42, 1.47) if y > ys[-1] + 0.03]; Q = 18; v, vc, w, f = [], [], [], []
    for y in ys:
        i = max(0, min(len(PROF) - 2, next((k for k in range(len(PROF) - 1) if y <= PROF[k + 1][0]), len(PROF) - 2))); (ya, ra, ha), (yb, rb, hb) = PROF[i], PROF[i + 1]; e = (y - ya) / (yb - ya); rx, rz = lerp(ra, rb, e), lerp(ha, hb, e)
        wt = {'neck': 1.0}
        for (pv, b) in PIV:
            k = smooth01((y - pv + 0.09) / 0.18); wt = {x: q * (1 - k) for x, q in wt.items()}; wt[b] = wt.get(b, 0) + k
        wt = {x: q for x, q in wt.items() if q > 0.01}; on, z0, yy = False, 0.0, -0.36
        for i, c_ in enumerate(CODE):
            if yy <= y < yy + c_:
                on = i % 2 == 0; z0 = -0.12 if c_ > 0.045 else 0.12
            yy += c_
        for j in range(Q):
            a = math.tau * j / Q; d = V((math.cos(a), 0, math.sin(a))); p = V((d.x * rx, y, 0.41 + d.z * rz)); c = skin_(y, d.z, p)
            v.append(p); vc.append(DEEP if on and d.z > z0 else c); w.append(wt)
    for i in range(len(ys) - 1):
        for j in range(Q):
            f.append((i * Q + j, i * Q + (j + 1) % Q, (i + 1) * Q + (j + 1) % Q, (i + 1) * Q + j))
    m.mesh(v, f, vc, 'body', 'scales', 180, w=w, fix=True)
    m.ell((0, -1.17, 0.375), (0.1, 0.34, 0.018), MOUTH, 'jaw', fuse=None, mat='gloss', sub=2); m.ell((0, -1.17, 0.405), (0.1, 0.32, 0.014), dark(MOUTH, 0.6), 'head', fuse=None, mat='gloss', sub=2)
    for sx in (1, -1):
        m.orb((sx * 0.135, -0.965, 0.545), 0.066, (sx * 0.75, -0.75, 0.62), 'head', iris='#ffd02a', white=C('#241c10'), pupil=0.4, iris_r=1.05, lid=OLIVE, lid_open=34, lid_tilt=24, lidbone='lids', n=10, lid_mat='scales')
        for k in range(8):                                            # needles, the lower ones outside the lip
            y_ = -0.95 - 0.072 * k; x = 0.135 - 0.006 * k
            m.claw((sx * x, y_, 0.35), (sx * 0.35, -0.12, 1), 0.105 if k % 3 == 1 else 0.06, 0.014, 'jaw', curve=-0.12, n=4, up=(0, 1, 0)); m.claw((sx * (x - 0.012), y_ - 0.035, 0.415), (sx * 0.25, -0.1, -1), 0.06 if k % 2 else 0.04, 0.012, 'head', curve=0.1, n=4, up=(0, 1, 0))
        for k in range(3):
            m.shard((sx * (0.232 - 0.004 * k), -0.68 + 0.055 * k, 0.5), (sx * 0.05, 0.12, -1), (sx, 0, 0), 0.2, 0.017, 0.012, 'quill', (MOUTH, FIN, MOUTH), 'neck', mat='gloss', closed=True, tint=0.0)
        # paddles
        o = V((sx * 0.2, -0.42, 0.3)); n = 5
        finfan(m, [o + V((0, 0.03 * k, -0.01 * k)) for k in range(n)], [o + V((sx * (0.4 - 0.05 * k), 0.1 + 0.09 * k, 0.05 - 0.02 * k)) for k in range(n)], (OLIVE, FIN, light(FIN, 0.3)), 'finL' if sx > 0 else 'finR')
        finfan(m, [V((sx * 0.12, 0.38 + 0.04 * k, 0.24)) for k in range(4)], [V((sx * (0.3 - 0.04 * k), 0.52 + 0.08 * k, 0.12)) for k in range(4)], (OLIVE, FIN, light(FIN, 0.3)), 't1')
    # the sail, far back as a pike wears it, and its mirror below; the tail
    n = 7
    finfan(m, [V((0, 0.62 + 0.065 * k, 0.55 - 0.012 * k)) for k in range(n)], [V((0, 0.78 + 0.1 * k, 0.86 + 0.09 * math.sin(math.pi * (k + 0.6) / n) - 0.03 * k)) for k in range(n)], (dark(OLIVE, 0.8), FIN, light(FIN, 0.35)), 'sail', ray=0.014)
    finfan(m, [V((0, 0.7 + 0.06 * k, 0.25 + 0.008 * k)) for k in range(5)], [V((0, 0.84 + 0.09 * k, 0.03 + 0.03 * k)) for k in range(5)], (dark(OLIVE, 0.8), FIN, light(FIN, 0.35)), 't2')
    n = 9
    finfan(m, [V((0, 1.42, 0.3 + 0.025 * k)) for k in range(n)], [V((0, 1.62 + 0.3 * abs(k - 4) / 4 * 1.05, 0.4 + 0.115 * (k - 4))) for k in range(n)], (dark(OLIVE, 0.8), FIN, light(FIN, 0.35)), 'fan', ray=0.015)
    with m.keep():      # the collar, printed all the way over
        cols = []; rnd = random.Random(11)
        for k in range(46):
            a = (k + 0.5) / 46 * 360 - 90; top = 22 < a < 158
            cols.append(INK if top and rnd.random() < 0.52 else PAPER)
        ringband(m, -0.5, 0.42, 0.262, 0.252, 0.2, 0.018, cols, 'neck', mat='satin')
        for yy in (-0.608, -0.392):
            ringband(m, yy, 0.42, 0.264, 0.254, 0.026, 0.026, [C('#e8e2d0')] * 24, 'neck', mat='satin')
        t0 = V((0.15, -0.46, 0.665)); m.torus(t0, 0.03, 0.007, STEEL, 'tag', rot=(0, 70, 0), n=8, m=4, mat='gloss')      # REDUCED: the yellow sticker everybody knows
        R = _r3((0, 26, 14)); c = t0 + V((0.13, 0.03, -0.045))
        m.box(c, (0.24, 0.17, 0.012), STICKER, 'tag', rot=R, bevel=0.004, mat='satin'); U = R @ V((1, 0, 0)); W_ = R @ V((0, 1, 0)); N = R @ V((0, 0, 1))
        bars(m, c + N * 0.006, U, W_, N, [(0, 0.052, 0.19, 0.03, PRICE), (-0.05, -0.02, 0.022, 0.075, INK), (0.0, -0.02, 0.04, 0.075, INK), (0.055, -0.02, 0.03, 0.075, INK)], 'tag', mat='satin')
    # ---------------------------------------------------------------- motion
    m.spring('tag', (0.36, -0.42, 0.6), f=2.6, damp=0.16, limit=50); m.spring('sail', (0, 0.95, 0.95), f=4, damp=0.3, limit=14)
    CH = (('head', 0.32), ('neck', 0.18), ('t1', -0.05), ('t2', -0.2), ('t3', -0.35), ('fan', -0.5))

    def wave(t, a, f=1.0):
        g = {'head': -0.35, 'neck': -0.3, 't1': 0.55, 't2': 0.9, 't3': 1.15, 'fan': 1.5}
        return {b: P(rot=(0, 0, a * g[b] * sn(t * f, ph))) for b, ph in CH}

    def fins(t, a, f=1.0):
        return {'finL': P(rot=(0, -a * sn(t * f) - 8, a * 0.6 * sn(t * f, 0.25))), 'finR': P(rot=(0, a * sn(t * f, 0.1) + 8, -a * 0.6 * sn(t * f, 0.35)))}

    def idle(t):           # hangs there like a log with an opinion
        g = bump(t, 0.55, 0.62, 0.74)
        return merge(wave(t, 5), fins(t, 16, 2), {'body': P(loc=(0, 0, 0.015 * sn(t)), rot=(1.5 * sn(t, 0.2), 2 * sn(t, 0.4), 0)), 'jaw': P(rot=(4 + 3 * sn(t * 2) + 20 * g, 0, 0)), 'head': P(rot=(-6 * g, 0, 0))}, lids(t, 0.2, 0.86, deg=80))
    m.clip('idle', 2.6, idle, True)
    m.clip('swim', 0.8, lambda t: merge(wave(t, 17), fins(t, 10), {'body': P(loc=(0.03 * sn(t, 0.1), 0, 0.012 * sn(t * 2)), rot=(-2, 4 * sn(t), 3 * sn(t, 0.1))), 'jaw': P(rot=(5 + 2 * sn(t), 0, 0))}), True)

    def attack(t):         # bends like a bow and goes off like one: half out of the water, shakes what it has
        w = pulse(t, 0.0, 0.18, 0.24, 0.33); k = snap(t, 0.26, 0.4) * (1 - seg(t, 0.62, 1.0)); sh = pulse(t, 0.42, 0.46, 0.62, 0.74); s = sn(t * 6) * sh
        return merge(wave(t, 24 * (1 - k * 0.5), 2), {'body': P(loc=(0, 0.2 * w - 0.62 * k, -0.05 * w + 0.13 * k), rot=(5 * w - 13 * k, 14 * s, 12 * w)), 'neck': P(rot=(-6 * k, 0, -16 * w + 14 * s)), 'head': P(rot=(-10 * w - 14 * k + 10 * sh, 0, -14 * w + 16 * s)), 'jaw': P(rot=(18 * w + 48 * bump(t, 0.22, 0.34, 0.46) + 6 * sh, 0, 0)),
                                                     'finL': P(rot=(0, -40 * k, -30 * k)), 'finR': P(rot=(0, 40 * k, 30 * k)), 'lids': P(rot=(30 * k, 0, 0))})
    m.clip('attack', 0.7, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.05 * k, 0.1 * k, -0.05 * k), rot=(6 * k, 22 * k, 0)), 'neck': P(rot=(0, 0, 14 * k)), 'head': P(rot=(-8 * k, 0, 16 * k)), 'jaw': P(rot=(26 * k, 0, 0)), 't1': P(rot=(0, 0, 14 * k)), 't2': P(rot=(0, 0, 16 * k)), 't3': P(rot=(0, 0, 14 * k)), 'lids': P(rot=(80 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):          # one last thrash, over it goes, and up comes the belly
        th = pulse(t, 0.0, 0.06, 0.2, 0.34); a = seg(t, 0.2, 0.62); b = bump(t, 0.6, 0.72, 0.9)
        return merge(wave(t, 30 * th, 4), {'body': P(loc=(0, 0, -0.1 * bump(t, 0.1, 0.35, 0.6) + 0.09 * a + 0.02 * b), rot=(-3 * a, 172 * a + 10 * b, 6 * a)), 'head': P(rot=(14 * a, 0, 9 * a)), 'jaw': P(rot=(30 * th + 22 * a, 0, 0)), 't1': P(rot=(-4 * a, 0, -9 * a)), 't2': P(rot=(-6 * a, 0, -12 * a)), 't3': P(rot=(-8 * a, 0, -14 * a)), 'fan': P(rot=(0, 30 * a, -12 * a)),
                                             'finL': P(rot=(0, 34 * a, 0)), 'finR': P(rot=(0, -26 * a, 0)), 'lids': P(rot=(60 * a, 0, 0))})
    m.clip('death', 1.5, death, False); same(m)


def _r3(rot):
    return Euler([math.radians(a) for a in rot], 'XYZ').to_matrix()


# ------------------------------------------------------------------ mon_w_snapper
# Every river gets a basket sooner or later. This one got a tenant.

@beast('mon_w_snapper', tris=8900, size=1.0)
def mon_w_snapper(m):
    HIDE = C('#6f7a3a'); DARK = C('#39452a'); PALE = C('#d8cf8e'); BEAK = C('#b59a55'); BASK = C('#e02a1c'); MOSS = C('#4e7a26'); MUD = C('#33301e'); MOUTH = C('#b8485a')
    m.floor = False; B = m.bone
    B('body', (0, 0.05, 0.4)); B('neck', (0, -0.62, 0.36), 'body'); B('head', (0, -0.95, 0.45), 'neck'); B('jaw', (0, -0.98, 0.38), 'head'); B('lids', (0, -1.12, 0.58), 'head')
    B('t1', (0, 0.74, 0.32), 'body'); B('t2', (0, 1.02, 0.31), 't1'); B('t3', (0, 1.28, 0.3), 't2')
    B('hdlL', (0.72, 0.05, 0.42), 'body'); B('hdlR', (-0.72, 0.05, 0.42), 'body'); B('lily', (-0.2, 0.28, 0.9), 'body')
    for s, sx in (('L', 1), ('R', -1)):
        B('f' + s, (sx * 0.5, -0.45, 0.32), 'body'); B('f' + s + '2', (sx * 0.82, -0.62, 0.32), 'f' + s); B('h' + s, (sx * 0.5, 0.5, 0.3), 'body'); B('h' + s + '2', (sx * 0.78, 0.68, 0.3), 'h' + s)
    old, m.tint = m.tint, 0.0                     # a variant's colour is the basket's: the tenant is always this green
    m.ell((0, 0.05, 0.3), (0.62, 0.74, 0.2), HIDE, 'body', mat='hide', sub=3)
    m.cap((0, -0.55, 0.36), (0, -0.95, 0.44), 0.2, 0.17, HIDE, 'neck', mat='hide')
    for k in range(3):                             # a neck that has been folded away for a hundred years
        m.ell((0, -0.64 - 0.085 * k, 0.375 + 0.022 * k), (0.225 - 0.012 * k, 0.05, 0.19 - 0.01 * k), HIDE, 'neck', mat='hide')
    m.ell((0, -1.06, 0.48), (0.25, 0.27, 0.17), HIDE, 'head', mat='hide', sub=3); m.ell((0, -1.27, 0.47), (0.16, 0.15, 0.11), HIDE, 'head', mat='hide', sub=3); m.ell((0, -1.12, 0.365), (0.2, 0.25, 0.07), HIDE, 'jaw', fuse='j', mat='hide', sub=3)
    for sx in (1, -1):
        s = 'L' if sx > 0 else 'R'
        m.ell((sx * 0.13, -1.13, 0.585), (0.085, 0.11, 0.065), HIDE, 'head', mat='hide'); m.ell((sx * 0.2, -0.96, 0.44), (0.1, 0.14, 0.12), HIDE, 'head', mat='hide')
        m.cap((sx * 0.42, -0.42, 0.32), (sx * 0.8, -0.6, 0.33), 0.15, 0.11, HIDE, 'f' + s, mat='hide'); m.ell((sx * 0.98, -0.72, 0.33), (0.21, 0.13, 0.055), HIDE, 'f' + s + '2', rot=(0, 0, -32 * sx), mat='hide', sub=3)
        m.cap((sx * 0.42, 0.48, 0.3), (sx * 0.76, 0.67, 0.31), 0.14, 0.1, HIDE, 'h' + s, mat='hide'); m.ell((sx * 0.9, 0.8, 0.31), (0.18, 0.12, 0.05), HIDE, 'h' + s + '2', rot=(0, 0, 42 * sx), mat='hide', sub=3)
        for k in range(4):
            a = math.radians(-58 + 24 * k); d = V((sx * math.cos(a), math.sin(a), 0)); m.claw(V((sx * 1.0, -0.73, 0.33)) + d * 0.17, d, 0.11, 0.026, 'f' + s + '2', col=BEAK, curve=0.2, n=5)
            a = math.radians(14 + 24 * k); d = V((sx * math.cos(a), math.sin(a), 0)); m.claw(V((sx * 0.91, 0.81, 0.31)) + d * 0.14, d, 0.09, 0.024, 'h' + s + '2', col=BEAK, curve=0.2, n=5)
    m.tube([(0, 0.66, 0.32), (0, 0.95, 0.32), (0, 1.22, 0.32), (0, 1.56, 0.34)], [0.13, 0.09, 0.06, 0.02], HIDE, bones=['t1', 't1', 't2', 't3'], mat='hide')
    m.fuse_tris = {'a': 3000, 'j': 300}; m.voxels = {'a': 0.022, 'j': 0.016}

    def tone(p, n, c):
        k = noise.noise(p * 6); c = mix(c, DARK, 0.75 * smooth01((n.z - 0.1) / 0.8) * smooth01((k + 0.35) / 0.5)); q = noise.noise(p * 15 + Vector((3, 0, 1)))
        c = mix(c, PALE, 0.5 * smooth01((q - 0.18) / 0.12)); stripe = smooth01((math.sin(p.x * 34 + 3 * k) - 0.55) / 0.3) if p.y < -0.6 else 0
        return mix(mix(c, PALE, 0.55 * stripe), PALE, smooth01((-n.z - 0.25) / 0.4))
    m.tones.append(tone)
    m.coat(lambda p, n: 1.0 if n.z > -0.1 and (abs(p.x) > 0.5 or p.y < -0.62 or p.y > 0.72) and p.y > -1.2 else 0, lambda p, n: (p.x * 0.4, 1, 0), L=0.07, W=0.032, H=0.02, gap=0.1, prof='tuft', mat='hide', lift=0.35, tone=(0.7, 1.05, 1.35)); m.coat_tris = 700
    # the beak: two hooked halves
    m.ctube([(0, -1.2, 0.5), (0, -1.33, 0.49), (0, -1.43, 0.435), (0, -1.45, 0.33)], [0.09, 0.095, 0.07, 0.008], [HIDE, mix(HIDE, BEAK, 0.6), BEAK, dark(BEAK, 0.45)], 'head', n=8, sub=3, squash=(1.75, 0.5), mat='bone')
    m.ctube([(0, -1.2, 0.35), (0, -1.34, 0.355), (0, -1.41, 0.41)], [0.09, 0.08, 0.02], [mix(HIDE, BEAK, 0.5), BEAK, dark(BEAK, 0.6)], 'jaw', n=8, sub=2, squash=(1.7, 0.5), mat='bone')
    m.ell((0, -1.17, 0.415), (0.13, 0.17, 0.02), MOUTH, 'jaw', fuse=None, mat='gloss', sub=1)
    for sx in (1, -1):
        m.orb((sx * 0.155, -1.17, 0.605), 0.06, (sx * 0.7, -0.8, 0.6), 'head', iris='#ff8a1e', white=C('#2a2012'), pupil=0.42, iris_r=1.05, lid=HIDE, lid_open=30, lid_tilt=22, lidbone='lids', n=10, lid_mat='hide')
        m.ball((sx * 0.04, -1.39, 0.5), 0.014, dark(BEAK, 0.3), 'head', mat='gloss', sub=1)
    for k in range(6):                             # the saw down its tail
        y = 0.78 + 0.125 * k; m.shard((0, y, 0.43 - 0.022 * k), (0, 0.45, 1), (0, -1, 0.4), 0.15 - 0.013 * k, 0.055 - 0.005 * k, 0.03, 'spine', (DARK, HIDE, PALE), 't1' if k < 2 else 't2' if k < 4 else 't3', mat='hide', closed=True)
    # what grew in the basket: mud, weed, the odd tin
    m.ell((0, 0.05, 0.56), (0.55, 0.68, 0.2), MOSS, 'body', fuse='b', mat='moss', sub=3)
    rnd = random.Random(7)
    for k in range(9):
        a = rnd.random() * math.tau; r = rnd.random() ** 0.5; m.ell((math.cos(a) * r * 0.42, 0.05 + math.sin(a) * r * 0.52, 0.68 + 0.05 * rnd.random()), (0.13 + 0.06 * rnd.random(), 0.13 + 0.06 * rnd.random(), 0.08), (MOSS, mix(MOSS, MUD, 0.5), light(MOSS, 0.12))[k % 3], 'body', fuse='b', mat='moss')
    m.fuse_tris['b'] = 620; m.voxels['b'] = 0.03
    m.tint = 1.0
    # ---- the basket, bottom up: rim, ribs, floor. Everything a rounded, worn, moulded bar
    def rr(hx, hy, r, z, n=3):                     # a rounded rectangle, counter-clockwise
        out = []
        for (cx, cy, a0) in ((hx - r, hy - r, 0), (-hx + r, hy - r, 90), (-hx + r, -hy + r, 180), (hx - r, -hy + r, 270)):
            out += [V((cx + r * math.cos(math.radians(a0 + 90 * i / n)), 0.05 + cy + r * math.sin(math.radians(a0 + 90 * i / n)), z)) for i in range(n + 1)]
        return out
    def loop(hx, hy, r, z, w, h, col):
        pts = rr(hx, hy, r, z); N = len(pts); v, f, vc = [], [], []
        for i, p in enumerate(pts):
            d = (pts[(i + 1) % N] - pts[i - 1]).normalized(); o = V((d.y, -d.x, 0))
            for (a, b, k) in ((-w, -h, 0.6), (w, -h, 0.75), (w, h * 0.5, 1.0), (w * 0.55, h, 1.12), (-w * 0.55, h, 1.05), (-w, h * 0.5, 0.8)):
                v.append(p + o * a + V((0, 0, b))); vc.append(tuple(min(1, x * k) for x in col))
        for i in range(N):
            for j in range(6):
                f.append((i * 6 + j, i * 6 + (j + 1) % 6, ((i + 1) % N) * 6 + (j + 1) % 6, ((i + 1) % N) * 6 + j))
        m.mesh(v, f, vc, 'body', 'satin', 45, fix=True)
    loop(0.74, 0.88, 0.16, 0.44, 0.05, 0.05, BASK); loop(0.62, 0.755, 0.13, 0.865, 0.032, 0.032, BASK); loop(0.685, 0.82, 0.15, 0.65, 0.018, 0.024, dark(BASK, 0.9))
    def bar(a, b, r, col=BASK):
        a, b = V(a), V(b); d = (b - a).normalized(); R = Matrix.Identity(3)
        q = d.to_track_quat('Y', 'Z').to_matrix(); m.box((a + b) / 2, (r * 2, (b - a).length, r * 1.3), tuple(min(1, x * (0.88 + 0.2 * rnd.random())) for x in col), 'body', rot=q, mat='satin')
    for k in range(6):
        x = -0.5 + 0.2 * k; bar((x, -0.7, 0.868), (x, 0.8, 0.868), 0.021)
        for sy, yy, y2 in ((-1, -0.83, -0.705), (1, 0.93, 0.805)):
            if not (sy < 0 and k == 4):            # one rib has gone where something bit it
                bar((x * 1.16, yy, 0.45), (x, y2, 0.862), 0.021)
    for k in range(7):
        y = -0.6 + 0.217 * k; bar((-0.62, y, 0.86), (0.62, y, 0.86), 0.021)
        for sx in (1, -1):
            bar((sx * 0.74, (y - 0.05) * 1.14 + 0.05, 0.45), (sx * 0.62, y, 0.862), 0.021)
    # its two handles, knocked flat and riding the water on either side
    for s, sx in (('L', 1), ('R', -1)):
        h = [(sx * 0.77, -0.42, 0.47), (sx * 0.93, -0.38, 0.47), (sx * 1.07, -0.16, 0.45), (sx * 1.1, 0.05, 0.44), (sx * 1.07, 0.26, 0.45), (sx * 0.93, 0.48, 0.47), (sx * 0.77, 0.52, 0.47)]
        m.ctube(h, [0.026, 0.026, 0.026, 0.04, 0.026, 0.026, 0.026], [dark(INK, 1.6), INK, INK, light(INK, 0.12), INK, INK, dark(INK, 1.6)], 'hdl' + s, n=6, sub=2, mat='satin', tint=0.0)
    with m.keep():
        # a price label gone soft, still on the basket floor, and the pond's own decoration
        R = _r3((0, 0, 9)); c = V((0.27, -0.33, 0.9)); m.box(c, (0.34, 0.24, 0.014), PAPER, 'body', rot=R, mat='satin'); bars(m, c + V((0, 0, 0.007)), R @ V((1, 0, 0)), R @ V((0, 1, 0)), (0, 0, 1), [(-0.03, 0.07, 0.24, 0.045, PRICE)] + [(-0.12 + 0.045 * i, -0.04, (0.012, 0.024, 0.012, 0.03, 0.016, 0.012)[i], 0.11, INK) for i in range(6)], 'body', mat='satin')
        c = V((-0.24, 0.3, 0.915)); n = 14; v = [c + V((0, 0, 0.012))]; vc = [C('#a8d850')]
        for k in range(n):
            a = math.tau * (k + 0.7) / (n + 0.4); r = 0.25 * (1 + 0.05 * math.sin(k * 2.1)); v.append(c + V((math.cos(a) * r, math.sin(a) * r, 0.02 + 0.02 * math.sin(k * 1.7)))); vc.append(C('#4f9a2c') if k % 2 else C('#63b038'))
        m.sheet(v, [(0, k + 1, k + 2) for k in range(n - 1)], vc, 'lily', mat='satin', thick=0.012, thr=60)
        for r, ne, L, col, up in ((0.03, 7, 0.13, C('#f0689a'), 0.6), (0.02, 5, 0.1, C('#ffd0dc'), 1.3)):
            for k in range(ne):
                a = math.tau * k / ne + up; d = V((math.cos(a), math.sin(a), up)); m.shard(c + V((0.05, 0.03, 0.03)) + d * r, d, (-math.cos(a) * up, -math.sin(a) * up, 1), L, 0.036, 0.012, 'plate', (light(col, 0.4), col, light(col, 0.25)), 'lily', mat='satin', closed=True)
        m.ball(c + V((0.05, 0.03, 0.075)), 0.028, STICKER, 'lily', mat='satin', sub=1)
    m.tint = old
    # ---------------------------------------------------------------- motion
    for s, sx in (('L', 1), ('R', -1)):
        m.spring('hdl' + s, (sx * 1.1, 0.05, 0.44), f=1.8, damp=0.2, limit=26)
    m.spring('lily', (-0.24, 0.3, 1.2), f=2.4, damp=0.3, limit=10, gain=0.5)

    def paddle(t, a, f=1.0):                      # diagonal pairs: sweep back flat to the water, come forward feathered
        p = {}
        for s, sx in (('L', 1), ('R', -1)):
            for b, ph, g in (('f', 0.0 if sx > 0 else 0.5, 1.0), ('h', 0.5 if sx > 0 else 0.0, 0.8)):
                q = sn(t * f, ph); c_ = sn(t * f, ph + 0.25); up = max(0.0, c_)
                p[b + s] = P(rot=(0, -sx * (16 * up - 4) * a, sx * 34 * g * a * q)); p[b + s + '2'] = P(rot=(24 * up * a, -sx * 10 * up * a, sx * 22 * g * a * sn(t * f, ph - 0.12)))
        return p

    def tail(t, a, f=1.0):
        return {b: P(rot=(0, 0, a * sn(t * f, -0.12 * i))) for i, b in enumerate(('t1', 't2', 't3'))}

    def idle(t):
        g = pulse(t, 0.4, 0.5, 0.66, 0.8)
        return merge(paddle(t, 0.35), tail(t, 9), {'body': P(loc=(0, 0, 0.02 * sn(t)), rot=(1.6 * sn(t, 0.2), 2.4 * sn(t, 0.45), 0)), 'neck': P(rot=(-4 * g, 0, 14 * g * sn(t)), loc=(0, -0.05 * g, 0)), 'head': P(rot=(3 * sn(t, 0.1), 0, 18 * sn(t, 0.3))), 'jaw': P(rot=(5 + 4 * sn(t * 2), 0, 0))}, lids(t, 0.12, 0.7, deg=80))
    m.clip('idle', 2.8, idle, True)
    m.clip('swim', 1.2, lambda t: merge(paddle(t, 1.0), tail(t, 14), {'body': P(loc=(0, -0.03 * sn(t * 2), 0.02 * sn(t * 2, 0.2)), rot=(-2 + 1.5 * sn(t * 2), 4 * sn(t), 4 * sn(t, 0.1))), 'neck': P(loc=(0, -0.04, 0), rot=(-3, 0, -4 * sn(t, 0.1))), 'head': P(rot=(3, 0, -4 * sn(t, 0.05))), 'jaw': P(rot=(4, 0, 0))}), True)

    def attack(t):         # the head goes in under the rim, and then it is where you were
        w = pulse(t, 0.0, 0.2, 0.27, 0.35); k = snap(t, 0.28, 0.4) * (1 - seg(t, 0.56, 1.0)); sh = sn(t * 6) * pulse(t, 0.42, 0.46, 0.58, 0.7)
        return merge(paddle(t, 0.5), {'body': P(loc=(0, 0.1 * w - 0.22 * k, 0.05 * k), rot=(4 * w - 9 * k, 5 * sh, 0)), 'neck': P(loc=(0, 0.24 * w - 0.4 * k, -0.04 * w + 0.1 * k), rot=(8 * w - 10 * k, 0, 8 * sh)), 'head': P(loc=(0, 0.05 * w - 0.22 * k, 0), rot=(-8 * w + 8 * k - 18 * bump(t, 0.2, 0.34, 0.43), 0, 14 * sh)), 'jaw': P(rot=(46 * bump(t, 0.2, 0.34, 0.43), 0, 0)), 'lids': P(rot=(34 * k, 0, 0)), 't1': P(rot=(12 * k, 0, 0))})
    m.clip('attack', 0.72, attack, False)

    def hit(t):            # ducks
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0))
        return {'body': P(loc=(0, 0.06 * k, -0.07 * k), rot=(6 * k, 9 * k, 5 * k)), 'neck': P(loc=(0, 0.26 * k, -0.03 * k)), 'head': P(loc=(0, 0.1 * k, 0), rot=(6 * k, 0, 0)), 'lids': P(rot=(85 * k, 0, 0)), 'fL': P(rot=(0, 0, 24 * k)), 'fR': P(rot=(0, 0, -24 * k)), 'hL': P(rot=(0, 0, -24 * k)), 'hR': P(rot=(0, 0, 24 * k))}
    m.clip('hit', 0.38, hit, False)

    def death(t):          # turns turtle
        a = seg(t, 0.14, 0.6); b = bump(t, 0.56, 0.7, 0.9); th = pulse(t, 0.0, 0.06, 0.26, 0.5); lim = seg(t, 0.55, 0.9)
        p = merge(paddle(t, 0.9 * th, 4), {'body': P(loc=(0, 0, -0.12 * bump(t, 0.05, 0.3, 0.6) + 0.2 * a - 0.03 * b), rot=(0, 176 * a + 9 * b, -14 * a)), 'neck': P(rot=(16 * th - 24 * lim, 0, 16 * lim)), 'head': P(rot=(-22 * lim, 0, 14 * lim)), 'jaw': P(rot=(26 * th + 24 * lim, 0, 0)), 'lids': P(rot=(75 * a, 0, 0)), 't1': P(rot=(-14 * lim, 0, 10 * lim)), 't2': P(rot=(-10 * lim, 0, 12 * lim))})
        for s, sx in (('L', 1), ('R', -1)):
            p['f' + s] = merge({'x': p['f' + s]}, {'x': P(rot=(0, sx * 26 * lim, sx * -10 * lim))})['x']; p['h' + s] = merge({'x': p['h' + s]}, {'x': P(rot=(0, sx * 30 * lim, sx * 12 * lim))})['x']
        return p
    m.clip('death', 1.6, death, False); same(m)


# ------------------------------------------------------------------ mon_w_bagjelly
# A bag for life. Nobody said whose.

@beast('mon_w_bagjelly', tris=8000, size=1.2)
def mon_w_bagjelly(m):
    BAG = C('#dfe6e8'); SHADE = C('#8fa9b8'); PRINT = C('#e0301e'); CORE = C('#e8327e'); GREY = C('#7d7c86')
    m.floor = False; m.ao = 0.7; B = m.bone
    B('body', (0, 0, 0.62)); B('bell', (0, 0, 0.62), 'body'); B('knot', (0, 0.02, 1.2), 'bell'); B('earL', (0.05, 0.02, 1.24), 'knot'); B('earR', (-0.05, 0.02, 1.24), 'knot'); B('core', (0, 0, 0.72), 'body'); B('lids', (0, -0.36, 0.95), 'bell')
    # ---- the bag, blown up and tied by the ears
    PR = ((0.05, 1.215), (0.12, 1.2), (0.24, 1.165), (0.36, 1.1), (0.455, 1.0), (0.515, 0.88), (0.535, 0.76), (0.525, 0.64), (0.5, 0.52), (0.475, 0.42), (0.5, 0.33), (0.53, 0.27)); N = 60; J = len(PR) * 2 - 1
    v, vc, va, vt, f = [], [], [], [], []
    def shape(s, a, inset=0.0):
        i = min(len(PR) - 2, int(s)); q = s - i; R = lerp(PR[i][0], PR[i + 1][0], q); z = lerp(PR[i][1], PR[i + 1][1], q); e = lerp(2.0, 3.0, smooth01((s - 1) / 3))
        r = R / (abs(math.cos(a)) ** e + abs(math.sin(a)) ** e) ** (1 / e); top = 1 - smooth01((s - 1) / 4.5); hem = smooth01((s - 7.5) / 3)
        cr = math.sin(a * 11 + 2.2 * math.sin(a * 3)) * 0.075 * top + math.sin(a * 7 + 1.0 + s * 0.5) * 0.022 * (1 - top) + math.sin(a * 13 + 0.8) * 0.05 * hem
        r *= 1 + cr; r -= inset
        return V((math.cos(a) * r * 1.12, math.sin(a) * r * 0.92, z + 0.03 * math.sin(a * 5 + 1) * hem + 0.012 * math.sin(a * 11) * top)), cr
    for j in range(J):
        s = j / 2
        for k in range(N):
            a = math.tau * k / N; p, cr = shape(s, a); c = mix(BAG, SHADE, smooth01(0.42 - cr * 9) * 0.75); c = mix(c, (1, 1, 1), 0.7 * smooth01(cr * 14 - 0.2)); al = 0.72
            v.append(p); vc.append(c); va.append(al); vt.append(0.9)
    for j in range(J - 1):
        for k in range(N):
            f.append((j * N + k, (j + 1) * N + k, (j + 1) * N + (k + 1) % N, j * N + (k + 1) % N))
    m.mesh(v, f, vc, 'bell', 'film', 180, va=va, vt=vt)
    # what was printed on it, laid on so the edges stay clean: two stripes all the way round, and the smile of the shop
    def on(z, a, up=0.006):
        i = next(k for k in range(len(PR) - 1) if PR[k + 1][1] <= z); return shape(i + (PR[i][1] - z) / (PR[i][1] - PR[i + 1][1]), a, -up)[0]
    def strip(rows, col):
        n = len(rows[0]); v = [on(z, a) for r_ in rows for (z, a) in r_]; f = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n - 1)]
        q = f[0]; o = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]).dot(V((v[q[0]].x, v[q[0]].y, 0))) < 0; m.mesh(v, [tuple(reversed(x)) if o else x for x in f], col, 'bell', 'satin', 180)
    for z0, z1 in ((0.5, 0.585), (0.615, 0.645)):
        strip([[(z, math.tau * k / 60) for k in range(61)] for z in (z0, z1)], PRINT)
    sm = [[], []]
    for k in range(15):
        e = k / 7 - 1; a = -math.pi / 2 + e * 0.5; z = 0.745 + 0.085 * e * e; h = 0.045 * (1 - 0.8 * e * e); sm[0].append((z - h, a)); sm[1].append((z + h * 0.8, a))
    strip(sm, PRINT)
    for sx in (1, -1):
        strip([[(0.8 + 0.03 * q, -math.pi / 2 + sx * 0.52 + 0.07 * e) for e in (-1, 0, 1)] for q in (0, 1)], PRINT)
    # the knot and the two handles, up like a rabbit's
    PL = light(BAG, 0.25)
    m.lathe([(0.055, -0.035), (0.085, -0.01), (0.07, 0.025), (0.09, 0.05), (0.05, 0.085), (0, 0.09)], PL, 'knot', base=(0, 0.02, 1.19), n=10, mat='satin', thr=50)
    for s, sx in (('L', 1), ('R', -1)):
        o = V((sx * 0.03, 0.02, 1.25)); pts = [o, o + V((sx * 0.07, 0.0, 0.16)), o + V((sx * 0.2, 0.02, 0.33)), o + V((sx * 0.36, 0.03, 0.36)), o + V((sx * 0.4, 0.03, 0.24)), o + V((sx * 0.27, 0.01, 0.12)), o + V((sx * 0.03, 0.0, 0.01))]
        m.ctube(pts, [0.03, 0.055, 0.07, 0.065, 0.065, 0.05, 0.03], [SHADE, PL, PL, (1, 1, 1), PL, PL, SHADE], 'ear' + s, n=6, sub=3, squash=(0.22, 1.0), mat='satin', up=(0, 1, 0), caps=False)
        # what looks out through the plastic
        m.orb((sx * 0.17, -0.385, 0.985), 0.085, (sx * 0.02, -1, 0.62), 'bell', iris='#2fd8ff', white=C('#0d2430'), pupil=0.4, iris_r=1.0, glow=True, lid=PL, lid_open=52, lid_tilt=-14, low=-62, lidbone='lids', n=11, lid_mat='satin')
    # what is in the bag
    m.lathe([(0, -0.2), (0.1, -0.18), (0.17, -0.06), (0.13, 0.05), (0.17, 0.12), (0.1, 0.2), (0, 0.22)], CORE, 'core', base=(0, 0, 0.74), n=10, mat='gloss', thr=180)
    m.tint = 0.0
    # ---- till receipts, the long ones, spread out over the water; under them the arms that do the work
    ST = []
    for i in range(8):
        a = math.tau * (i + 0.5) / 8 + 0.16 * math.sin(i * 2.4); d = V((math.cos(a), math.sin(a), 0)); L = (1.0, 0.72, 0.9, 1.08, 0.78, 1.02, 0.7, 0.95)[i]; o = V((d.x * 0.5, d.y * 0.42, 0.5)); sd = V((-d.y, d.x, 0)); b = ['r%d' % i, 'r%db' % i, 'r%dc' % i]
        B(b[0], o, 'body'); B(b[1], o + d * L * 0.36, b[0]); B(b[2], o + d * L * 0.7, b[1]); ST.append((b, d, a, i)); n = 22; v, vc, w, f = [], [], [], []
        for k in range(n + 1):
            u = k / n; p = o + d * (L * u) + V((0, 0, 0.045 * math.sin(u * 8 + i) - 0.02 + 0.05 * (1 - u))) + sd * (0.05 * math.sin(u * 5 + i * 1.3)); W = 0.075 * (1 if u < 0.96 else 0.9); ln = k % 2 == 1 and k > 1
            wt = {b[0]: 1.0} if u < 0.2 else {b[0]: 1 - smooth01((u - 0.2) / 0.32), b[1]: smooth01((u - 0.2) / 0.32)} if u < 0.52 else {b[1]: 1 - smooth01((u - 0.52) / 0.36), b[2]: smooth01((u - 0.52) / 0.36)}; wt = {x: y for x, y in wt.items() if y > 0.01}
            red = k in (17, 18)
            for (e, zz) in ((-W, 0.012 * (-1) ** k), (-W * 0.55, 0), (W * 0.35 if k % 4 == 1 else W * 0.62, 0), (W, -0.012 * (-1) ** k)):
                v.append(p + sd * e + V((0, 0, zz))); ink = abs(e) < W * 0.9 and (ln or red); vc.append(PRINT if ink and red else GREY if ink else PAPER); w.append(wt)
        for k in range(n):
            for j in range(3):
                f.append((k * 4 + j, k * 4 + j + 1, k * 4 + 5 + j, k * 4 + 4 + j))
        m.sheet(v, f, vc, b[0], mat='paper', thick=0.006, w=w, thr=180)
    ARM = []
    for i in range(5):
        a = math.tau * i / 5; o = V((math.cos(a) * 0.15, math.sin(a) * 0.13, 0.5)); b = ['a%d' % i, 'a%db' % i]; B(b[0], o, 'body'); B(b[1], o + V((math.cos(a) * 0.06, math.sin(a) * 0.06, -0.24)), b[0]); ARM.append((b, a))
        m.ctube([o, o + V((math.cos(a) * 0.05, math.sin(a) * 0.05, -0.14)), o + V((math.cos(a) * 0.07, math.sin(a) * 0.07, -0.3)), o + V((math.cos(a) * 0.05, math.sin(a) * 0.05, -0.47))], [0.05, 0.042, 0.032, 0.008], [CORE, light(CORE, 0.2), CORE, PRINT], bones=[b[0], b[0], b[1], b[1]], n=6, sub=3, mat='gloss', ridge=lambda u: 1 + 0.22 * math.sin(u * 44))
    m.tint = None
    # ---------------------------------------------------------------- motion
    for s, sx in (('L', 1), ('R', -1)):
        m.spring('ear' + s, (sx * 0.4, 0.05, 1.55), f=2.2, damp=0.14, limit=42, gain=1.2)

    def beat(k):           # k 1 = squeezed: narrow and tall, the hem drawn in
        return {'bell': P(s=(1 - 0.17 * k, 1 - 0.17 * k, 1 + 0.15 * k)), 'core': P(loc=(0, 0, 0.05 * k), s=1 + 0.22 * k)}

    def strips(t, a, f=1.0, back=0.0, lift=0.0, curl=0.0):
        p = {}
        for (b, d, an, i) in ST:
            side = -d.x * back; ax = V((-d.y, d.x, 0))
            for j, n in enumerate(b):
                r = V(spin(ax, -(lift + a * 0.5 * sn(t * f, i * 0.13 - 0.2 * j) + curl * j))); p[n] = P(rot=(r.x, r.y, r.z + a * sn(t * f, i * 0.21 - 0.22 * j) + (side * (34 if j == 0 else 14) if back else 0)))
        for (b, an) in ARM:
            for j, n in enumerate(b):
                p[n] = P(rot=(9 * a / 10 * sn(t * f, an - 0.2 * j) - 30 * back, 8 * a / 10 * sn(t * f, an + 0.25 - 0.2 * j), 0))
        return p

    def idle(t):
        k = 0.5 + 0.5 * sn(t)
        return merge(beat(0.7 * k), strips(t, 9), {'body': P(loc=(0, 0, 0.035 * sn(t, -0.1)), rot=(2.5 * sn(t, 0.3), 3 * sn(t, 0.05), 5 * sn(t, 0.5)))}, lids(t, 0.3, 0.42, w=0.03, deg=60))
    m.clip('idle', 2.4, idle, True)

    def swim(t):           # a squeeze and a glide
        k = bump(t, 0.0, 0.3, 0.95)
        return merge(beat(1.3 * k), strips(t, 14, 1, back=0.9, lift=4 * k), {'body': P(loc=(0, -0.1 * sn(t, -0.1), 0.05 * k), rot=(13 + 5 * k, 0, 4 * sn(t)))})
    m.clip('swim', 1.2, swim, True)

    def attack(t):         # fills right up, then every receipt comes down on you at once
        w = pulse(t, 0.0, 0.22, 0.3, 0.38); k = snap(t, 0.32, 0.46) * (1 - seg(t, 0.62, 1.0))
        p = merge(beat(-1.1 * w + 1.7 * k), {'body': P(loc=(0, 0.08 * w - 0.3 * k, 0.16 * w - 0.02 * k), rot=(-16 * w + 26 * k, 0, 0)), 'lids': P(rot=(-10 * w + 24 * k, 0, 0))})
        for (b, d, an, i) in ST:
            fr = max(0.0, -d.y + 0.35); ax = V((-d.y, d.x, 0)); up = 58 * w * (0.4 + 0.6 * min(1, fr)) - 10 * k
            for j, n in enumerate(b):
                r = V(spin(ax, -up * (0.9 if j == 0 else 0.7) + 16 * k * j)); p[n] = P(rot=(r.x, r.y, r.z - 26 * d.x * k * (1 if d.y < 0.3 else -0.4)), s=(1, 1, 1))
        return p
    m.clip('attack', 0.8, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge(beat(-0.9 * k), strips(t, 16 * k, 3), {'body': P(loc=(0, 0.1 * k, -0.05 * k), rot=(-15 * k, 8 * k, 0)), 'lids': P(rot=(70 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):          # the air goes out of it: litter again
        a = seg(t, 0.12, 0.7); b = seg(t, 0.3, 1.0); fl = sn(t * 5) * pulse(t, 0.05, 0.12, 0.3, 0.6)
        p = merge(strips(t, 10 * (1 - a), 2, lift=-3 * a), {'body': P(loc=(0, 0.05 * a, -0.02 * b), rot=(-6 * a + 10 * fl, 102 * a, 24 * b)), 'bell': P(s=(1 - 0.5 * a, 1 + 0.12 * a + 0.06 * fl, 1 - 0.12 * a)), 'core': P(s=max(0.12, 1 - 0.88 * a)), 'earL': P(rot=(0, 30 * a, 0)), 'earR': P(rot=(0, 34 * a, 0)), 'lids': P(rot=(64 * a, 0, 0))})
        q = p['body']; Rb = _r3(q[3:6]).transposed(); t_ = V(q[:3]); piv = V((0, 0, 0.62))
        for (b_, d, an, i) in ST:                 # the receipts stay lying on the water while the bag goes over among them
            o = V(m.bones[b_[0]][0]) - piv; l = Rb @ (V((o.x * (1 - 0.3 * a), o.y * (1 - 0.1 * a), o.z)) - t_) - o; r = [math.degrees(x) for x in Rb.to_euler('XYZ')]; p[b_[0]] = P(loc=tuple(l), rot=tuple(r))
        return p
    m.clip('death', 1.7, death, False); same(m)


# ------------------------------------------------------------------ mon_w_lobster
# Two for one: raw on the one side, done on the other. It left the ice counter with the price, the lemon and one rubber band.

@beast('mon_w_lobster', tris=8900, size=1.0)
def mon_w_lobster(m):
    RAW = C('#24599c'); RAWT = C('#143460'); DONE = C('#dc4a1c'); DONET = C('#b02c14'); PALE = C('#f2c48c'); TIPC = C('#2a1a1c'); BAND = C('#ffc814')
    m.floor = False; B = m.bone
    B('body', (0, 0.0, 0.32)); B('eyeL', (0.1, -0.62, 0.42), 'body'); B('eyeR', (-0.1, -0.62, 0.42), 'body'); B('lids', (0, 0, 0.6), 'body'); B('mouth', (0, -0.7, 0.28), 'body')
    for i, y in enumerate((0.36, 0.6, 0.82, 1.02)):
        B('s%d' % i, (0, y, 0.32 - 0.01 * i), 'body' if i == 0 else 's%d' % (i - 1))
    B('fan', (0, 1.18, 0.27), 's3'); B('flag', (0.02, 0.02, 0.58), 'body'); B('garn', (-0.04, 0.2, 0.55), 'body')
    for s, sx in (('L', 1), ('R', -1)):
        B('arm' + s, (sx * 0.26, -0.42, 0.33), 'body'); B('hand' + s, (sx * 0.62, -0.7, 0.4), 'arm' + s); B('pin' + s, (sx * 0.56, -1.12, 0.5), 'hand' + s)
        B('ant' + s, (sx * 0.07, -0.66, 0.4), 'body'); B('ant' + s + '2', (sx * 0.42, -0.95, 0.72), 'ant' + s); B('ant' + s + '3', (sx * 0.85, -0.55, 0.88), 'ant' + s + '2')
        for i in range(3):
            B('leg%s%d' % (s, i), (sx * 0.24, -0.2 + 0.2 * i, 0.24), 'body')
    B('strap', (0.6, -1.2, 0.56), 'handL')
    half = lambda x: smooth01((x + 0.006) / 0.012)            # which side of the till you are on
    # ---- the shield
    m.ell((0, -0.12, 0.33), (0.29, 0.5, 0.25), RAW, 'body', mat='chitin', sub=3); m.ell((0, 0.16, 0.34), (0.285, 0.26, 0.245), RAW, 'body', mat='chitin', sub=3); m.ell((0, -0.48, 0.35), (0.19, 0.24, 0.15), RAW, 'body', mat='chitin', sub=3)
    m.ell((0, -0.1, 0.2), (0.22, 0.45, 0.12), PALE, 'body', mat='chitin', sub=2)
    m.fuse_tris = {'a': 1700}; m.voxels = {'a': 0.017}

    def tone(p, n, c):
        k = noise.noise(p * 11); q = half(p.x + 0.01 * math.sin(p.y * 22)); top = smooth01((n.z - 0.1) / 0.8); c = mix(mix(DONE, DONET, top * 0.7), mix(RAW, RAWT, top * 0.7), 1 - q)
        c = mix(c, mix(C('#ffb060'), C('#7ab8f0'), 1 - q), 0.6 * smooth01((k - 0.16) / 0.14)); s = abs(p.y - 0.1 + 0.5 * abs(p.x) ** 1.5) if n.z > 0 else 1
        c = mix(c, TIPC, 0.65 * (1 - smooth01(s / 0.02))); return mix(c, PALE, smooth01((-n.z - 0.2) / 0.35))
    m.tones.append(tone)
    m.ctube([(0, 0.3, 0.3), (0, 0.5, 0.29), (0, 0.72, 0.28), (0, 0.94, 0.27), (0, 1.14, 0.27), (0, 1.26, 0.27)], [0.2, 0.2, 0.18, 0.155, 0.12, 0.05], [PALE, light(PALE, 0.2), PALE, light(PALE, 0.2), PALE, PALE], bones=['body', 's0', 's1', 's2', 's3', 'fan'], n=10, sub=3, squash=(1.12, 0.62), mat='chitin', up=(0, 0, 1), ridge=lambda u: 1 + 0.07 * math.sin(u * 34))      # the underside, for when it is the upper side
    SHL = lambda sx: (DONE, DONET) if sx > 0 else (RAW, RAWT)
    for sx in (1, -1):
        s = 'L' if sx > 0 else 'R'; A, T = SHL(sx); m.tint = 0.0 if sx > 0 else 1.0
        # ---- tail: overlapping plates, each half its own colour
        for i in range(5):
            y0 = 0.33 + 0.205 * i - (0.012 * i if i else 0); R0 = 0.262 - 0.026 * i; b = 's%d' % min(i, 3) if i < 4 else 's3'; n = 7; v, vc, f = [], [], []
            for (yy, r, k) in ((0.0, 0.9, 0.7), (0.03, 1.02, 1.05), (0.17, 1.07, 1.0), (0.225, 1.02, 1.35), (0.225, 0.92, 0.6)):
                for j in range(n):
                    a = math.radians(-34 + 124 * j / (n - 1)); x = sx * math.cos(a) * R0 * r * 1.08; v.append(V((x if j < n - 1 else sx * 0.0005, y0 + yy + 0.05 * (1 - j / (n - 1)), 0.32 - 0.01 * i + math.sin(a) * R0 * r * 0.86)))
                    c = mix(A, T, j / (n - 1)); c = mix(c, light(A, 0.35), 0.6) if k > 1.2 else tuple(q * k for q in c); vc.append(mix(c, PALE, 0.5) if j == 0 else c)
            for r in range(4):
                for j in range(n - 1):
                    q = (r * n + j, r * n + j + 1, (r + 1) * n + j + 1, (r + 1) * n + j); f.append(q if sx < 0 else tuple(reversed(q)))
            m.mesh(v, f, vc, b, 'chitin', 50)
            m.claw((sx * R0 * 0.96, y0 + 0.14, 0.32 - 0.6 * R0), (sx * 0.8, 0.6, -0.5), 0.1, 0.04, b, col=light(A, 0.2), curve=0.2, n=5, mat='chitin')
        # ---- the fan
        for k, (a, L, W) in enumerate(((0, 0.36, 0.1), (28, 0.4, 0.115), (56, 0.38, 0.11))):
            d = V((sx * math.sin(math.radians(a)), math.cos(math.radians(a)), 0.02)); o = V((sx * (0.03 + 0.03 * k), 1.22, 0.29 - 0.012 * k))
            v, vc, f = [], [], []; sd = V((d.y, -d.x, 0)) * sx; n = 5
            for (u, w_, k2) in ((0, 0.35, 0.8), (0.3, 0.72, 1.0), (0.65, 1.0, 1.0), (0.85, 0.95, 1.15), (1.0, 0.6, 1.5)):
                for j in range(n):
                    e = (j / (n - 1) * 2 - 1) * (1 if k else 0.5) + (0 if k else 0.5); hh = 0.035 * (1 - abs(e)) * (1 - u * 0.6); c = tuple(min(1, q * k2) for q in mix(T, A, u)); c = mix(c, PALE, 0.75) if u == 1 else c
                    v.append(o + d * (L * (u - 0.1 * e * e * u)) + sd * (e * W * w_) + V((0, 0, hh))); vc.append(dark(c, 0.8) if j % 2 else c)
            for r in range(4):
                for j in range(n - 1):
                    f.append((r * n + j, r * n + j + 1, (r + 1) * n + j + 1, (r + 1) * n + j))
            m.sheet(v, f, vc, 'fan', mat='chitin', thick=0.018, thr=60)
        # ---- horns between the eyes, eyes on stalks, feelers as long as the rest of it
        m.claw((sx * 0.045, -0.64, 0.46), (sx * 0.12, -1, 0.3), 0.2, 0.035, 'body', col=light(A, 0.2), curve=-0.1, n=5, mat='chitin'); m.claw((sx * 0.15, -0.52, 0.47), (sx * 0.3, -1, 0.5), 0.12, 0.03, 'body', col=light(A, 0.2), curve=-0.1, n=5, mat='chitin')
        for k in range(4):
            m.claw((sx * (0.25 - 0.012 * k * k), -0.3 + 0.15 * k, 0.45), (sx * 0.8, -0.4, 0.5), 0.07, 0.024, 'body', col=light(A, 0.3), curve=0.0, n=4, mat='chitin')
        c = V((sx * 0.14, -0.7, 0.545)); B('lid' + s, c, 'eye' + s)
        m.ctube([(sx * 0.1, -0.6, 0.42), (sx * 0.13, -0.66, 0.46), c], [0.035, 0.03, 0.04], [A, light(A, 0.15), A], 'eye' + s, n=7, sub=2, mat='chitin')
        m.orb(c, 0.07, (sx * 0.25, -1, 0.5), 'eye' + s, iris='#20161a' if sx > 0 else '#ffd84a', white=C('#fbf0d8') if sx > 0 else C('#101a28'), pupil=0.55, iris_r=0.72 if sx > 0 else 1.0, lid=T, lid_open=44, lid_tilt=16, low=-58, lidbone='lid' + s, n=10, lid_mat='chitin')
        m.tint = 0.0 if sx > 0 else 1.0
        a_ = [V((sx * 0.07, -0.66, 0.41)), V((sx * 0.2, -0.9, 0.58)), V((sx * 0.42, -0.97, 0.72)), V((sx * 0.68, -0.82, 0.82)), V((sx * 0.86, -0.52, 0.88)), V((sx * 0.96, -0.1, 0.84)), V((sx * 1.0, 0.36, 0.72))]
        m.ctube(a_, [0.034, 0.026, 0.021, 0.018, 0.015, 0.011, 0.004], [A, light(A, 0.1), A, light(A, 0.25), A, light(A, 0.3), PALE], bones=['ant' + s, 'ant' + s, 'ant' + s + '2', 'ant' + s + '2', 'ant' + s + '3', 'ant' + s + '3', 'ant' + s + '3'], n=5, sub=3, mat='chitin', ridge=lambda u: 1 + 0.16 * math.sin(u * 90))
        m.ctube([(sx * 0.04, -0.68, 0.36), (sx * 0.1, -0.85, 0.42), (sx * 0.13, -1.0, 0.38)], [0.016, 0.012, 0.004], [A, PALE, PALE], 'mouth', n=5, sub=2, mat='chitin')
        m.ell((sx * 0.05, -0.68, 0.27), (0.05, 0.05, 0.07), PALE, 'mouth', fuse=None, mat='chitin', sub=1)
        # ---- walking legs, tucked: they are oars here
        for i in range(3):
            h = V((sx * 0.22, -0.2 + 0.2 * i, 0.25)); yy = -0.12 + 0.14 * i
            m.ctube([h, h + V((sx * 0.25, yy, 0.1)), h + V((sx * 0.47, yy * 2.1, -0.02)), h + V((sx * 0.62, yy * 3, -0.13))], [0.042, 0.04, 0.03, 0.008], [A, light(A, 0.1), PALE, TIPC], 'leg%s%d' % (s, i), n=6, sub=2, mat='chitin')
        K = 1.28 if sx > 0 else 1.05
        cl = pincer(m, sx, 'arm' + s, 'hand' + s, 'pin' + s, V((sx * 0.24, -0.42, 0.33)), V((sx * 0.62, -0.68, 0.4)), V((sx * (0.62 if sx > 0 else 0.58), -1.0, 0.47)), (-sx * 0.14, -1, 0.16), (0, 0.16, 1), K, A, T, PALE, TIPC)
        if sx > 0:
            CL = cl
        else:
            CR = cl
    m.tint = 0.0
    # ---- the band that held, round the small claw; the one that did not, still hanging off the big one
    c, d, u, s_ = CR; bc = c + d * 0.36 * 1.05; N = 20; v, vc, f = [], [], []
    for k in range(N):
        a = math.tau * k / N; q = s_ * (math.cos(a) * 0.255) + u * (math.sin(a) * 0.1); o_ = (s_ * math.cos(a) * 0.6 + u * math.sin(a)).normalized()
        for (w, t) in ((-0.045, 0), (-0.045, 0.022), (0.045, 0.022), (0.045, 0)):
            v.append(bc + q + d * (w + 0.012 * math.sin(a * 3)) + o_ * t); vc.append(BAND if t else dark(BAND, 0.55))
    for k in range(N):
        for j in range(4):
            f.append((k * 4 + j, k * 4 + (j + 1) % 4, ((k + 1) % N) * 4 + (j + 1) % 4, ((k + 1) % N) * 4 + j))
    m.mesh(v, f, vc, 'handR', 'rubber', 40, fix=True)
    c, d, u, s_ = CL; m.bones['strap'] = (c + d * 0.2 + s_ * 0.19, 'handL'); o = c + d * 0.2 + s_ * 0.18
    m.ctube([o - s_ * 0.1 + u * 0.13, o + u * 0.09, o + s_ * 0.13 + u * 0.05, o + s_ * 0.26 + u * 0.13 + d * 0.05, o + s_ * 0.34 + u * 0.05 + d * 0.12], [0.055, 0.055, 0.055, 0.052, 0.04], [BAND, BAND, light(BAND, 0.2), BAND, dark(BAND, 0.7)], 'strap', n=6, sub=3, squash=(1.0, 0.24), mat='rubber', up=u)
    # ---- the counter's own dressing: price on a skewer, a slice of lemon, parsley
    m.cyl((0.02, 0.0, 0.5), (0.05, 0.03, 1.2), 0.012, STEEL, 'flag', n=6, mat='gloss'); m.ball((0.05, 0.03, 1.21), 0.026, PRICE, 'flag', mat='gloss', sub=1)
    R = _r3((-24, 0, 45)); fc = V((0.045, 0.0, 1.03)); U, W_, N_ = R @ V((1, 0, 0)), R @ V((0, 1, 0)), R @ V((0, 0, 1))
    # turned a quarter left and laid back, so the game's camera can read it when the lobster comes at you
    R = Matrix.Rotation(math.radians(0), 3, 'Z') @ Matrix.Rotation(math.radians(58), 3, 'X'); U, W_, N_ = R @ V((1, 0, 0)), R @ V((0, 1, 0)), R @ V((0, 0, 1))
    pts = [fc + U * x + W_ * y + N_ * (0.02 * math.sin(x * 9)) for (x, y) in ((-0.23, -0.13), (-0.08, -0.14), (0.08, -0.14), (0.23, -0.13), (0.24, 0.14), (0.08, 0.13), (-0.08, 0.13), (-0.23, 0.14))]
    m.sheet(pts, [(0, 1, 6, 7), (1, 2, 5, 6), (2, 3, 4, 5)], PAPER, 'flag', mat='satin', thick=0.014, thr=30)
    for sgn in (1, -1):
        bars(m, fc + N_ * (0.022 if sgn > 0 else -0.022), U * sgn, W_, N_ * sgn, [(0, 0.085, 0.4, 0.05, PRICE), (-0.12, -0.03, 0.034, 0.12, INK), (-0.04, -0.03, 0.06, 0.12, INK), (0.05, -0.005, 0.045, 0.07, INK), (0.13, -0.005, 0.045, 0.07, INK)], 'flag', mat='satin')
    LEM = C('#ffe03a'); lc = V((-0.11, 0.24, 0.585)); ax = V((-0.35, 0.2, 1)).normalized()
    m.lathe([(0, 0), (0.15, 0), (0.168, 0.012), (0.168, 0.034), (0.15, 0.046), (0, 0.046)], LEM, 'garn', base=lc, axis=ax, n=16, mat='satin', thr=40)
    q = _align(ax)
    for k in range(8):                              # the segments
        a = math.tau * k / 8; w = 0.34; tri = [lc + ax * 0.05 + q @ V((math.cos(a + e) * r, math.sin(a + e) * r, 0)) for (e, r) in ((0, 0.022), (-w, 0.128), (0, 0.14), (w, 0.128))]
        m.mesh(tri, [(0, 1, 2, 3)], C('#fff6a8'), 'garn', 'satin', 30)
    rnd = random.Random(3); PAR = C('#3f9a2c'); pc_ = V((0.12, 0.2, 0.56))
    for k in range(5):
        a = -0.4 + 0.65 * k; t_ = pc_ + V((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.1 + 0.05 * rnd.random())); m.ctube([pc_, t_], [0.01, 0.007], dark(PAR, 0.8), 'garn', n=4, sub=1, mat='satin', caps=False)
        for j in range(6):
            e = math.tau * j / 6; dd = V((math.cos(e), math.sin(e), 0.6 + 0.5 * rnd.random())); m.shard(t_, dd, (0, 0, 1), 0.075, 0.035, 0.012, 'plate', (dark(PAR, 0.7), PAR, light(PAR, 0.3)), 'garn', mat='satin', closed=True)
    m.tint = None
    # ---------------------------------------------------------------- motion
    m.spring('flag', (0.05, 0.03, 1.2), f=3.2, damp=0.12, limit=26, gain=1.1); m.spring('strap', V(m.bones['strap'][0]) + V((0.34, -0.1, 0.05)), f=2.4, damp=0.14, limit=60, gain=1.3)
    for s, sx in (('L', 1), ('R', -1)):
        m.spring('ant' + s + '3', (sx * 1.0, 0.36, 0.72), f=2.0, damp=0.2, limit=34); m.spring('eye' + s, (sx * 0.14, -0.7, 0.62), f=5.5, damp=0.2, limit=22)
    lid = lambda k: {'lidL': P(rot=(k, 0, 0)), 'lidR': P(rot=(k, 0, 0))}

    def oars(t, a, f=1.0):
        return {'leg%s%d' % (s, i): P(rot=(0, sx * 10 * a * sn(t * f, 0.25 - i * 0.16), sx * 26 * a * sn(t * f, -i * 0.16 + (0.5 if sx < 0 else 0)))) for s, sx in (('L', 1), ('R', -1)) for i in range(3)}

    def tail(a, b=0.0):    # + curls it under
        p = {'s%d' % i: P(rot=(-a * (0.7 + 0.2 * i), 0, b)) for i in range(4)}; p['fan'] = P(rot=(-a * 1.2, 0, b), s=(1 + 0.002 * a, 1, 1)); return p

    def ants(t, a, f=1.0):
        return {'antL': P(rot=(a * 0.5 * sn(t * f, 0.1), 0, a * sn(t * f))), 'antR': P(rot=(a * 0.5 * sn(t * f, 0.35), 0, a * sn(t * f, 0.3))), 'antL2': P(rot=(0, a * 0.6 * sn(t * f, -0.2), 0)), 'antR2': P(rot=(0, a * 0.6 * sn(t * f, 0.2), 0))}

    def idle(t):           # opens and shuts the free claw, because it can
        cl = max(bump(t, 0.3, 0.38, 0.41), bump(t, 0.43, 0.5, 0.53)); st = pulse(t, 0.62, 0.68, 0.84, 0.9); q = st * sn(t * 14)
        return merge(oars(t, 0.35), tail(7 + 5 * sn(t)), ants(t, 9), {'body': P(loc=(0, 0, 0.015 * sn(t)), rot=(1.5 * sn(t, 0.2), 2 * sn(t, 0.4), 0)), 'armL': P(rot=(-5 - 4 * sn(t, 0.1), 0, 4 * sn(t))), 'armR': P(rot=(-4 * sn(t, 0.3) - 6 * st, 0, 3 * q)), 'pinL': P(rot=(0, 0, -26 * cl)), 'pinR': P(rot=(0, 0, 4 * st + 2 * q)), 'mouth': P(loc=(0, 0, 0.008 * sn(t * 5)))}, lid(84 * bump(t, 0.12, 0.15, 0.18)))
    m.clip('idle', 2.8, idle, True)

    def swim(t):           # tail first would be the honest way: it beats the fan and drags the claws along anyway
        k = bump(t, 0.05, 0.3, 0.75)
        return merge(oars(t, 1.0, 2), tail(3 + 24 * k), ants(t, 7), {'body': P(loc=(0, -0.09 * sn(t, -0.15), 0.03 * k), rot=(-2 - 5 * k, 3 * sn(t), 0)), 'armL': P(rot=(-6 + 7 * k, 0, -7 + 9 * k)), 'armR': P(rot=(-6 + 7 * k, 0, 7 - 9 * k)), 'pinL': P(rot=(0, 0, -7 + 5 * k)), 'antL': P(rot=(0, 0, 14)), 'antR': P(rot=(0, 0, -14))})
    m.clip('swim', 1.0, swim, True)

    def attack(t):         # the done claw comes down off the top shelf
        w = pulse(t, 0.0, 0.2, 0.27, 0.36); k = snap(t, 0.29, 0.42) * (1 - seg(t, 0.56, 1.0)); cr = bump(t, 0.4, 0.46, 0.56)
        return merge(tail(26 * w - 6 * k), {'body': P(loc=(0, 0.12 * w - 0.24 * k, 0.05 * w), rot=(-12 * w + 8 * k, -5 * w, 10 * w - 16 * k)), 'armL': P(rot=(-42 * w + 12 * k, -12 * w, 22 * w - 26 * k)), 'handL': P(rot=(-28 * w + 14 * k, 0, 10 * w - 18 * k)), 'pinL': P(rot=(0, 0, -40 * w - 30 * k + 40 * cr)), 'armR': P(rot=(-12 * w, 0, -16 * w + 10 * k)), 'handR': P(rot=(-10 * w, 0, 0)), 'antL': P(rot=(-14 * w + 10 * k, 0, 16 * w)), 'antR': P(rot=(-14 * w + 10 * k, 0, -16 * w)), 'lidL': P(rot=(26 * k, 0, 0)), 'lidR': P(rot=(26 * k, 0, 0))})
    m.clip('attack', 0.72, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge(tail(30 * k), {'body': P(loc=(0.03 * k, 0.12 * k, -0.06 * k), rot=(-6 * k, 10 * k, 6 * k)), 'armL': P(rot=(-18 * k, 0, -10 * k)), 'armR': P(rot=(-18 * k, 0, 10 * k)), 'pinL': P(rot=(0, 0, -20 * k))}, lid(86 * k))
    m.clip('hit', 0.36, hit, False)

    def death(t):          # over, claws out, and it bobs there like something you forgot at the bottom of the trolley
        a = seg(t, 0.14, 0.58); b = bump(t, 0.56, 0.7, 0.9); l = seg(t, 0.5, 0.85); th = pulse(t, 0, 0.06, 0.2, 0.36)
        p = merge(tail(34 * th + 16 * l), {'body': P(loc=(0, 0, -0.1 * bump(t, 0.05, 0.3, 0.6) + 0.06 * a), rot=(0, 178 * a + 9 * b, 10 * a)), 'armL': P(rot=(-10 * l, -16 * l, 34 * l - 20 * th)), 'armR': P(rot=(-10 * l, 16 * l, -34 * l + 20 * th)), 'handL': P(rot=(0, 0, 12 * l)), 'handR': P(rot=(0, 0, -12 * l)), 'pinL': P(rot=(0, 0, -26 * l)), 'eyeL': P(rot=(24 * l, 0, 18 * l)), 'eyeR': P(rot=(30 * l, 0, -14 * l)), 'flag': P(rot=(0, -26 * a, 0)), 'antL': P(rot=(-16 * a, 0, 20 * a)), 'antR': P(rot=(-16 * a, 0, -20 * a))}, lid(58 * a))
        for s, sx in (('L', 1), ('R', -1)):
            for i in range(3):
                p['leg%s%d' % (s, i)] = P(rot=(0, sx * (24 * l + 14 * th * sn(t * 9, i * 0.3)), 0))
        return p
    m.clip('death', 1.5, death, False); same(m)


# ------------------------------------------------------------------ mon_w_frog
# The sign has been right about the floor since the day it fell in.

@beast('mon_w_frog', tris=8700, size=1.1)
def mon_w_frog(m):
    SKIN = C('#5f9a28'); DEEP = C('#27501c'); LIP = C('#d6c93c'); BELLY = C('#f0e4b0'); SPOT = C('#1c3a1a'); SIGN = C('#ffc60e'); TONG = C('#f0607c'); MOUTH = C('#7a1c30')
    m.keep_col(BELLY, LIP); m.floor = False; B = m.bone
    B('body', (0, 0.1, 0.4)); B('head', (0, -0.18, 0.46), 'body'); B('jaw', (0, -0.05, 0.33), 'body'); B('throat', (0, -0.42, 0.24), 'jaw'); B('lids', (0, -0.42, 0.85), 'head'); B('tong', (0, -0.62, 0.36), 'jaw'); B('tong2', (0, -0.72, 0.36), 'tong'); B('sign', (0, 0.25, 0.76), 'body')
    for s, sx in (('L', 1), ('R', -1)):
        B('a' + s, (sx * 0.46, -0.28, 0.3), 'body'); B('a' + s + '2', (sx * 0.78, -0.42, 0.26), 'a' + s)
        B('h' + s, (sx * 0.4, 0.52, 0.36), 'body'); B('h' + s + '2', (sx * 0.88, 0.3, 0.42), 'h' + s); B('h' + s + '3', (sx * 0.78, 0.92, 0.36), 'h' + s + '2')
    m.ell((0, 0.14, 0.4), (0.56, 0.62, 0.36), SKIN, 'body', mat='skin', sub=3); m.ell((0, 0.5, 0.42), (0.4, 0.34, 0.26), SKIN, 'body', mat='skin', sub=3)
    m.ell((0, -0.3, 0.5), (0.54, 0.42, 0.24), SKIN, 'head', mat='skin', sub=3); m.ell((0, -0.32, 0.29), (0.5, 0.4, 0.13), SKIN, 'jaw', fuse='j', mat='skin', sub=3); m.ell((0, -0.42, 0.24), (0.36, 0.26, 0.13), BELLY, 'throat', fuse='j', mat='skin', sub=3)
    for sx in (1, -1):
        s = 'L' if sx > 0 else 'R'
        m.ell((sx * 0.285, -0.38, 0.72), (0.155, 0.165, 0.15), SKIN, 'head', mat='skin', sub=3); m.cap((sx * 0.34, -0.15, 0.68), (sx * 0.36, 0.5, 0.6), 0.05, 0.035, LIP, 'body', mat='skin')
        m.cap((sx * 0.4, -0.24, 0.3), (sx * 0.78, -0.42, 0.27), 0.12, 0.085, SKIN, 'a' + s, mat='skin'); m.cap((sx * 0.78, -0.42, 0.27), (sx * 0.86, -0.68, 0.28), 0.08, 0.055, SKIN, 'a' + s + '2', mat='skin')
        m.cap((sx * 0.36, 0.52, 0.38), (sx * 0.88, 0.3, 0.44), 0.21, 0.13, SKIN, 'h' + s, mat='skin'); m.cap((sx * 0.88, 0.3, 0.44), (sx * 0.78, 0.92, 0.37), 0.125, 0.07, SKIN, 'h' + s + '2', mat='skin'); m.cap((sx * 0.78, 0.92, 0.37), (sx * 0.98, 1.12, 0.36), 0.065, 0.05, SKIN, 'h' + s + '3', mat='skin')
        # webbed hands and feet
        o = V((sx * 0.86, -0.68, 0.28)); n = 4; finfan(m, [o + V((sx * 0.02 * (k - 1.5), 0, 0)) for k in range(n)], [o + V((sx * (math.sin(math.radians(-34 + 34 * k)) * 0.24), -math.cos(math.radians(-34 + 34 * k)) * 0.24, 0.0)) for k in range(n)], (SKIN, LIP, light(LIP, 0.2)), 'a' + s + '2', ray=0.022, notch=0.2)
        o = V((sx * 0.98, 1.12, 0.36)); n = 5; finfan(m, [o + V((sx * 0.02 * (k - 2), -0.01 * k, 0)) for k in range(n)], [o + V((sx * math.cos(math.radians(100 - 32 * k)) * 0.42, math.sin(math.radians(100 - 32 * k)) * 0.42, 0.01)) for k in range(n)], (SKIN, LIP, light(LIP, 0.2)), 'h' + s + '3', ray=0.028, notch=0.14)
    m.fuse_tris = {'a': 3600, 'j': 700}; m.voxels = {'a': 0.02, 'j': 0.02}
    def tone(p, n, c):
        if c == BELLY or c == LIP:
            return c
        up = smooth01((n.z + 0.1) / 0.8); c = mix(light(SKIN, 0.08), DEEP, 0.55 * up * smooth01((noise.noise(p * 4) + 0.3) / 0.7))
        if p.y < -0.3 and abs(p.x) < 0.56 and abs(p.z - 0.37) < 0.04:
            c = mix(c, LIP, 0.9)                                     # the lip
        return mix(c, BELLY, smooth01((-n.z - 0.15) / 0.4))
    m.tones.append(tone)
    rnd = random.Random(5)
    with m.keep():
        m.ell((0, -0.34, 0.375), (0.47, 0.34, 0.03), MOUTH, 'jaw', fuse=None, mat='gloss', sub=2); m.ell((0, -0.34, 0.385), (0.46, 0.33, 0.02), dark(MOUTH, 0.5), 'head', fuse=None, mat='gloss', sub=2)
        # the tongue: folded up small in every clip but one
        m.ctube([(0, -0.6, 0.36), (0, -0.66, 0.365), (0, -0.72, 0.36), (0, -1.1, 0.4), (0, -1.6, 0.42)], [0.05, 0.05, 0.045, 0.04, 0.05], [MOUTH, TONG, TONG, TONG, light(TONG, 0.2)], bones=['tong', 'tong', 'tong2', 'tong2', 'tong2'], n=7, sub=2, mat='gloss', squash=(1.3, 0.6)); m.ball((0, -1.66, 0.42), (0.1, 0.12, 0.07), light(TONG, 0.12), 'tong2', mat='gloss')
    for sx in (1, -1):
        m.orb((sx * 0.31, -0.45, 0.755), 0.125, (sx * 0.62, -0.85, 0.42), 'head', iris='#ffb01e', white=C('#3a2c10'), pupil=0.5, iris_r=1.0, slit=0.0, lid=SKIN, lid_open=36, lid_tilt=10, low=-54, lidbone='lids', n=12, lid_mat='skin')
        m.ball((sx * 0.075, -0.68, 0.545), 0.018, SPOT, 'head', mat='gloss', sub=1)
    ELL = (((0, 0.14, 0.4), (0.56, 0.62, 0.36)), ((0, -0.3, 0.5), (0.54, 0.42, 0.24)), ((0, 0.5, 0.42), (0.4, 0.34, 0.26)))
    def skin_at(x, y):                             # the highest of the three big shapes here, and which way it faces
        z, n = max(((c[2] + q[2] * math.sqrt(max(0.0, 1 - ((x - c[0]) / q[0]) ** 2 - ((y - c[1]) / q[1]) ** 2)), (c, q)) for c, q in ELL), key=lambda a: a[0]); c, q = n
        return z, V(((x - c[0]) / q[0] ** 2, (y - c[1]) / q[1] ** 2, max(0.05, (z - c[2]) / q[2] ** 2))).normalized()
    def spot(p, n, r, bone):                       # a leopard's: dark, in a pale ring
        Q = _align(n); m.ell(V(p) - n * 0.012, (r * 1.22, r * 1.22, 0.026), light(LIP, 0.1), bone, rot=Q, fuse=None, mat='skin', sub=2); m.ell(V(p) - n * 0.004, (r, r, 0.026), SPOT, bone, rot=Q, fuse=None, mat='skin', sub=2)
    for (x, y, r) in ((0.33, 0.02, 0.085), (-0.36, 0.1, 0.1), (0.4, 0.3, 0.075), (-0.33, 0.42, 0.08), (0.2, 0.66, 0.085), (-0.12, 0.74, 0.07), (0.02, -0.24, 0.08), (-0.14, -0.46, 0.055), (0.15, -0.5, 0.045)):
        z, n = skin_at(x, y); spot((x, y, z), n, r, 'body' if y > -0.15 else 'head')
    for sx in (1, -1):                             # and bars across the thighs and shins
        s = 'L' if sx > 0 else 'R'
        for (b, a, e, R0, R1, us) in (('h' + s, V((sx * 0.36, 0.52, 0.38)), V((sx * 0.88, 0.3, 0.44)), 0.21, 0.13, (0.45, 0.72)), ('h' + s + '2', V((sx * 0.88, 0.3, 0.44)), V((sx * 0.78, 0.92, 0.37)), 0.125, 0.07, (0.3, 0.6))):
            for u in us:
                p = a.lerp(e, u); spot(p + V((0, 0, lerp(R0, R1, u) * 0.98)), V((0, 0, 1)), 0.07 * (1.15 - 0.5 * u), b)
    for k in range(26):                            # warts, down both sides of the ridge
        sx = 1 if k % 2 else -1; a = rnd.random(); y = -0.1 + 0.85 * a; x = sx * (0.4 + 0.1 * rnd.random()) * math.sqrt(max(0.05, 1 - ((y - 0.14) / 0.68) ** 2)); z = 0.4 + 0.36 * math.sqrt(max(0, 1 - (x / 0.57) ** 2 - ((y - 0.14) / 0.64) ** 2)); m.ball((x, y, z), 0.022 + 0.018 * rnd.random(), light(LIP, 0.1) if k % 3 else light(SKIN, 0.3), 'body', mat='skin', sub=1)
    # ---- the sign, astride its back: two worn yellow boards on a hinge
    with m.keep():
        zt, zb = 1.2, 0.68; HX = 0.36
        for sg in (1, -1):                       # boards face its left and its right
            a = V((0, 0.25, zt)); q = V((sg * 0.3, 0.25, zb)); dn = (q - a).normalized(); al = V((0, 1, 0)); nn = al.cross(dn) * sg; nn = nn if nn.x * sg > 0 else -nn
            R = Matrix((al, -dn, al.cross(-dn))).transposed(); mid = (a + q) / 2; L = (q - a).length
            m.box(mid, (HX * 2, L, 0.035), SIGN, 'sign', rot=R, bevel=0.012, mat='satin'); m.box(mid + dn * (L * 0.36) + nn * 0.004, (HX * 1.3, L * 0.13, 0.04), dark(SIGN, 0.75), 'sign', rot=R, bevel=0.01, mat='satin')
            f0 = mid + nn * 0.0185 - dn * 0.045; uu = al * (1 if sg < 0 else -1); vv = -dn
            tri = lambda r, off, col: m.mesh([f0 + nn * off + uu * (r * x) + vv * (r * y) for (x, y) in ((-1.05, -0.62), (1.05, -0.62), (0, 1.15))], [(0, 1, 2) if uu.cross(vv).dot(nn) > 0 else (2, 1, 0)], col, 'sign', 'satin', 30)
            tri(0.225, 0.002, INK); tri(0.165, 0.005, light(SIGN, 0.25))
            for (x, y, w, h, r) in ((-0.035, 0.035, 0.05, 0.05, 45), (0.005, -0.01, 0.036, 0.1, 38), (0.052, -0.05, 0.026, 0.1, 78), (0.02, -0.075, 0.026, 0.09, 20), (-0.035, -0.02, 0.022, 0.08, 95)):      # a man meeting the floor
                RR = Matrix((uu, vv, uu.cross(vv))).transposed() @ Matrix.Rotation(math.radians(r), 3, 'Z'); m.box(f0 + nn * 0.008 + uu * x + vv * y, (w, h, 0.006), INK, 'sign', rot=RR, mat='satin')
        m.cyl((0, 0.25 - HX * 0.96, zt), (0, 0.25 + HX * 0.96, zt), 0.032, dark(SIGN, 0.7), 'sign', n=8, mat='satin')
        # weed over one corner, and a strap of it round the belly
        W = C('#3d6a20')
        for k in range(7):
            x = -0.05 + 0.05 * k; o = V((0.02 + 0.03 * (k % 2), 0.02 + x, zt + 0.02)); m.shard(o, (0.5 if k % 2 else -0.4, 0.05, -1), (1 if k % 2 else -1, 0, 0.3), 0.26 + 0.1 * rnd.random(), 0.035, 0.012, 'quill', (dark(W, 0.7), W, light(W, 0.25)), 'sign', mat='satin', closed=True, bend=0.2)
        for (x, y, z, r) in ((-0.3, 0.1, 0.735, 0.06), (0.36, -0.02, 0.7, 0.045), (0.12, -0.35, 0.755, 0.05), (-0.42, 0.42, 0.62, 0.055)):      # duckweed
            m.lathe([(0, 0.012), (r, 0.004), (r * 0.8, -0.02)], C('#a4d84a'), 'body' if y > -0.2 else 'head', base=(x, y, z), axis=V((x * 0.7, 0, 1)), n=8, mat='satin', thr=50)
    # ---------------------------------------------------------------- motion
    m.spring('sign', (0, 0.25, 1.3), f=3.0, damp=0.22, limit=12, gain=0.8)
    fold = lambda x=0.0: {'tong2': P(loc=(0, 0.02, 0), s=(0.6, max(0.03, x), 0.6 + 0.4 * min(1, x)))}

    def legs(k, a=0.0):    # k 0 drawn up, 1 kicked right out; a: arms trailing
        p = {}
        for s, sx in (('L', 1), ('R', -1)):
            p['h' + s] = P(rot=(0, 0, sx * 74 * k)); p['h' + s + '2'] = P(rot=(0, 0, -sx * 98 * k)); p['h' + s + '3'] = P(rot=(0, 0, sx * 52 * k)); p['a' + s] = P(rot=(0, 0, -sx * -58 * a)); p['a' + s + '2'] = P(rot=(0, 0, -sx * -44 * a))
        return p

    def idle(t):
        br = 0.5 + 0.5 * sn(t * 2); cr = bump(t, 0.55, 0.66, 0.82)
        return merge(fold(), legs(0.1 + 0.06 * sn(t), 0.12 + 0.1 * sn(t, 0.2)), {'body': P(loc=(0, 0, 0.02 * sn(t)), rot=(1.5 * sn(t, 0.2), 2 * sn(t, 0.4), 0)), 'throat': P(loc=(0, -0.05 * cr, 0), s=1 + 0.07 * br + 0.5 * cr), 'head': P(rot=(-3 * cr, 0, 0))}, lids(t, 0.2, 0.28, 0.9, w=0.025, deg=88))
    m.clip('idle', 2.8, idle, True)

    def swim(t):           # kick, and glide on it
        k = seg(t, 0.06, 0.3) * (1 - seg(t, 0.55, 0.98)); g = bump(t, 0.08, 0.3, 0.8)
        return merge(fold(), legs(k, 1.0 * seg(t, 0.2, 0.42) * (1 - seg(t, 0.6, 0.95))), {'body': P(loc=(0, -0.16 * g + 0.06, 0.03 * g), rot=(-5 * g + 1, 0, 0)), 'throat': P(s=1 + 0.08 * sn(t))})
    m.clip('swim', 1.1, swim, True)

    def attack(t):         # gape, tongue, gone
        w = pulse(t, 0.0, 0.18, 0.24, 0.34); op = bump(t, 0.12, 0.3, 0.72); k = snap(t, 0.26, 0.38) * (1 - seg(t, 0.44, 0.62)); g = bump(t, 0.6, 0.7, 0.9)
        return merge(fold(0.03 + 1.05 * k), legs(0.15 + 0.6 * k), {'body': P(loc=(0, 0.1 * w - 0.2 * k, 0.03 * w), rot=(4 * w - 6 * k, 0, 0)), 'head': P(rot=(-30 * op, 0, 0)), 'jaw': P(rot=(18 * op, 0, 0)), 'throat': P(s=1 + 0.35 * w + 0.3 * g), 'lids': P(rot=(40 * k + 80 * g, 0, 0)), 'tong': P(rot=(-10 * op, 0, 0))})
    m.clip('attack', 0.72, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge(fold(), legs(0.35 * k, -0.3 * k), {'body': P(loc=(0, 0.1 * k, -0.08 * k), rot=(-5 * k, 10 * k, 5 * k), s=(1 + 0.06 * k, 1, 1 - 0.1 * k)), 'lids': P(rot=(100 * k, 0, 0)), 'jaw': P(rot=(10 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):          # belly up, all fours out
        a = seg(t, 0.14, 0.58); b = bump(t, 0.56, 0.7, 0.92); l = seg(t, 0.42, 0.85); th = pulse(t, 0, 0.06, 0.2, 0.36)
        return merge(fold(0.03 + 0.42 * l), legs(0.4 * th + 0.72 * l, 0.4 * th - 0.35 * l), {'body': P(loc=(0, 0, -0.14 * bump(t, 0.05, 0.3, 0.6) + 0.1 * a), rot=(0, 176 * a + 8 * b, 12 * a)), 'jaw': P(rot=(12 * l, 0, 0)), 'head': P(rot=(-6 * l, 0, 0)), 'tong': P(rot=(-8 * l, 0, 26 * l)), 'throat': P(s=1 + 0.25 * b), 'lids': P(rot=(70 * a, 0, 0))})
    m.clip('death', 1.5, death, False); same(m)


# ------------------------------------------------------------------ mon_w_eel
# It ate the whole till: belt, divider and mains lead. It has been open ever since.

@beast('mon_w_eel', tris=8800, size=1.0)
def mon_w_eel(m):
    HIDE = C('#5a4468'); DEEP = C('#241a34'); THROAT = C('#f08a24'); LIT = C('#ffe34a'); BELT = C('#1c1c22'); FIN = C('#c8502a'); MOUTH = C('#7a1c30'); ARC = C('#8ff4ff')
    m.keep_col(THROAT, MOUTH); m.floor = False; B = m.bone; Z0 = 0.35
    YS = [-0.78, -0.52, -0.26, 0.0, 0.26, 0.52, 0.78, 1.04, 1.3, 1.56, 1.82, 2.06]; RR = [0.15, 0.165, 0.18, 0.19, 0.195, 0.195, 0.19, 0.18, 0.165, 0.14, 0.105, 0.05]; NB = len(YS)
    B('body', (0, 0.3, Z0))
    for i, y in enumerate(YS):
        B('c%d' % i, (0, y, Z0), 'body')
    B('head', (0, -0.92, Z0), 'c0'); B('jaw', (0, -0.98, Z0 - 0.05), 'head'); B('lids', (0, -1.14, Z0 + 0.12), 'head'); B('div', (0, 0.52, Z0 + 0.2), 'c5'); B('flap', (0.05, 1.12, Z0 + 0.2), 'c7'); B('zap', (0, -1.3, Z0), 'head')
    cs = [HIDE] * NB
    # ---- the long part: painted by hand, back dark, belly pale orange, bones blended down its length
    N = 14; v, vc, w, f, vt = [], [], [], [], []; SUB = 4; M_ = (NB - 1) * SUB + 1; ys = []
    for i in range(M_):
        u = i / SUB; k = min(NB - 2, int(u)); q = u - k; y = lerp(YS[k], YS[k + 1], q); r = lerp(RR[k], RR[k + 1], q); ys.append((y, r)); e = smooth01(q)
        wt = {'c%d' % k: 1 - e, 'c%d' % (k + 1): e}; wt = {b: x for b, x in wt.items() if x > 0.01}
        for j in range(N):
            a = math.tau * j / N; d = V((math.cos(a), 0, math.sin(a))); p = V((d.x * r * 0.92, y, Z0 + d.z * r * 1.06)); g = noise.noise(p * 7); c = mix(HIDE, DEEP, 0.85 * smooth01((d.z - 0.2 + 0.3 * g) / 0.5))
            c = mix(c, light(HIDE, 0.25), 0.35 * smooth01((noise.noise(p * 12) - 0.14) / 0.12)); bel = smooth01((-d.z - 0.25) / 0.4); c = mix(c, THROAT, bel)
            v.append(p); vc.append(c); w.append(wt); vt.append(1 - bel)
    for i in range(M_ - 1):
        for j in range(N):
            f.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    m.mesh(v, f, vc, 'c0', 'scales', 180, w=w, vt=vt, fix=True)
    # ---- lights along both flanks, one to a rib, and the ruffle down its back
    for sx in (1, -1):
        for i in range(15):
            k = 2 + i * 2.6; q = int(k); y, r = ys[min(q, M_ - 1)]; b = 'c%d' % min(NB - 1, int(round(k / SUB))); a = math.radians(38)
            m.ell((sx * math.cos(a) * r * 0.93, y, Z0 + math.sin(a) * r * 1.05), (0.022, 0.07 - 0.002 * i, 0.045 - 0.001 * i), LIT, b, rot=(0, -sx * 38, 0), fuse=None, mat='lamp', sub=1)
    bs, tp, ww = [], [], []
    for i in range(20):
        k = 5 + i * 2.0; q = min(M_ - 1, int(k)); y, r = ys[q]; h = 0.05 + 0.15 * math.sin(math.pi * min(1, (i + 1.5) / 20)) * (1 if i % 2 else 0.72); bs.append((0, y, Z0 + r)); tp.append((0, y + 0.09, Z0 + r + h)); kk = q / SUB; j = min(NB - 2, int(kk)); e = smooth01(kk - j); ww.append({b: x for b, x in {'c%d' % j: 1 - e, 'c%d' % (j + 1): e}.items() if x > 0.01})
    finfan(m, bs, tp, (dark(FIN, 0.6), FIN, light(FIN, 0.35)), 'c0', w=ww, ray=0.012)
    finfan(m, [(0, 2.0 + 0.02 * k, Z0 - 0.04 + 0.02 * k) for k in range(5)], [(0, 2.3 + 0.04 * (2 - abs(k - 2)), Z0 - 0.2 + 0.1 * k) for k in range(5)], (dark(FIN, 0.6), FIN, light(FIN, 0.35)), 'c%d' % (NB - 1), ray=0.012)
    # ---- the head: a blunt shovel, small eyes, big teeth
    m.ell((0, -0.95, Z0 + 0.03), (0.2, 0.24, 0.17), HIDE, 'head', mat='scales', sub=3); m.ell((0, -1.2, Z0 + 0.045), (0.185, 0.2, 0.11), HIDE, 'head', mat='scales', sub=3); m.ell((0, -1.12, Z0 - 0.09), (0.17, 0.27, 0.065), THROAT, 'jaw', fuse='j', mat='scales', sub=3); m.ell((0, -0.92, Z0 - 0.06), (0.17, 0.18, 0.12), THROAT, 'head', mat='scales')
    for sx in (1, -1):
        m.ell((sx * 0.105, -1.12, Z0 + 0.13), (0.075, 0.1, 0.055), HIDE, 'head', mat='scales'); m.ell((sx * 0.15, -0.94, Z0), (0.09, 0.14, 0.12), HIDE, 'head', mat='scales')
    m.fuse_tris = {'a': 1700, 'j': 300}; m.voxels = {'a': 0.016, 'j': 0.014}

    def tone(p, n, c):
        if c == THROAT:
            return c
        g = noise.noise(p * 7); c = mix(c, DEEP, 0.8 * smooth01((n.z - 0.15 + 0.3 * g) / 0.5)); return mix(mix(c, light(HIDE, 0.25), 0.6 * smooth01((noise.noise(p * 12) - 0.14) / 0.12)), THROAT, smooth01((-n.z - 0.2) / 0.4))
    m.tones.append(tone)
    with m.keep():
        m.ell((0, -1.17, Z0 - 0.045), (0.13, 0.2, 0.022), MOUTH, 'jaw', fuse=None, mat='gloss', sub=2); m.ell((0, -1.17, Z0 - 0.02), (0.13, 0.19, 0.02), dark(MOUTH, 0.5), 'head', fuse=None, mat='gloss', sub=2)
    for sx in (1, -1):
        m.orb((sx * 0.13, -1.17, Z0 + 0.145), 0.052, (sx * 0.65, -1, 0.65), 'head', iris='#fff06a', white=C('#1a1420'), pupil=0.34, iris_r=1.05, glow=True, lid=HIDE, lid_open=32, lid_tilt=24, lidbone='lids', n=10, lid_mat='scales')
        for k in range(5):
            a = math.radians(10 + 20 * k); x, y = math.sin(a) * 0.15, -1.18 - math.cos(a) * 0.17; m.claw((sx * x, y, Z0 - 0.01), (sx * 0.1, -0.15, -1), 0.09 if k % 2 == 0 else 0.055, 0.016, 'head', curve=-0.1, n=4, up=(0, -1, 0)); m.claw((sx * x * 0.95, y + 0.01, Z0 - 0.06), (sx * 0.15, -0.2, 1), 0.1 if k % 2 else 0.06, 0.016, 'jaw', curve=-0.1, n=4, up=(0, 1, 0))
        # bits of till lead for whiskers, stripped at the ends
        m.ctube([(sx * 0.13, -1.3, Z0 + 0.02), (sx * 0.27, -1.42, Z0 + 0.06), (sx * 0.38, -1.38, Z0 - 0.02), (sx * 0.5, -1.28, Z0 + 0.03)], [0.02, 0.018, 0.018, 0.016], [BELT, PRICE if sx > 0 else C('#2a6ad0'), PRICE if sx > 0 else C('#2a6ad0'), PRICE if sx > 0 else C('#2a6ad0')], 'head', n=5, sub=3, mat='gloss', tint=0.0); m.ctube([(sx * 0.5, -1.28, Z0 + 0.03), (sx * 0.57, -1.22, Z0 + 0.055)], [0.011, 0.006], C('#f0a040'), 'head', n=4, sub=1, mat='gloss', tint=0.0)
    with m.keep():
        # ---- the belt: three turns of ribbed rubber that have grown tight, and the end that never got wound in
        for t0, wd in ((0.3, 0.17), (0.6, 0.24), (0.98, 0.18)):
            n = 26; rad = lerp(RR[4], RR[7], (t0 - 0.26) / 0.8) + 0.004; k = min(NB - 2, max(0, int((t0 - YS[0]) / 0.26))); q = (t0 - YS[k]) / 0.26
            pc = ringband(m, t0, Z0, rad * 0.94, rad * 1.07, wd, 0.026, [BELT if j % 2 else light(BELT, 0.24) for j in range(n)], 'c%d' % k, mat='satin', lean=0.05)
            pc['w'] = [{b: x for b, x in ((lambda e: {'c%d' % kk: 1 - e, 'c%d' % (kk + 1): e})(smooth01(max(0, min(1, qq)))).items()) if x > 0.01} for kk, qq in ((max(0, min(NB - 2, int((p.y - YS[0]) / 0.26))), ((p.y - YS[0]) / 0.26) % 1) for p in pc['v'])]
            for yy in (-wd / 2 + 0.018, wd / 2 - 0.018):      # yellow edge line
                p2 = ringband(m, t0 + yy, Z0, rad * 0.94 + 0.003, rad * 1.07 + 0.003, 0.02, 0.026, [SIGN_Y] * 18, 'c%d' % k, mat='satin', lean=0.05); p2['w'] = [{b: x for b, x in ((lambda e: {'c%d' % kk: 1 - e, 'c%d' % (kk + 1): e})(smooth01(max(0, min(1, qq)))).items()) if x > 0.01} for kk, qq in ((max(0, min(NB - 2, int((p.y - YS[0]) / 0.26))), ((p.y - YS[0]) / 0.26) % 1) for p in p2['v'])]
        m.ctube([(0.02, 1.0, Z0 + 0.21), (0.1, 1.08, Z0 + 0.3), (0.24, 1.16, Z0 + 0.33), (0.38, 1.24, Z0 + 0.24), (0.52, 1.3, Z0 + 0.27)], [0.09, 0.09, 0.09, 0.09, 0.075], [BELT, light(BELT, 0.08), light(BELT, 0.12), BELT, BELT], 'flap', n=6, sub=4, squash=(1.0, 0.16), mat='satin', up=(0, 0.6, 1), ridge=lambda u: 1 + 0.05 * math.sin(u * 60))
        # ---- NEXT CUSTOMER PLEASE, through the belt: a three-sided bar, striped at the ends
        A, Bp = V((-0.52, 0.45, Z0 + 0.255)), V((0.5, 0.58, Z0 + 0.3)); d = (Bp - A).normalized(); s1 = d.cross(V((0, 0, 1))).normalized(); s2 = s1.cross(d); R3 = 0.075
        cuts = [(0, PRICE), (0.07, PRICE), (0.07, PAPER), (0.15, PAPER), (0.15, PRICE), (0.24, PRICE), (0.24, PAPER), (0.76, PAPER), (0.76, PRICE), (0.85, PRICE), (0.85, PAPER), (0.93, PAPER), (0.93, PRICE), (1, PRICE)]; v, vc, f = [], [], []
        for (u, c) in cuts:
            for k in range(3):
                a = math.radians(90 + 120 * k); v.append(A.lerp(Bp, u) + (s1 * math.cos(a) + s2 * math.sin(a)) * R3); vc.append(c)
        for i in range(0, len(cuts), 2):
            for k in range(3):
                f.append((i * 3 + k, i * 3 + (k + 1) % 3, i * 3 + 3 + (k + 1) % 3, i * 3 + 3 + k))
        ctr = lambda q: sum((v[i] for i in q), Vector()) / len(q); f = [q if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(ctr(q) - (A + d * (ctr(q) - A).dot(d))) > 0 else tuple(reversed(q)) for q in f]
        f += [(0, 1, 2) if (v[1] - v[0]).cross(v[2] - v[0]).dot(-d) > 0 else (2, 1, 0)]; e = len(v) - 3; f += [(e, e + 1, e + 2) if (v[e + 1] - v[e]).cross(v[e + 2] - v[e]).dot(d) > 0 else (e + 2, e + 1, e)]
        m.mesh(v, f, vc, 'div', 'satin', 30)
        for sg in (1, -1):                         # the words, one line to a face
            nn = (s1 * math.cos(math.radians(30)) * sg + s2 * math.sin(math.radians(30))).normalized(); vv = nn.cross(d).normalized() * sg
            bars(m, A.lerp(Bp, 0.5) + nn * (R3 * 0.5), d, vv if vv.z > 0 else -vv, nn, [(-0.2, 0, 0.07, 0.034, INK), (-0.1, 0, 0.09, 0.034, INK), (0.01, 0, 0.08, 0.034, INK), (0.11, 0, 0.07, 0.034, INK), (0.19, 0, 0.05, 0.034, INK)], 'div', mat='satin')
        # ---- the bite: three forks of light, shut away in every clip but the attack
        rnd = random.Random(9)
        for k in range(5):
            a = math.tau * k / 5 + 0.3; p = V((0, -1.35, Z0)); pts = [p]
            for j in range(4):
                p = p + V((math.cos(a) * 0.13 + 0.09 * (rnd.random() - 0.5) * (j % 2 * 2 - 1), -0.1 - 0.05 * rnd.random(), math.sin(a) * 0.11 + 0.1 * (rnd.random() - 0.5))); pts.append(p)
            m.ctube(pts, [0.02, 0.026, 0.02, 0.014, 0.003], ARC, 'zap', n=4, sub=1, mat='lamp', caps=False)
    # ---------------------------------------------------------------- motion
    m.spring('flap', (0.52, 1.3, Z0 + 0.27), f=2.0, damp=0.14, limit=60, gain=1.3)
    LAM = 1.45

    def line(t, amp=0.21, rise=0.36, lat=0.05, fl=0.0, head=None, zap=0.0, ph=0.0):
        """The whole body as one running wave: humps go down it, the head stands out of the water."""
        p = {}
        def at(y):
            s = 1 - smooth01((y + 0.75) / 0.72); a = amp * (1 - s) * (1 - 0.35 * smooth01((y - 1.3) / 0.8)); th = math.tau * (y / LAM - t + ph)
            return a * math.sin(th) + rise * s + 0.02, lat * (1 - 0.6 * s) * math.sin(math.tau * (y / 2.1 - t + 0.2 + ph))
        for i, y in enumerate(YS):
            (z, x), (z1, x1), (z2, x2) = at(y), at(y - 0.05), at(y + 0.05); sl = math.degrees(math.atan2(z2 - z1, 0.1)); sd = -math.degrees(math.atan2(x2 - x1, 0.1)); p['c%d' % i] = P(loc=(x, 0, z), rot=(sl * 0.9, 0, sd * 0.9))
        z1 = math.degrees(math.atan2(at(YS[0] + 0.05)[0] - at(YS[0] - 0.05)[0], 0.1)) * 0.9; p['head'] = P(rot=(-z1 + 8, 0, 0)); p['zap'] = P(s=max(0.001, zap))
        return merge(p, head or {})

    def idle(t):
        g = bump(t, 0.5, 0.6, 0.74)
        return merge(line(t, amp=0.15, lat=0.06, head={'head': P(rot=(-5 * g + 3 * sn(t), 4 * sn(t, 0.2), 14 * sn(t, 0.1))), 'jaw': P(rot=(5 + 3 * sn(t * 2) + 22 * g, 0, 0)), 'c0': P(loc=(0.04 * sn(t), 0, 0.02 * sn(t, 0.3)))}), lids(t, 0.2, 0.84, deg=85))
    m.clip('idle', 2.6, idle, True)
    m.clip('swim', 1.1, lambda t: line(t, amp=0.23, rise=0.3, lat=0.1, head={'head': P(rot=(2 * sn(t), 0, 6 * sn(t))), 'jaw': P(rot=(6, 0, 0))}), True)

    def attack(t):         # rears, comes down, and closes the circuit
        w = pulse(t, 0.0, 0.2, 0.27, 0.36); k = snap(t, 0.29, 0.42) * (1 - seg(t, 0.62, 1.0)); z = pulse(t, 0.36, 0.42, 0.6, 0.7); fl = 0.75 + 0.35 * sn(t * 15); s = sn(t * 12) * z
        p = line(t * 0.6, amp=0.17 + 0.04 * k, rise=0.36, zap=z * fl)
        return merge(p, {'body': P(loc=(0, 0.1 * w - 0.3 * k, 0)), 'c0': P(loc=(0.03 * s, 0.24 * w - 0.26 * k, 0.24 * w - 0.14 * k), rot=(-16 * w + 10 * k, 0, 0)), 'c1': P(loc=(0, 0.16 * w - 0.16 * k, 0.15 * w - 0.05 * k), rot=(-14 * w + 6 * k, 0, 0)), 'c2': P(loc=(0, 0.05 * w - 0.06 * k, 0.05 * w)), 'head': P(rot=(6 * w - 4 * k, 0, 8 * s)), 'jaw': P(rot=(46 * bump(t, 0.12, 0.33, 0.44) + 12 * z, 0, 0)), 'lids': P(rot=(30 * k, 0, 0))})
    m.clip('attack', 0.8, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge(line(0, amp=0.15 + 0.08 * k, zap=0.35 * bump(t, 0.02, 0.15, 0.4)), {'body': P(loc=(0.03 * k, 0.08 * k, -0.03 * k)), 'c0': P(loc=(0.09 * k, 0.1 * k, 0.05 * k), rot=(-10 * k, 0, 0)), 'head': P(rot=(-12 * k, 0, 20 * k)), 'jaw': P(rot=(30 * k, 0, 0)), 'lids': P(rot=(85 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):          # shorts out, stands up stiff, falls along the water and turns over
        z = pulse(t, 0.0, 0.04, 0.16, 0.26); st = pulse(t, 0.0, 0.1, 0.24, 0.4); a = seg(t, 0.26, 0.66); b = bump(t, 0.62, 0.74, 0.92)
        p = line(0.1 * t, amp=lerp(0.15, 0.035, a), rise=lerp(0.36, 0.0, a), lat=lerp(0.06, 0.2, a), zap=z * (0.7 + 0.4 * sn(t * 22)))
        return merge(p, {'body': P(loc=(0, 0, 0.03 * a - 0.03 * b), rot=(0, 170 * a + 9 * b, 0)), 'c0': P(loc=(0, 0, 0.12 * st)), 'head': P(rot=(-10 * st - 6 * a, 0, 14 * a)), 'jaw': P(rot=(34 * st + 26 * a, 0, 0)), 'lids': P(rot=(80 * a, 0, 0))})
    m.clip('death', 1.6, death, False); same(m)


SIGN_Y = C('#f2b90c')
