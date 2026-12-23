"""The Lost & Found's own two mid bosses (see monsters.py): The Odd Sock and The Heap of Unclaimed Things.
Madam Claimtag, who keeps them both, lives in mon_bosses_b.py. Second-edition kit (monlib_b.py)."""
import json, math, random, struct
from monlib_b import *
from monlib_b import _wm, _eul, _frame, _resample
from monlib import _rotm, _align, GLOW_BASE
from monlib_d import FONT, scatter2
from monlib_c import smooth

FONT = dict(FONT, **{'2': [(0, 1.5, 1, 1.5), (1, 1.5, 1, .8), (1, .8, 0, .7), (0, .7, 0, 0), (0, 0, 1, 0)], '?': [(0, 1.5, 1, 1.5), (1, 1.5, 1, .8), (1, .8, .5, .7), (.5, .7, .5, .45), (.5, .1, .5, 0)]})
CREAM = C('#f6ecd4'); INK = C('#241c2c'); MANILA = C('#f0cd85')


# ------------------------------------------------------------------ helpers
def raw(m, v, f, col, bone, mat, thr=60, **kw):
    """A piece straight from vertices and faces, wound as given. kw: vc, w, fk ..."""
    pc = dict(v=[V(p) for p in v], f=[list(q) for q in f], col=col, bone=bone, mat=mat, fuse=None, thr=thr, tint=m.tint, aok=kw.pop('aok', m.aok), **kw)
    m.pieces.append(pc)
    return pc


def words(m, F, s, h, col, bone, mat='srfw_paper', th=None, gap=0.34, lift=0.012):
    """Stroke letters painted on a board: F(x, z, out) -> world point, read left to right along +x."""
    u = h / 1.5; th = th or h * 0.18; adv = (1 + gap) * u; x0 = -(len(s) * adv - gap * u) / 2; vs, fs = [], []
    for ch in s:
        for ax, az, bx, bz in FONT.get(ch, ()):
            a = Vector((x0 + ax * u, az * u)); b_ = Vector((x0 + bx * u, bz * u)); d = (b_ - a).normalized(); n = Vector((-d.y, d.x)) * th / 2; d = d * th / 2; o = len(vs)
            vs += [F(q.x, q.y, lift) for q in (a - d - n, b_ + d - n, b_ + d + n, a - d + n)]; fs.append((o, o + 1, o + 2, o + 3))
        x0 += adv
    if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(F(0, 0, 1) - F(0, 0, 0)) < 0:
        fs = [q[::-1] for q in fs]
    return raw(m, vs, fs, col, bone, mat, 30, aok=0.3)


def chainw(keys):
    """Weights along a chain: [(s, bone), ...] -> fn(s) -> {bone: w}, blended smoothly between neighbours."""
    def fn(s):
        if s <= keys[0][0]:
            return {keys[0][1]: 1.0}
        for (a, x), (b_, y) in zip(keys, keys[1:]):
            if s <= b_:
                k = ease((s - a) / (b_ - a)); return {x: 1.0} if x == y or k < 0.01 else {y: 1.0} if k > 0.99 else {x: 1 - k, y: k}
        return {keys[-1][1]: 1.0}
    return fn


def spine(pts, rad, sub=16):
    """The smooth line through pts: at(distance) -> (point, radius, direction), and its length."""
    P_ = [V(p) for p in pts]; fine, rf = [], []
    for i in range(len(P_) - 1):
        p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
        r0, r1, r2, r3 = rad[max(0, i - 1)], rad[i], rad[i + 1], rad[min(len(P_) - 1, i + 2)]
        for k in range(sub + (i == len(P_) - 2)):
            t = k / sub; cr = lambda a, b_, c, d: 0.5 * ((2 * b_) + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (-a + 3 * b_ - 3 * c + d) * t ** 3)
            fine.append(cr(p0, p1, p2, p3)); rf.append(max(0.004, cr(r0, r1, r2, r3)))
    L = [0.0]
    for a, b_ in zip(fine, fine[1:]):
        L.append(L[-1] + (b_ - a).length)
    tot = L[-1]

    def at(d):
        d = max(0.0, min(tot, d)); i = min(len(L) - 2, max(0, next((j for j in range(len(L) - 1) if L[j + 1] >= d), len(L) - 2))); k = (d - L[i]) / max(1e-9, L[i + 1] - L[i])
        T = (fine[min(i + 2, len(fine) - 1)] - fine[max(i - 1, 0)]).normalized()
        return fine[i].lerp(fine[i + 1], k), rf[i] + (rf[i + 1] - rf[i]) * k, T
    return at, tot


def knit(m, pts, rad, wales, rows, colf, wf, mat='srfw_cloth', x0=(1, 0, 0), relief=0.02, shape=None, open0=None, vee=0.36, sub=16, gap=None, press=(), round_=(), level=False, cell=False, over=None, crowd=1.0):
    """A knitted tube along pts: every row of stitches is two rings of the mesh and every wale two columns, so the stripes
    fall on rows and the V of the stitch shows in the shape and in the paint. colf(row, s, a) -> colour, wf(s) -> weights,
    shape(s, a, x, y) -> (x, y) bends the section. Angle 90 is the side T x X: the back of an upright sock, the top of a
    level one. The far end closes if its radius is small; open0 = colour of a floor laid a little way inside the near end.
    gap(ring, column, s, a) -> True leaves that bit of wool out (ladders, holes). press = [(centre, direction, radius, depth)]:
    the wool is pushed flat to depth behind something sewn on there, and shaded round it. round_ = [(s, a, rs, ra)]: holes that
    gap() makes; the stitches round them are drawn onto the ellipse, so a hole has a round edge and not the steps of the mesh.
    Every stitch is one colour to its very edge (pc['lc']), so a stripe ends on the zigzag of the knitting and never smears into the next;
    light and shade still run across it. cell = True asks colf for every half stitch. over(j, k, colour) has the last word at a ring and column.
    crowd > 1 packs the rings toward the far end, so a toe is round. pc['grid'] = (all points, columns): what is left out by gap() can be drawn again in something else."""
    # level: every ring is measured from x0 afresh, so a crooked line does not slowly turn the pattern round the tube
    at, tot = spine(pts, rad, sub); at0 = at; at = (lambda d: at0(tot * (1 - (1 - min(1.0, max(0.0, d / tot))) ** crowd))) if crowd != 1.0 else at; n = 2 * wales; NR = 2 * rows + 1; h = tot / rows; mean = sum(at(tot * i / 40)[1] for i in range(41)) / 41
    v, f, vc, w = [], [], [], []; X = V(x0); XS, off, tn_, lc, memo = [], set(), [], [], {}; over = over or (lambda j, k, c: c)
    paint = lambda j, k, c: tuple(min(1.0, z) for z in over(j, k % n, tuple(z * tn_[j * n + k % n][0] for z in mix(c, INK, tn_[j * n + k % n][1]))))

    def stitch(j, k):
        q = (j // 2, k if cell else ((k + 1) // 2) % wales)
        if q not in memo:
            memo[q] = colf(min(rows - 1, q[0]), (q[0] + 0.5) / rows, math.tau * (k + 0.5) / n if cell else math.tau * 2 * q[1] / n)
        return memo[q]
    for j in range(NR):
        s = j / (NR - 1); row = min(rows - 1, j // 2); c, r, T = at(s * tot); X = V(x0) if level else X; X = (X - T * X.dot(T)).normalized(); Y = T.cross(X); crest = j % 2; XS.append(X)
        fade = min(1.0, r / (mean * 0.5)); ww = wf(s)
        for k in range(n):
            a = math.tau * k / n; odd = k % 2; rr = r + relief * fade * (1.0 if crest and not odd else -0.55 if odd else -0.25)
            x, y = rr * math.cos(a), rr * math.sin(a)
            if shape:
                x, y = shape(s, a, x, y)
            v.append(c + X * x + Y * y + T * (h * vee * fade * (0.5 if odd else -0.5) * (0 if j in (0, NR - 1) else 1)))
            base = colf(row, s, a); ink = 0.0
            for pc_, pd, pr, pz, *seat in press:
                q = v[-1] - pc_; hh = q.dot(pd); rr = (q - pd * hh).length / pr
                if seat:                     # the wool comes up round it from however far below, and stands in a soft roll against its rim
                    if rr < 1.62 and -seat[0] < hh < 0.7 and math.sin(a) > 0.12:
                        v[-1] = v[-1] + pd * (0.105 * max(0.0, 1 - abs(rr - 1.20) / 0.20) - pz - hh) * (1 if rr < 1.24 else ease((1.62 - rr) / 0.38))
                        ink = max(ink, 0.80 * math.exp(-((rr - 1.04) / 0.10) ** 2))
                    continue
                if rr < 1.4 and -1.2 < hh < 0.7:
                    if hh > -pz:
                        v[-1] = v[-1] - pd * (hh + pz) * (1 if rr < 1.10 else ease((1.4 - rr) / 0.3))
                    ink = max(ink, 0.75 * (1 if rr < 1.08 else ease((1.4 - rr) / 0.32)))
            q = (1.14 if crest else 0.72) * (0.74 if odd else 1.06); tn_.append((q, ink)); vc.append(paint(j, k, base)); w.append(ww)
    for j in range(NR - 1):
        for k in range(n):
            if gap and gap(j, k, (j + 0.5) / (NR - 1), math.tau * (k + 0.5) / n):
                off |= {j * n + k, j * n + (k + 1) % n, (j + 1) * n + k, (j + 1) * n + (k + 1) % n}
                continue
            f.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k)); c = stitch(j, k); lc.append([paint(j, k, c), paint(j, k + 1, c), paint(j + 1, k + 1, c), paint(j + 1, k, c)])
    for i in off & {i for q in f for i in q} if round_ else ():
        j, k = divmod(i, n); q, h_ = min((math.hypot((j / (NR - 1) - h_[0]) / h_[2], math.remainder(math.tau * k / n - h_[1], math.tau) / h_[3]), h_) for h_ in round_)
        if 0.25 < q < 2.0:
            s, a = h_[0] + (j / (NR - 1) - h_[0]) / q, h_[1] + math.remainder(math.tau * k / n - h_[1], math.tau) / q; c, r, T = at(s * tot); X = XS[j]; Y = T.cross(X); x, y = r * math.cos(a), r * math.sin(a); x, y = shape(s, a, x, y) if shape else (x, y); v[i] = c + X * x + Y * y
    grid = [q.copy() for q in v]
    if gap:                              # drop the wool nobody uses any more
        on = sorted({i for q in f for i in q} | set(range((NR - 1) * n, NR * n))); ix = {i: j for j, i in enumerate(on)}; f = [tuple(ix[i] for i in q) for q in f]; v, vc, w = [v[i] for i in on], [vc[i] for i in on], [w[i] for i in on]
        i0 = ix[(NR - 1) * n]
    else:
        i0 = (NR - 1) * n
    i1 = len(v); c, r, T = at(tot); v.append(c + T * r * 0.4); vc.append(vc[-1]); w.append(wf(1.0))
    f += [(i0 + k, i0 + (k + 1) % n, i1) for k in range(n)]; lc += [[paint(NR - 1, k, stitch(NR - 2, k)), paint(NR - 1, k + 1, stitch(NR - 2, k)), vc[-1]] for k in range(n)]
    pc = raw(m, v, f, colf(0, 0, 0), next(iter(wf(0))), mat, 180, vc=vc, w=w, lc=lc, grid=(grid, n))
    if open0 is not None:                # the hem turns in, and there is a dark inside
        c, r, T = at(tot * 0.0); c2, r2, _ = at(h * 1.2); X = V(x0); X = (X - T * X.dot(T)).normalized(); Y = T.cross(X)
        q = [c + (X * math.cos(math.tau * k / n) + Y * math.sin(math.tau * k / n)) * r * (0.99) for k in range(n)] + [c2 + (X * math.cos(math.tau * k / n) + Y * math.sin(math.tau * k / n)) * r2 * 0.86 for k in range(n)] + [c2 + T * r * 0.3]
        g = [(k, n + k, n + (k + 1) % n, (k + 1) % n) for k in range(n)] + [(n + k, 2 * n, n + (k + 1) % n) for k in range(n)]
        raw(m, q, g, open0, next(iter(wf(0))), mat, 180, w=[wf(0)] * len(q), vc=[mix(colf(0, 0, 0), open0, 0.4)] * n + [open0] * (n + 1))
    return pc


def ghostly(path, prefix, full, col, hot=None):
    """Make the parts whose material starts with prefix see-through in the finished file: how brightly a vertex was painted
    (against full) becomes its alpha, the paint itself becomes col; paint brighter than full runs from col to hot. Three draws a VEC4 COLOR_0 on a BLEND material that way."""
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); bl = struct.unpack_from('<I', data, 20 + jl)[0]; out = bytearray(data[28 + jl:28 + jl + bl])
    for me in js['meshes']:
        for p in me['primitives']:
            mt = js['materials'][p['material']]
            if not mt['name'].startswith(prefix):
                continue
            a = js['accessors'][p['attributes']['COLOR_0']]; bv = js['bufferViews'][a['bufferView']]
            c = np.frombuffer(bytes(out), '<f4', a['count'] * 3, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3); q = np.zeros((len(c), 4), '<f4'); al = np.clip(c.max(1) / full, 0, 1); q[:, :3] = np.array(col) * GLOW_BASE['lamp']; q[:, 3] = al
            if hot:
                k = np.clip((c.max(1) / full - 1) / 0.42, 0, 1)[:, None]; q[:, :3] = q[:, :3] * (1 - k) + np.array(hot, '<f4') * k
            while len(out) % 4:
                out.append(0)
            js['bufferViews'].append(dict(buffer=0, byteOffset=len(out), byteLength=q.nbytes)); out += q.tobytes()
            js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=5126, count=len(q), type='VEC4')); p['attributes']['COLOR_0'] = len(js['accessors']) - 1; mt['alphaMode'] = 'BLEND'
    js['buffers'][0]['byteLength'] = len(out); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


def spectral(path, prefix, pals):
    """The see-through parts, coloured by hand: a vertex painted (p, alpha, palette) takes its colour from pals[palette], a list of
    colours p runs through, and is as solid as alpha says. The material is unlit, so what is painted is what is seen."""
    data = open(path, 'rb').read(); jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); bl = struct.unpack_from('<I', data, 20 + jl)[0]; out = bytearray(data[28 + jl:28 + jl + bl])
    for me in js['meshes']:
        for p in me['primitives']:
            mt = js['materials'][p['material']]
            if not mt['name'].startswith(prefix):
                continue
            a = js['accessors'][p['attributes']['COLOR_0']]; bv = js['bufferViews'][a['bufferView']]
            c = np.frombuffer(bytes(out), '<f4', a['count'] * 3, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3) / GLOW_BASE['lamp']; q = np.zeros((len(c), 4), '<f4'); q[:, 3] = np.clip(c[:, 1], 0, 1); k = np.rint(c[:, 2] * (len(pals) - 1)).astype(int)
            for i, pal in enumerate(pals):
                h = np.clip(c[:, 0], 0, 1) * (len(pal) - 1)
                for ch in range(3):
                    q[:, ch] = np.where(k == i, np.interp(h, range(len(pal)), [x[ch] for x in pal]), q[:, ch])
            while len(out) % 4:
                out.append(0)
            js['bufferViews'].append(dict(buffer=0, byteOffset=len(out), byteLength=q.nbytes)); out += q.tobytes()
            js['accessors'].append(dict(bufferView=len(js['bufferViews']) - 1, componentType=5126, count=len(q), type='VEC4')); p['attributes']['COLOR_0'] = len(js['accessors']) - 1
            mt['alphaMode'] = 'BLEND'; mt['extensions'] = {'KHR_materials_unlit': {}}; mt.pop('emissiveFactor', None)
    js['extensionsUsed'] = sorted(set(js.get('extensionsUsed', [])) | {'KHR_materials_unlit'}); js['buffers'][0]['byteLength'] = len(out); jb = json.dumps(js, separators=(',', ':')).encode(); jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


def peg(m, c, rot, s, bone, wood=C('#d9a860')):
    """A wooden clothes peg, jaws along local -Z."""
    F = Fr(c, rot)
    for sg in (1, -1):
        m.bx(F.p(sg * 0.055 * s, 0, 0), (0.075 * s, 0.13 * s, 0.86 * s), mix(wood, C('#a86c34'), 0.25 if sg > 0 else 0.0), bone, rot=(F.R @ Euler((0, rad(sg * -5), 0)).to_matrix()), bevel=0.016 * s, mat='srfw_timber', edge=1.35)
    m.torus(F.p(0, 0, -0.08 * s), 0.105 * s, 0.028 * s, C('#a9b2bd'), bone, rot=F.R @ Euler((rad(90), 0, 0)).to_matrix(), mat='gloss', n=8, m=4)


def button(m, c, d, r, col, bone, holes=4, glow=None, up=(0, 0, 1), dish=0.62, cross=True, rim=None):
    """A sewn-on button: raised rim, dished middle, holes, and the thread that holds it, which glows."""
    c = V(c); d = V(d).normalized(); F = _frame(d, up); t = r * 0.24; q = lambda x, y, z: c + F @ V((x * r, y * r, z))
    m.lathe([(0, -t * 0.5), (r * 0.94, -t * 0.5), (r, 0), (r * 0.96, t * 0.7), (r * 0.82, t), (r * dish, t * 0.35), (0, t * 0.25)], col, bone, base=c, axis=d, n=20, mat='gloss', thr=40)
    if rim:
        m.torus(c + d * t * 0.85, r * 0.86, r * 0.045, rim, bone, rot=F, mat='gloss', n=20, m=4)
    hs = [(-.2, .2), (.2, .2), (.2, -.2), (-.2, -.2)] if holes == 4 else [(-.22, 0), (.22, 0)]
    for x, y in hs:
        m.lathe([(r * 0.115, 0), (r * 0.115, 0.012), (0, 0.012)], INK, bone, base=q(x, y, t * 0.3), axis=d, n=8, mat='gloss', thr=30)
    if glow:
        for a, b_ in (((hs[0], hs[2]), (hs[1], hs[3])) if holes == 4 and cross else ((hs[0], hs[1]), (hs[2], hs[3])) if holes == 4 else ((hs[0], hs[1]),)):
            m.tube([q(a[0], a[1], t * 0.3), q((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2, t * 0.95), q(b_[0], b_[1], t * 0.3)], [r * 0.08, r * 0.125, r * 0.08], glow, bone, fuse=None, mat='glow', n=5, sub=2)


def bolt(m, a, b_, r, col, bone, k=5, amp=0.12, seed=1):
    """A crackle of static: a jagged glowing line."""
    a, b_ = V(a), V(b_); rnd = random.Random(seed); d = (b_ - a).normalized(); s1 = d.orthogonal().normalized(); s2 = d.cross(s1); pts = [a]
    for i in range(1, k):
        pts.append(a.lerp(b_, i / k) + (s1 * rnd.uniform(-1, 1) + s2 * rnd.uniform(-1, 1)).normalized() * amp * (1 if i % 2 else -1))
    pts.append(b_)
    for p, q in zip(pts, pts[1:]):
        m.cone(p, q, r, r * 0.7, col, bone, n=4, mat='glow')


def bigtag(m, top, bone, d, w, h, lines, col=MANILA, string=0.2, side=(1, 0, 0), ink=INK):
    """A big manila claim tag that hangs from top and faces d; lines = [(text, height, z from the middle, colour)]."""
    top = V(top); d = V(d).normalized(); X = V(side); X = (X - d * X.dot(d)).normalized(); Z = d.cross(X) * -1; Z = Z if Z.z > 0 else -Z
    c = top - Z * (string + h / 2); F = lambda x, z, o=0.0: c + X * x + Z * z + d * o; k = w * 0.26; th = 0.045
    m.rope([top, F(0.02, h / 2 + string * 0.4), F(0, h / 2 - 0.07)], 0.02, CREAM, bone, n=4)
    m.fin([F(-w / 2, -h / 2), F(w / 2, -h / 2), F(w / 2, h / 2 - k), F(w / 2 - k, h / 2), F(-w / 2 + k, h / 2), F(-w / 2, h / 2 - k)], th, col, bone, mat='srfw_paper')
    m.torus(F(0, h / 2 - 0.09, th * 0.5), 0.05, 0.02, RED, bone, rot=_frame(d, (0, 0, 1)), mat='srfw_paper', n=10, m=4)
    for s, sz, z, cc in lines:
        words(m, lambda x, z_, o, z=z: F(x, z + z_, th * 0.5 + o), s, sz, cc or ink, bone)
    return F


def reach(m, p, up, lo, tip, goal, Rf, pole):
    """Two-bone arm: turn up and lo so that the tip bone sits at goal (world) with rotation Rf (world), the elbow toward pole.
    The tip never leaves the arm: a goal out of reach is simply not reached. Returns how far off it is."""
    A, B, C_ = (m.bones[k][0] for k in (up, lo, tip)); par = m.bones[up][1]; Mp = _wm(m, p, par); Rp = Mp.to_3x3().normalized(); T_ = Mp.inverted() @ V(goal) + m.bones[par][0]
    a, b_ = B - A, C_ - B; la, lb = a.length, b_.length; d = T_ - A; dist = max(abs(la - lb) + 0.02, min((la + lb) * 0.995, d.length)); dn = d.normalized(); q = Rp.transposed() @ V(pole); q = (q - dn * q.dot(dn)).normalized()
    ca = max(-1.0, min(1.0, (la * la + dist * dist - lb * lb) / (2 * la * dist))); K = dn * la * ca + q * la * math.sqrt(1 - ca * ca); E = dn * dist

    def Fm(x, n):
        x = x.normalized(); n = (n - x * n.dot(x)).normalized(); return Matrix((x, n, x.cross(n))).transposed()
    n0, n1 = a.cross(b_), K.cross(E - K); R1 = Fm(K, n1) @ Fm(a, n0).transposed(); R2 = Fm(E - K, n1) @ Fm(b_, n0).transposed()
    p[up] = P(rot=_eul(R1)); p[lo] = P(rot=_eul(R1.transposed() @ R2)); p[tip] = P(rot=_eul((Rp @ R2).transposed() @ Rf)); return (d - E).length


def check(m, grips, soles, speed, floor=0.035):
    """What a still cannot show, measured on the frames as they are baked. grips = [(bone a, bone b, point)]: a point both
    bones must agree on in every clip but death. soles = {bone: [points]}: a point that stands on the floor in the move
    clip must stay where it was put while the monster travels at speed (m/s)."""
    from monlib import _clip_frames
    def posed(c, i, n):
        q = {k: list(v) for k, v in m.pose_at(c, i / (n - 1)).items()}
        for b_, d in m._lift[c][i].items():
            o = q.setdefault(b_, P()); o[0] += d[0]; o[1] += d[1]; o[2] += d[2]
        return q
    at_ = lambda q, b_, x: _wm(m, q, b_) @ (V(x) - m.bones[b_][0]); worst = {}
    for c, (dur, fn, loop) in m.clips.items():
        n = _clip_frames(dur, 30)
        for i in range(n if c != 'death' and grips else 0):
            q = posed(c, i, n)
            for a, b_, x in grips:
                worst[c] = max(worst.get(c, 0), (at_(q, a, x) - at_(q, b_, x)).length)
    dur = m.clips['move'][0]; n = _clip_frames(dur, 30); slip = {}; lows = {}; down = {}
    for b_, pts in soles.items():
        w = [[at_(posed('move', i, n), b_, x) for x in pts] for i in range(n)]; run = 0; most = 0; lows[b_] = min(p.z for r_ in w for p in r_)
        for i in range(1, n):
            k = min(range(len(pts)), key=lambda k: w[i][k].z + w[i - 1][k].z); a, c = w[i - 1][k], w[i][k]
            run = run + math.hypot(c.x - a.x, c.y - a.y - speed * dur / (n - 1)) if max(a.z, c.z) < floor else 0; most = max(most, run)
        slip[b_] = most; down[b_] = sum(min(p.z for p in r_) < floor for r_ in w)
    print('MON check %s  grip %s  slip per step %s  lowest %s  frames down %s of %d' % (m.name, {k: round(v, 3) for k, v in worst.items()}, {k: round(v, 3) for k, v in slip.items()}, {k: round(v, 3) for k, v in lows.items()}, down, n))
    if max(list(worst.values()) + [0]) > 0.08 or max(slip.values()) > 0.10:
        raise RuntimeError(m.name + ': something came apart or a foot slides, see the line above')


# ------------------------------------------------------------------ boss_odd_sock
# Half of a pair. Somebody lost it in the year of the First Sale, the other one was found, and nobody told it. From the
# chest up it is still wool, with the knuckles of the hand that used to wear it pushing up behind two buttons that never
# matched. Below that it is coming undone: ladders, dropped stitches, moth holes, and through them the cold light it is
# made of now, which carries on below the hem where there is no sock left. The mouth has nothing in it but dark, and far
# back in the dark there are two eyes. The strays that circle it are all singles too.
@model('boss_odd_sock', tris=28424, size=5.0)
def boss_odd_sock(m):
    b(m)
    ROSE = C('#c93f62'); ROSED = C('#7a2140'); WOOL = C('#eadfc8'); TEAL = C('#23908f'); MUST = C('#e0a63a'); NAVY = C('#34448f'); LILAC = C('#a884dc'); DARK = C('#0b0612'); GHOST = C('#66f0ff'); PINK = C('#f293a8'); COLD = C('#5a6f98'); COLDD = C('#35426a'); VEIL = C('#38c3de'); GRIME = C('#4c3f52'); RIM = C('#1f8ea6'); MUZ = C('#46bdb0'); MUZW = C('#8fdcb8'); LIPU = C('#e6f2d6'); LIPJ = C('#ffb0bf'); MINT = C('#a4f0dc')
    m.alias = {'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_cloth'}
    m.ao = 0.5; m.cool = 0.14; up = 0.40; O = lambda x, y, z: V((x, y, z + up - 0.26 * min(1, max(0, (z - 0.72) / 1.6))))                     # (squat enough to look you in the eye)
    # ---- the line it follows: up out of the hem, over the heel, forward to a short toe
    pts = [O(0.05, 0.10, 0.28), O(-0.05, 0.16, 0.72), O(-0.17, 0.32, 1.30), O(-0.12, 0.50, 1.90), O(0.03, 0.52, 2.40), O(0, 0.28, 2.88), O(0, -0.22, 3.12), O(0, -0.72, 3.10), O(0, -1.08, 2.97), O(0, -1.32, 2.94), O(0, -1.41, 2.93)]
    rr = [1.02, 0.90, 0.74, 0.70, 0.72, 0.80, 0.86, 0.84, 0.68, 0.40, 0.06]
    KN = ((0.760, 54, 0.36, 0.046, 0.42), (0.772, 126, 0.28, 0.042, 0.36))                               # the knuckles: s, angle, height, spread
    LIP = 0.42; wales, rows = 23, 42; BW = chainw([(0.0, 'hem'), (0.08, 'hem'), (0.22, 'cuff'), (0.35, 'body'), (0.46, 'chest'), (0.56, 'neck'), (0.66, 'head')])
    ss = lambda x, a, b_: float(sstep(np.array([x]), a, b_)[0])

    def shape(s, a, x, y):
        k = ss(s, 0.60, 0.70); hb = math.exp(-((s - 0.565) / 0.055) ** 2) * max(0.0, math.sin(a)) ** 1.6     # the heel at the back of the head
        y += 0.24 * hb
        sag = sum(math.exp(-((s - s0) / 0.014) ** 2) * h for s0, h in ((0.262, 0.7), (0.325, 1.0), (0.392, 0.8))) * (0.30 + 0.70 * max(0.0, math.sin(a))); x *= 1 + 0.17 * sag; y *= 1 + 0.17 * sag     # it has slid down in rolls, the way they do
        if y < 0:
            y *= 1 - 0.82 * k
        y -= LIP * ss(s, 0.60, 0.76) * (1 - ss(s, 0.82, 0.965)) * abs(math.cos(a)) ** 3 * (1 - ss(math.sin(a), -0.05, 0.65))                       # jowls: the upper lip hangs, so the mouth shuts along its whole side
        side = abs(math.cos(a)) ** 3 * (1 - ss(math.sin(a), 0.0, 0.75)); y -= 0.17 * math.exp(-((s - 0.690) / 0.095) ** 2) * side                # and hangs lowest at the corners
        x += math.copysign(1, x) * side * (0.075 * math.exp(-((s - 0.578) / 0.013) ** 2) + 0.055 * math.exp(-((s - 0.535) / 0.013) ** 2))          # two soft rolls of cheek behind them
        x *= 1 + 0.12 * k + 0.05 * hb
        for s0, a0, h, ws, wa in KN:
            d = math.remainder(a - rad(a0), math.tau); g = h * math.exp(-((s - s0) / ws) ** 2 - (d / wa) ** 2); x += g * math.cos(a) * 0.7; y += g * math.sin(a)
        return x, y
    at, tot = spine(pts, rr)

    def surf(s, a):                                                                                     # a point of the wool and which way it faces
        def q(s, a):
            c, r, T_ = at(s * tot); X = (V((1, 0, 0)) - T_ * T_.x).normalized(); Y = T_.cross(X); x, y = shape(s, a, r * math.cos(a), r * math.sin(a)); return c + X * x + Y * y
        p = q(s, a); n = (q(s, a + 0.06) - q(s, a - 0.06)).cross(q(s + 0.012, a) - q(s - 0.012, a)).normalized(); c = at(s * tot)[0]
        return p, n if n.dot(p - c) > 0 else -n
    # ---- where the buttons sit: on the front of each knuckle, looking at you
    p0, n0 = surf(0.838, rad(52)); p1, n1 = surf(0.846, rad(130)); d0 = (n0 * 0.40 + V((0.12, -0.95, 0.16))).normalized(); d1 = (n1 * 0.40 + V((-0.18, -0.95, 0.12))).normalized()
    e0 = p0 + d0 * 0.05; e1 = p1 + d1 * 0.04; R0, R1 = 0.47, 0.35
    # ---- skeleton
    m.bone('body', O(0, 0.38, 1.65)); m.bone('cuff', O(0, 0.32, 1.35), 'body'); m.bone('hem', O(0, 0.2, 0.75), 'cuff'); m.bone('chest', O(0, 0.48, 2.2), 'body'); m.bone('neck', O(0, 0.42, 2.64), 'chest'); m.bone('head', O(0, 0.12, 2.96), 'neck'); m.bone('jaw', O(0, 0.02, 2.62), 'head'); m.bone('tongue', O(0, -0.10, 2.36), 'jaw'); m.bone('thing', O(0, -0.30, 2.50), 'head'); m.bone('curl', O(0, -0.95, 2.86), 'head'); m.bone('label', O(0.03, 1.22, 2.30), 'chest')
    m.bone('btnL', e0, 'head'); m.bone('btnR', e1 + V((0, 0, R1 * 0.8)), 'head'); m.bone('brL', e0, 'head'); m.bone('brR', e1, 'head'); m.bone('tag', O(0.40, -0.60, 1.76), 'body')
    pk, pn = surf(0.60, rad(74)); m.bone('peg', pk, 'head')
    SH = {'L': O(0.54, 0.42, 2.34), 'R': O(-0.54, 0.42, 2.26)}; EL = {'L': O(1.34, 0.16, 2.02), 'R': O(-1.28, 0.2, 1.78)}; WR = {'L': O(1.72, -0.52, 2.44), 'R': O(-1.62, -0.42, 1.66)}
    HD = {'L': O(1.64, -1.35, 2.68), 'R': O(-1.52, -1.28, 1.80)}
    for k in 'LR':
        m.bone('arm' + k, SH[k], 'chest'); m.bone('fore' + k, EL[k], 'arm' + k); m.bone('hand' + k, WR[k], 'fore' + k); m.bone('nip' + k, WR[k] + V((0, -0.1, -0.08)), 'hand' + k)
    ctr = O(0, 0.2, 1.22); m.bone('orb', ctr); m.bone('zap', O(0, 0.0, 2.2), 'body')
    TA = [math.tau * i / 4 + 0.6 for i in range(4)]
    for i, a in enumerate(TA):
        m.bone('tn%d' % i, O(0.75 * math.cos(a), 0.12 + 0.75 * math.sin(a), 0.36), 'hem'); m.bone('tm%d' % i, O(1.25 * math.cos(a), 0.12 + 1.25 * math.sin(a), -0.08), 'tn%d' % i); m.bone('tp%d' % i, O(1.75 * math.cos(a), 0.12 + 1.75 * math.sin(a), 0.10), 'tm%d' % i)

    # ---- the sock itself
    rnd = random.Random(4); n_ = 2 * wales
    HOL = [(0.335, 345, 0.020, 8), (0.350, 200, 0.016, 6), (0.445, 70, 0.018, 7), (0.40, 118, 0.014, 6)]                      # what the moths had
    # From the waist down it is a ghost. The wool goes pale, then thin, then it is only the light the stitches were made of; and it runs, the way
    # tights do, in long ladders up into what is still a sock. (deg, how far up, half as wide as that in radians at the foot)
    RUN = [(-58, 0.375, 0.20), (-128, 0.31, 0.17), (2, 0.41, 0.21), (64, 0.27, 0.15), (128, 0.36, 0.19), (186, 0.40, 0.17), (236, 0.27, 0.16)]
    waist = lambda a: 0.168 + 0.018 * math.sin(3 * a + 1) + 0.012 * math.sin(7 * a + 2)

    def gone(s, a):
        if s < waist(a):
            return True
        for d, top, hw in RUN:
            u = (s - 0.15) / (top - 0.15)
            if u < 1 and abs(math.remainder(a - rad(d), math.tau)) < hw * (1 - u) ** 0.45:
                return True
        return False
    NR_K = 2 * rows + 1; GC = [[gone((j + 0.5) / (NR_K - 1), math.tau * (k + 0.5) / n_) for k in range(n_)] for j in range(NR_K - 1)]

    def far_from(kind):                                                                                 # steps from each point of the knitting to the nearest stitch that is (or is not) there
        D = {}; q = []
        for j in range(NR_K):
            for k in range(n_):
                if any(GC[jj][kk % n_] == kind for jj in (j - 1, j) if 0 <= jj < NR_K - 1 for kk in (k - 1, k)):
                    D[(j, k)] = 0; q.append((j, k))
        for j, k in q:
            for jj, kk in ((j + 1, k), (j - 1, k), (j, (k + 1) % n_), (j, (k - 1) % n_)):
                if 0 <= jj < NR_K and (jj, kk) not in D and D[(j, k)] < 14:
                    D[(jj, kk)] = D[(j, k)] + 1; q.append((jj, kk))
        return D
    D_G, D_S = far_from(True), far_from(False); SOUL = C('#b4f5e2'); HAZE = C('#8d86d8')

    def gap(j, k, s, a):
        if GC[j][k]:
            return True
        for hs, ha, rs, ra in HOL:
            if ((s - hs) / rs) ** 2 + (math.remainder(a - rad(ha), math.tau) / rad(ra)) ** 2 < 1:
                return True
        return False

    def paling(j, k, c):                                                                                 # wool that is about to go: lilac, then the colour of the light
        d = D_G.get((j, k), 99); c = mix(c, HAZE, 0.12 * math.exp(-(d / 4.0) ** 2) if d < 14 else 0); c = mix(c, SOUL, 0.94 * math.exp(-d / 0.75) if d < 14 else 0); s, a = j / (NR_K - 1), math.tau * k / n_
        if s > 0.80 and math.sin(a) > 0.1:                                                               # where it has been crying the wool is wet, all the way down to the lip
            p = surf(s, a)[0]
            for e, d_, r, x0_ in ((e0, d0, R0, 0.15), (e0, d0, R0, -0.08), (e1, d1, R1, -0.06)):
                U = (V((0, 0, 1)) - d_ * d_.z).normalized(); q = p - e; x = q.x - x0_; z = q.dot(U) / r
                if z < -0.85:
                    c = mix(c, C('#0f2f5c'), 0.92 * math.exp(-(x / 0.10) ** 2))
        return c

    def worn(s, a):                                                                                     # wool near a hole goes thin and dark
        q = 9.0
        for hs, ha, rs, ra in HOL:
            q = min(q, math.hypot((s - hs) / rs, math.remainder(a - rad(ha), math.tau) / rad(ra)))
        return max(0.0, 1 - abs(q - 1.1) / 0.6)

    def scol(row, s, a):
        sa = math.sin(a); c = ROSE if (row + 1) % 6 < 3 else WOOL
        if s < 0.44:
            c = (MUST if (row + 1) % 12 < 3 else ROSE) if (row + 1) % 6 < 3 else WOOL
        d = math.hypot((s - 0.565) / 0.085, (a - math.pi / 2) / 1.15)
        if d < 1:
            c = TEAL if d < 0.86 else dark(TEAL, 0.6)
        if s > 0.885:
            c = mix(MUZ, MUZW, 0.55 * max(0.0, sa) ** 1.5) if s > 0.905 else dark(TEAL, 0.6)
        if s > 0.64 and -0.24 <= sa < -0.09:                                                            # the lip: whatever stripe comes down the cheek stops here
            return mix(LIPU, MINT, 0.35) if sa < -0.06 else mix(MUZ, LIPU, 0.30)
        if 0.425 < s <= 0.64 and sa < -0.80 or 0.30 < s <= 0.43 and sa < -0.86:
            return DARK                                                                                 # down the throat
        if s > 0.655 and sa < -0.24:                                                                   # the roof of the mouth: a lip, a cold rim, then nothing
            return mix(PINK, ROSED, 0.40) if sa > -0.56 else mix(DARK, RIM, 0.60) if sa > -0.72 else DARK
        c = mix(c, GRIME, 0.42 * max(math.exp(-((s - 0.50) / 0.05) ** 2) * (0.35 + 0.65 * max(0, -sa)), 0.8 * math.exp(-((s - 0.40) / 0.03) ** 2) * 0.6, 0.7 * worn(s, a)))
        return c
    pc = knit(m, pts, rr, wales, rows, scol, BW, relief=0.034, shape=shape, gap=gap, press=((e0, d0, R0, 0.03, 0.62), (e1, d1, R1, 0.03, 0.62)), round_=[(a, rad(b_), c, rad(d)) for a, b_, c, d in HOL], level=True, cell=True, over=paling)
    # the stitches that are gone, still holding their shape: palest where they leave the wool, thinner the further they are from it, and at the foot
    # they let go in uneven scallops that fade to nothing, so there is no hem to be cut
    grid, _ = pc['grid']; v, vc, w, ix = [], [], [], {}; scal = lambda a: 0.018 + 0.026 * abs(math.sin(2.5 * a + 0.6)) ** 1.5 + 0.014 * math.sin(9 * a)
    def soul(j, k):
        if (j, k) not in ix:
            s, a = j / (NR_K - 1), math.tau * k / n_; d = D_S.get((j, k), 15); up_ = 1 if j % 2 and not k % 2 else 0; ix[(j, k)] = len(v); v.append(grid[j * n_ + k].copy()); w.append(BW(s))
            body = 0.97 - 0.50 * (1 - math.exp(-d / 3.2)); al = (body + (0.10 if up_ else -0.10 * (k % 2)) * min(1, d / 2)) * ss(s, scal(a), scal(a) + 0.075); band_ = (j // 2 + 1) % 6 < 3
            vc.append((min(1.0, max(0.0, 0.97 - (0.34 if band_ else 0.12) * min(1, d / 3) - 0.10 * (k % 2) * min(1, d / 2) - 0.16 * (1 - ss(s, 0.02, 0.16)))), max(0.0, min(1.0, al)), 0.0))
        return ix[(j, k)]
    SOULF = [(soul(j, k), soul(j, (k + 1) % n_), soul(j + 1, (k + 1) % n_), soul(j + 1, k)) for j in range(NR_K - 1) for k in range(n_) if GC[j][k]]; SOULP = (v, SOULF, vc, w)
    for i, (d, top, hw) in enumerate(RUN):                                                               # a few threads still cross every ladder
        for q in (0.40, 0.66, 0.86)[: 3 if top > 0.3 else 2]:
            s = 0.15 + (top - 0.15) * q; e_ = hw * (1 - q) ** 0.45 + 0.05; x0_, xm, x1_ = surf(s, rad(d) - e_), surf(s - 0.013, rad(d)), surf(s + 0.004, rad(d) + e_); pc = m.tube([x0_[0] - x0_[1] * 0.01, xm[0] + xm[1] * 0.035, x1_[0] - x1_[1] * 0.01], [0.022, 0.019, 0.022], mix(SOUL, (WOOL, ROSE)[i % 2], 0.35), 'cuff', fuse=None, mat='srfw_cloth', n=3, sub=2); pc['w'] = [BW(s)] * len(pc['v'])
    for i, (hs, ha, rs, ra) in enumerate(HOL):                                                            # what is left round a moth hole: a frayed dark roll of wool with ends hanging out, the light coming round the edge from inside
        big = rs > 0.021; nr = 14 if big else 12; ring = []; hp = lambda q, t, o: (lambda s_: s_[0] + s_[1] * o)(surf(hs + rs * q * math.sin(t), rad(ha + ra * q * math.cos(t))))
        for k in range(nr):
            t = math.tau * (k + 0.25 * math.sin(k * 2.7 + i)) / nr; q = 1.02 + 0.075 * math.sin(k * 1.9 + i * 1.3) + 0.045 * math.sin(k * 4.1 + i); ring.append(hp(q, t, 0.010 + 0.010 * math.sin(k * 2.3)))
        pc = m.rope(ring + ring[:1], [0.027 + 0.007 * math.sin(k * 2.9 + i) for k in range(nr)] + [0.027 + 0.007 * math.sin(i)], mix(GRIME, INK, 0.45), 'cuff', n=4 if big else 3, sub=1); pc['w'] = [BW(hs)] * len(pc['v'])
        for k in range(4 if big else 3):                                                                # loose ends
            t = math.tau * (0.13 + 0.27 * k + 0.07 * math.sin(i * 3 + k)); L = 0.5 + 0.35 * math.sin(k * 2.1 + i); g = V((0, 0, -0.06 - 0.05 * L)); pc = m.tube([hp(1.0, t, 0.015), hp(1.0 - 0.30 * L, t + 0.25, 0.05), hp(1.0 - 0.42 * L, t + 0.35, 0.05) + g], [0.013, 0.011, 0.004], mix((COLD, WOOL, ROSE)[k % 3], GRIME, 0.35), 'cuff', fuse=None, mat='srfw_cloth', n=3, sub=1); pc['w'] = [BW(hs)] * len(pc['v'])
        v, vc = [], []
        for q, o, p_, al in ((0.99, -0.015, 1.0, 0.85), (0.80, -0.045, 0.62, 0.55), (0.45, -0.070, 0.15, 0.0)):
            for k in range(nr):
                t = math.tau * k / nr; v.append(hp(q, t, o)); vc.append((p_, al * (0.75 + 0.25 * math.sin(t * 2 + i)), 0.0))
        raw(m, v, [(j * nr + k, j * nr + (k + 1) % nr, (j + 1) * nr + (k + 1) % nr, (j + 1) * nr + k) for j in range(2) for k in range(nr)], VEIL, 'cuff', 'lamp', 180, vc=vc, w=[BW(hs)] * len(v))
    # lower jaw: longer than the snout and hanging, so the dark in it shows from above too
    jp = [O(0, 0.32, 2.44), O(0, -0.12, 2.40), O(0, -0.66, 2.20), O(0, -1.16, 1.97), O(0, -1.50, 1.97), O(0, -1.62, 2.00)]
    JW = chainw([(0.0, 'neck'), (0.12, 'neck'), (0.34, 'jaw')])

    def jshape(s, a, x, y):                                                                             # at the back its rim climbs the cheek to the upper lip, so the corner is always shut
        y = (-0.30 * y * ss(s, 0.10, 0.4) * (1 - ss(s, 0.80, 0.98)) if math.sin(a) > 0.5 else 0.12 * y) if y > 0 else y * 0.66
        return x * 1.08, y + float(np.interp(s, (0.0, 0.05, 0.13, 0.21, 0.285, 0.36, 0.45, 0.58, 0.72, 0.84, 0.95), (0.32, 0.33, 0.35, 0.30, 0.17, 0.03, -0.05, -0.02, 0.10, 0.12, 0.03))) * ss(math.sin(a), -0.45, 0.05) * (1 - ss(math.sin(a), 0.25, 0.75))

    def jcol(row, s, a):
        sa = math.sin(a)
        if sa > 0.12:
            return mix(LIPJ, ROSED, 0.35) if sa < 0.42 else mix(mix(DARK, RIM, 0.75), MINT, 0.12) if sa < 0.62 else DARK
        c = (MUZ if row > 10 else dark(TEAL, 0.6)) if row > 9 else ROSE if row % 5 < 2 else WOOL
        return mix(mix(c, GRIME, 0.35 * max(0, 1 - s / 0.4)), MINT, 0.42 * ease((-sa - 0.45) / 0.5))                  # its own light comes up from under the chin
    JR = [0.62, 0.74, 0.78, 0.70, 0.42, 0.05]; knit(m, jp, JR, 13, 14, jcol, JW, relief=0.03, shape=jshape, cell=True)
    # the corners of the mouth: a knitted gusset, held by the head along the top and by the jaw along the bottom. It stretches when the mouth
    # is open and folds between the lips when it shuts, so there is never a hole behind them
    jat, jtot = spine(jp, JR)

    def jsurf(s, a):
        c, r, T_ = jat(s * jtot); X = V((1, 0, 0)); Y = T_.cross(X); x, y = jshape(s, a, r * math.cos(a), r * math.sin(a)); return c + X * x + Y * y
    NC, NR_ = 9, 5
    for sx in (1, -1):                                                                                  # the inside of the cheek: dark, and pulled well in behind both lips, so it folds out of sight when they meet
        v, vc, w = [], [], []; aa = lambda d: rad(d) if sx > 0 else math.pi - rad(d)
        for i in range(NC + 1):
            for j in range(NR_ + 1):
                q = j / NR_; bow = math.sin(math.pi * q); t = (i / NC) * (1 - 0.38 * bow); s0 = 0.590 + 0.190 * t; s1 = 0.13 + 0.46 * t; p = surf(s0, aa(-13))[0].lerp(jsurf(s1, aa(16)), q)
                p.x -= sx * (0.080 + 0.13 * bow * (1 - 0.4 * t) - 0.03 * (j % 2) * bow); v.append(p); vc.append(mix(mix(ROSED, PINK, 0.30 * (1 - bow)), DARK, 0.85 * bow ** 0.7 * (1 - 0.5 * ease((i / NC - 0.7) / 0.3)))); d_ = {}
                for k_, x in [(k_, x * (1 - q)) for k_, x in BW(s0).items()] + [(k_, x * q) for k_, x in JW(s1).items()]:
                    d_[k_] = d_.get(k_, 0) + x
                w.append({k_: x for k_, x in d_.items() if x > 0.004})
        g = [(i * (NR_ + 1) + j, i * (NR_ + 1) + j + 1, (i + 1) * (NR_ + 1) + j + 1, (i + 1) * (NR_ + 1) + j) for i in range(NC) for j in range(NR_)]
        raw(m, v + v, g + [tuple(len(v) + x for x in q[::-1]) for q in g], ROSED, 'jaw', 'srfw_cloth', 180, vc=vc * 2, w=w * 2, aok=0.2)

    def bead(fn, s0, s1, mid, col, wf, r=0.054, NS=23, K=6):                                            # a ribbed edge knitted on round a lip: one smooth line, whatever the stripes do. fn(s, side) -> (point, out)
        ln = [fn(s0 + (s1 - s0) * (1 - (1 - i / NS) ** 1.25), 1) + (s0 + (s1 - s0) * i / NS,) for i in range(NS + 1)]; rn = [fn(s0 + (s1 - s0) * (1 - (1 - i / NS) ** 1.25), -1) + (s0 + (s1 - s0) * i / NS,) for i in range(NS + 1)]; ln = ln + mid + rn[::-1]; v, vc, w, f = [], [], [], []
        for i, (p, o, s) in enumerate(ln):
            T_ = (ln[min(i + 1, len(ln) - 1)][0] - ln[max(i - 1, 0)][0]).normalized(); o = (o - T_ * o.dot(T_)).normalized(); B = T_.cross(o); e_ = min(i, len(ln) - 1 - i); rr_ = r * (1.05 if i % 2 else 0.96) * (0.12, 0.45, 0.72, 0.90, 1.0)[min(4, e_)]; p = p - o * r * (0.8, 0.45, 0.18, 0.0, 0.0)[min(4, e_)]          # both ends run out into the wool
            for k in range(K):
                a = math.tau * k / K; v.append(p + o * rr_ * math.cos(a) + B * rr_ * math.sin(a)); vc.append(tuple(min(1, x * (1.08 if i % 2 else 0.86)) for x in col)); w.append(wf(s))
        f = [(i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k) for i in range(len(ln) - 1) for k in range(K)]
        raw(m, v, [q[::-1] for q in f] if (v[8 * K + 1] - v[8 * K]).cross(v[9 * K] - v[8 * K]).dot(v[8 * K] - ln[8][0]) < 0 else f, col, 'head', 'srfw_cloth', 180, vc=vc, w=w, aok=0.2)

    def ulip(s, sd):
        p = surf(s, rad(-10) if sd > 0 else math.pi - rad(-10))[0]; return p, V((p.x, min(0.0, p.y + 0.5), -0.12)).normalized()

    def jlip(s, sd):
        p = jsurf(s, rad(11) if sd > 0 else math.pi - rad(11)); return p, V((sd * 0.7, -0.2, 0.6)).normalized()
    p_ = surf(0.996, rad(-90))[0]; bead(ulip, 0.63, 0.982, [(p_ + V((0, -0.02, 0)), V((0, -1, 0)), 0.99)], LIPU, BW); p_ = jsurf(0.995, rad(90)); bead(jlip, 0.14, 0.985, [(p_ + V((0, -0.02, 0.0)), V((0, -0.6, 0.6)), 0.99)], LIPJ, JW, 0.056)
    for sd in (1, -1):                                                                                  # and one roll of wool carries the upper lip round the corner into the lower one
        (a_, oa), (b_, ob) = ulip(0.665, sd), jlip(0.17, sd); a_ = a_ - oa * 0.035; b_ = b_ - ob * 0.02; v, vc, w = [], [], []; NA = 6; bk = V((sd * 0.03, 0.10 + 0.25 * (a_ - b_).length, 0)); ln = [a_ * (1 - t) ** 2 + ((a_ + b_) * 0.5 + bk) * 2 * t * (1 - t) + b_ * t * t for t in [i / NA for i in range(NA + 1)]]
        for i, p in enumerate(ln):
            t = i / NA; T_ = (ln[min(i + 1, NA)] - ln[max(i - 1, 0)]).normalized(); o = oa.lerp(ob, t); o = (o - T_ * o.dot(T_)).normalized(); B = T_.cross(o); d_ = {}
            for k_, x in [(k_, x * (1 - t)) for k_, x in BW(0.665).items()] + [(k_, x * t) for k_, x in JW(0.17).items()]:
                d_[k_] = d_.get(k_, 0) + x
            for k in range(6):
                a = math.tau * k / 6; v.append(p + (o * math.cos(a) + B * math.sin(a)) * 0.050); vc.append(mix(LIPU, LIPJ, t)); w.append({k_: x for k_, x in d_.items() if x > 0.004})
        g = [(i * 6 + k, i * 6 + (k + 1) % 6, (i + 1) * 6 + (k + 1) % 6, (i + 1) * 6 + k) for i in range(NA) for k in range(6)]
        raw(m, v, g if (v[1] - v[0]).cross(v[6] - v[0]).dot(v[0] - ln[0]) > 0 else [q[::-1] for q in g], LIPU, 'head', 'srfw_cloth', 180, vc=vc, w=w, aok=0.2)
    print('MON corner', [tuple(round(x, 2) for x in q[0]) for q in (ulip(0.605, 1), jlip(0.10, 1), ulip(0.8, 1), jlip(0.5, 1))])
    m.ball(O(0, -0.40, 2.19), (0.52, 0.48, 0.07), DARK, 'jaw', mat='srfw_cloth', sub=1, rot=(23, 0, 0))                 # (and the chest under it stays out of sight)
    m.ball(O(0, -0.02, 2.78), (0.70, 0.38, 0.38), DARK, 'head', mat='srfw_cloth', sub=1)
    PLUM, MAROON = C('#3c1030'), C('#8e2440'); v, f, vc, NU, NV = [], [], [], 8, 12                          # its tongue: a long one, creased, wet along the edge with the cold light
    for j in range(NV + 1):
        t = j / NV; y = -0.06 - 1.20 * t; z = 2.385 - 0.33 * t - 0.22 * t * t + 0.10 * math.sin(math.pi * t) + 0.09 * max(0, t - 0.72) / 0.28; wd = 0.40 * (1 - t ** 5) ** 0.5 * (0.86 + 0.20 * math.sin(math.pi * t)) + 0.004
        for i in range(NU + 1):
            u = 2 * i / NU - 1; k = abs(u); v.append(O(u * wd, y - 0.05 * (1 - u * u) * t, z - 0.10 * k ** 3 - 0.055 * math.exp(-(u / 0.16) ** 2) * (1 - t ** 4))); c = mix(PLUM, MAROON, ease(t * 1.1) * (1 - 0.35 * k)); c = mix(c, DARK, 0.70 * math.exp(-(u / 0.13) ** 2)); vc.append(mix(c, C('#2c0a2c'), 0.85 * ease((k - 0.60) / 0.36) + 0.35 * ease((t - 0.90) / 0.1)))
    f = [(j * (NU + 1) + i, (j + 1) * (NU + 1) + i, (j + 1) * (NU + 1) + i + 1, j * (NU + 1) + i + 1) for j in range(NV) for i in range(NU)]; f = f if (v[NU + 2] - v[0]).cross(v[1] - v[0]).z < 0 else [q[::-1] for q in f]
    if (v[f[44][1]] - v[f[44][0]]).cross(v[f[44][2]] - v[f[44][0]]).z < 0:
        f = [q[::-1] for q in f]
    raw(m, v, f, MAROON, 'tongue', 'gloss', 180, vc=vc, aok=0.25)
    for sx, r in ((0.23, 0.165), (-0.21, 0.130)):                                                        # it has always been in there
        sg = 1 if sx > 0 else -1; c = O(sx, -0.62, 2.51 + 0.03 * (sx > 0)); tl = rad(20 * sg); n = 20
        def ep(q, a, o=0.0):                                                                             # q = 0 the middle, 1 the edge of the eye
            x, z = q * r * 1.22 * math.cos(a), q * r * (0.62 if math.sin(a) > 0 else 0.92) * math.sin(a); return c + V((x * math.cos(tl) - z * math.sin(tl), -r * 0.42 * (1 - q * q) - o, x * math.sin(tl) + z * math.cos(tl)))
        def rings(qs, cols, mat, o):
            vs = [ep(q, math.tau * k / n, o) for q in qs for k in range(n)]; fs = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(len(qs) - 1) for k in range(n)]; fs = fs if (vs[1] - vs[0]).cross(vs[n + 1] - vs[0]).y < 0 else [q[::-1] for q in fs]; raw(m, vs, fs, cols[0], 'thing', mat, 180, vc=[c_ for c_ in cols for _ in range(n)], aok=0.0)
        rings((0.02, 0.45, 0.88), (C('#ffd84a'),) * 3, 'glow', 0.0); rings((0.84, 0.96, 1.10, 1.30), (C('#ffb020'), C('#c86a0c'), C('#5a2408'), DARK), 'gloss', 0.004)
        H_ = r * 0.62; vs = []                                                                          # the pupil: a slit, pointed at both ends
        for k in range(9):
            q = 2 * k / 8 - 1; x = r * 0.17 * (1 - q * q) ** 1.1 + 0.0015; z = q * H_ - r * 0.09; vs += [c + V(((x * e_) * math.cos(tl * 0.5) - z * math.sin(tl * 0.5), -r * 0.42 * (1 - (q * 0.75) ** 2) - (0.022 if e_ == 0 else 0.010), z)) for e_ in (-1, 0, 1)]
        raw(m, vs, [(k * 3 + e_, k * 3 + e_ + 1, k * 3 + e_ + 4, k * 3 + e_ + 3) for k in range(8) for e_ in (0, 1)], DARK, 'thing', 'gloss', 180, aok=0.0)
    # somebody sewed the mouth shut once
    for i, (a, L) in enumerate(((-158, 0.20), (-122, 0.30), (-64, 0.17), (-24, 0.25))):                    # the ends of the thread still hang there, curled up
        p, n = surf(0.925, rad(a)); q = surf(0.905, rad(a + (28 if a > -90 else -28)))[0]; cw = 1 if i % 2 else -1; p1 = p + V((0, -0.03, -L * 0.55)); m.rope([q + V((0, -0.03, 0)), p + n * 0.01 + V((0, -0.03, 0)), p1] + [p1 + V((cw * (0.05 - 0.05 * math.cos(k * 1.15)) * (1 - k * 0.09), 0.02 * math.sin(k), -0.05 * math.sin(k * 1.15) * (1 - k * 0.09) - 0.008 * k)) for k in (1, 2, 3, 4, 5)], [0.013] * 6 + [0.010, 0.004], (PINK, WOOL)[i % 2], 'curl', n=3, sub=2)

    # ---- the buttons: a coat's and a cardigan's
    button(m, e0, d0, R0, C('#ffcf3c'), 'btnL', 4, GHOST, rim=C('#c97f18')); button(m, e1, d1, R1, C('#3f66e0'), 'btnR', 2, GHOST, rim=C('#9fc0ff'), up=(0.5, 0, 1))
    for e, d, r, bn, angs in ((e0, d0, R0, 'btnL', (-28, 205, 262)), (e1, d1, R1, 'btnR', (-60, 178, 235))):          # three loops of thread over the rim of each: they are what holds it, and they stretch when it jumps
        F = _frame(d, (0, 0, 1))
        for ag in angs:
            u_ = F @ V((math.cos(rad(ag)), math.sin(rad(ag)), 0)); pc = m.tube([e + u_ * r * 0.25 + d * r * 0.10, e + u_ * r * 0.62 + d * r * 0.24, e + u_ * r * 1.03 + d * r * 0.25, e + u_ * r * 1.24 + d * 0.08, e + u_ * r * 1.30 - d * 0.14], [0.017, 0.019, 0.019, 0.019, 0.017], WOOL, bn, fuse=None, mat='srfw_cloth', n=4, sub=1)
            pc['w'] = [(lambda k: {bn: 1.0} if k > 0.99 else {'head': 1.0} if k < 0.01 else {bn: k, 'head': 1 - k})(1 - ss((v - e).length / r, 1.06, 1.24)) for v in pc['v']]
    LID, LIDD, BROW = C('#dccdf6'), C('#a48fd8'), C('#5a3f98')
    for sx, e, d, r, bn in ((1, e0, d0, R0, 'brL'), (-1, e1, d1, R1, 'brR')):                               # a knitted lid pulled down over the top of each button, high at the nose and low outside, and the brow sewn along its edge
        U = (V((0, 0, 1)) - d * d.z).normalized(); X = (V((sx, 0, 0)) - d * d.x * sx - U * U.x * sx).normalized(); tl = rad(27); XX = X * math.cos(tl) - U * math.sin(tl); UU = U * math.cos(tl) + X * math.sin(tl); t_ = r * 0.24
        q = lambda x, z, o: e + XX * x * r + UU * z * r + d * o; NL = 10; hc, wa = 0.50, rad(66); v, vc = [], []
        for j in range(5):
            for i in range(NL + 1):
                u = 2 * i / NL - 1; a = u * wa; ch = (math.sin(wa) * 1.03 * u, hc + 0.05 * (1 - u * u)); ar = lambda k: (math.sin(a) * k, math.cos(a) * k); bg = 1 - u * u
                x, z = ch if j == 0 else (ch[0] * 0.5 + ar(1.02)[0] * 0.5, ch[1] * 0.5 + ar(1.02)[1] * 0.5) if j == 1 else ar((1.05, 1.17, 1.24)[j - 2]); o = (t_ * (0.75 + 0.25 * bg) + 0.03, t_ + 0.045 + 0.05 * bg, t_ * 0.8 + 0.03, t_ * 0.1, -0.12)[j]
                v.append(q(x, z, o + (0.012 if i % 2 else -0.008) * (j < 4))); vc.append(tuple(c * (1.06 if i % 2 else 0.80) for c in mix(LID, LIDD, (0.75, 0.25, 0.0, 0.30, 0.9)[j])))
        g = [(j * (NL + 1) + i, j * (NL + 1) + i + 1, (j + 1) * (NL + 1) + i + 1, (j + 1) * (NL + 1) + i) for j in range(4) for i in range(NL)]
        i = NL // 2; raw(m, v, g if (v[i + 1] - v[i]).cross(v[i + NL + 1] - v[i]).dot(d) > 0 else [f_[::-1] for f_ in g], LID, bn, 'srfw_cloth', 180, vc=vc, aok=0.3)
        m.rope([q(-1.22, hc + 0.10, 0.02), q(-0.80, hc + 0.12, t_ + 0.03), q(-0.1, hc + 0.05, t_ + 0.06), q(0.62, hc - 0.02, t_ + 0.05), q(1.10, hc - 0.10, 0.04), q(1.36, hc - 0.26, -0.05)], [0.035, 0.060, 0.066, 0.060, 0.045, 0.02], BROW, bn, n=6, sub=2)
    lo = lambda e, d, r, x: e - (V((0, 0, 1)) - d * d.z).normalized() * r * 0.90 + V((x, 0, 0)) + d * 0.05
    TR = []                                                                                             # tears: they gather under a button, slide, and let go when it sobs
    for i, (p, L, z_) in enumerate(((lo(e0, d0, R0, 0.15), 0.34, 1.0), (lo(e0, d0, R0, -0.08), 0.20, 0.68), (lo(e1, d1, R1, -0.06), 0.28, 1.0))):
        q = p + V((0.02 * (1 - i), -0.07, -L)); m.bone('tr%d' % i, q, 'head'); TR.append(('tr%d' % i, L)); pr = [(0, -0.100), (0.040, -0.091), (0.066, -0.062), (0.076, -0.022), (0.068, 0.020), (0.047, 0.062), (0.026, 0.105), (0.010, 0.142), (0, 0.165)]
        pc = m.lathe([(a * z_, b_ * z_) for a, b_ in pr], VEIL, 'tr%d' % i, base=q, n=14, mat='lamp', thr=180)                  # painted: deep blue round the edge and up the neck, pale where the light gathers at the bottom
        pc['vc'] = [(min(1, max(0.0, 0.52 * max(0.0, -(v - q).y / (0.076 * z_)) ** 0.8 + 0.55 * ease((-0.012 * z_ - (v - q).z) / (0.075 * z_)) * max(0.0, 0.25 - (v - q).y / (0.076 * z_)))), 0.96 - 0.25 * ease(((v - q).z / z_ - 0.05) / 0.11), 0.5) for v in pc['v']]
        rz_ = lambda z: float(np.interp(z, [b_ for _, b_ in pr], [a for a, _ in pr])); hp_ = lambda x, z: q + V((x, -math.sqrt(max(0, rz_(z) ** 2 - x * x)) - 0.004, z)) * z_; hl = [hp_(-0.024, 0.012)] + [hp_(-0.024 + 0.012 * math.cos(math.tau * k / 8) + 0.007 * math.sin(math.tau * k / 8), 0.012 + 0.026 * math.sin(math.tau * k / 8)) for k in range(8)]
        raw(m, hl, [(0, 1 + k, 1 + (k + 1) % 8) for k in range(8)], VEIL, 'tr%d' % i, 'lamp', 180, vc=[(1.0, 1.0, 1.0)] + [(1.0, 0.75, 1.0)] * 8)
        pc = m.tube([p, p.lerp(q, 0.5) + V((0, -0.025, 0)), q + V((0, 0, 0.05))], [0.009, 0.012, 0.015], VEIL, 'head', fuse=None, mat='lamp', n=6, sub=2); pc['vc'] = [(0.35, 0.10 + 0.45 * min(1, (p - v).length / L), 0.5) for v in pc['v']]
    # a peg nobody took off
    peg(m, pk + pn * 0.30, (-34, 10, 20), 1.05, 'peg')

    # ---- washing line, pegs and the claim tag
    ring = [O(0.83 * math.cos(a), 0.44 + 0.83 * math.sin(a), 2.50 + 0.20 * math.sin(a)) for a in [rad(-24 + 19 * i) for i in range(13)]]
    m.rope(ring, 0.040, C('#d8ccaa'), 'chest', n=5, sub=1)
    for a, r in ((-20, 6), (22, -12), (70, 8), (152, 9), (200, -8)):
        p = O(0.86 * math.cos(rad(a)), 0.44 + 0.86 * math.sin(rad(a)), 2.42 + 0.20 * math.sin(rad(a))); peg(m, p + V((0, 0, 0.02)), (0, r, a + 90), 0.52, 'chest', C('#e8bd78') if r > 0 else C('#7fd0c0'))
    bigtag(m, m.bones['tag'][0], 'tag', (0.34, -1, 0.16), 0.66, 0.84, [('LOST', 0.18, 0.06, RED), ('1 OF 2', 0.12, -0.21, INK)], string=0.16)
    # darned, once, in what was to hand
    m.sheet(lambda u, v: O(-0.62 + 0.02 * math.sin(v * 6), 0, 0) + V((-0.13 - 0.05 * math.sin(math.pi * u), 0.12 + 0.44 * u, 1.62 + 0.42 * v)), 5, 5, 0.03, NAVY, 'body', mat='srfw_cloth', vc=lambda u, v: NAVY if int(u * 5) % 2 == int(v * 5) % 2 else LILAC)
    # the back of it: a darn the size of a tea tray, in the wrong wool, by somebody in a hurry
    PT = lambda u, v, o=0.0: (lambda q: q[0] + q[1] * o)(surf(0.330 + 0.150 * (v - 0.5) + 0.030 * (u - 0.5), rad(94 + 74 * (u - 0.5) - 14 * (v - 0.5)))); NP = 8; v, vc, w = [], [], []; LIME = C('#d9792e'); LIMED = C('#8a3f1c')
    for o in (0, 1):
        for j in range(NP + 1):
            for i in range(NP + 1):
                e_ = max(abs(i / NP - 0.5), abs(j / NP - 0.5)) * 2; u = i / NP + 0.020 * math.sin(j * 2.3) * (e_ > 0.99); vv = j / NP + 0.025 * math.sin(i * 1.9 + 1) * (e_ > 0.99); v.append(PT(u, vv, -0.02 if o else 0.050 + 0.034 * (1 - e_ ** 4) + (0.009 if (i + j) % 2 else -0.007) * (e_ < 0.99))); w.append(BW(0.330 + 0.150 * (vv - 0.5)))
                vc.append(dark(LIMED, 0.6) if o else tuple(min(1, x * (1.10 if (i + j) % 2 else 0.80)) for x in (LIMED if e_ > 0.99 else MUST if (i + j) % 2 else LIME)))
    n1 = NP + 1; g = [(j * n1 + i, j * n1 + i + 1, (j + 1) * n1 + i + 1, (j + 1) * n1 + i) for j in range(NP) for i in range(NP)]; q0 = g[NP * 3 + 3]; ed = [(i, i + 1) for i in range(NP)] + [(NP + n1 * j, NP + n1 * (j + 1)) for j in range(NP)] + [(NP * n1 + i + 1, NP * n1 + i) for i in range(NP)] + [(n1 * (j + 1), n1 * j) for j in range(NP)]
    g += [(b_, a, a + n1 * n1, b_ + n1 * n1) for a, b_ in ed]
    if (v[q0[1]] - v[q0[0]]).cross(v[q0[3]] - v[q0[0]]).y < 0:
        g = [q[::-1] for q in g]
    raw(m, v, g, LIME, 'body', 'srfw_cloth', 60, vc=vc, w=w)
    for k in range(13):                                                                                 # big crossed stitches, no two the same
        t = (k + 0.4) / 13 * 4; sd = int(t); t -= sd; u, vv = ((t, 0.0), (1.0, t), (1 - t, 1.0), (0.0, 1 - t))[sd]; o = (V((0, -1, 0)), V((1, 0, 0)), V((0, 1, 0)), V((-1, 0, 0)))[sd]; al = V((o.y, -o.x, 0)); h_ = 0.085 + 0.025 * math.sin(k * 2.7)
        for s_ in (1, -1):
            a, b_ = (PT(u + o.x * d_ * h_ + al.x * s_ * d_ * 0.065, vv + o.y * d_ * h_ + al.y * s_ * d_ * 0.065, 0.074 if d_ < 0 else 0.030) for d_ in (-1, 1)); pc = m.rope([a, b_], 0.024, CREAM, 'body', n=3, sub=1); pc['w'] = [BW(0.330 + 0.150 * (vv - 0.5))] * len(pc['v'])
    # and the label, still sewn into the heel seam
    LP, LN = surf(0.478, rad(99)); LN = V((LN.x * 0.5, LN.y, 0)).normalized(); LX = V((-LN.y, LN.x, 0)) * -1; LF = lambda x, d_, o=0.0: LP + LX * x + LN * (0.03 + 0.34 * math.sin(min(1.57, d_ * 2.6)) * 0.8 + o * 0.9) + V((0, 0, 0.05 - 0.90 * d_ + 0.55 * d_ * d_ * 0.3 + 0.35 * x * d_ + o * 0.45)); m.bones['label'] = (LP.copy(), 'chest')
    m.sheet(lambda u, v: LF((u - 0.5) * 0.52, 0.66 * v + 0.012 * math.sin(u * 9) * (v > 0.9)), 3, 7, 0.022, C('#f8f4ea'), 'label', mat='srfw_cloth', vc=lambda u, v: C('#cfc6d8') if v < 0.12 else C('#fbf8f0'))
    sg = 1 if LX.x < 0 else -1                                                                          # (read from behind, so left is on the other side)
    for s_, z, h_, c in (('WASH', 0.23, 0.105, INK), ('IN', 0.37, 0.085, INK), ('PAIRS', 0.525, 0.103, RED)):
        words(m, lambda x, y, o, z=z: LF(sg * x, z - y, o + 0.006), s_, h_, c, 'label', lift=0.010)
    # ---- unravelling. Inside it, the far wall of the light; higher up nothing but dark (see spectral: (hue, how solid, palette))
    N = 12; S_ = [0.0, 0.05, 0.11, 0.18, 0.26]; v, vc, w = [], [], []
    for j, s in enumerate(S_):
        c, r, T_ = at(s * tot); Y = T_.cross(V((1, 0, 0)))
        for i in range(N):
            a = math.tau * i / N; v.append(c + V((1, 0, 0)) * r * 0.84 * math.cos(a) + Y * r * 0.84 * math.sin(a)); k = 0.5 + 0.5 * math.sin(a * 5 + s * 11) * math.sin(a * 2 + 1); vc.append(((0.62, 0.52, 0.42, 0.30, 0.16)[j] * (0.70 + 0.45 * k), (0.0, 0.42, 0.62, 0.70, 0.80)[j] * (0.66 + 0.34 * k), 0.0)); w.append(BW(s))
    raw(m, v, [(j * N + i, (j + 1) * N + i, (j + 1) * N + (i + 1) % N, j * N + (i + 1) % N) for j in range(len(S_) - 1) for i in range(N)], VEIL, 'hem', 'lamp', 180, vc=vc, w=w)
    raw(m, SOULP[0], SOULP[1], VEIL, 'hem', 'lamp', 180, vc=SOULP[2], w=SOULP[3])
    v, w, vc = [], [], []                                                                               # behind it, dark: nobody is home
    for s in (0.23, 0.31, 0.40, 0.49, 0.58):
        c, r, T_ = at(s * tot); Y = T_.cross(V((1, 0, 0)))
        for i in range(14):
            a = math.tau * i / 14; v.append(c + V((1, 0, 0)) * r * 0.80 * math.cos(a) + Y * r * 0.80 * math.sin(a)); w.append(BW(s)); vc.append(mix(C('#2f6f92'), DARK, ss(s, 0.22, 0.42)))
    raw(m, v, [(j * 14 + i, j * 14 + (i + 1) % 14, (j + 1) * 14 + (i + 1) % 14, (j + 1) * 14 + i) for j in range(4) for i in range(14)], DARK, 'body', 'srfw_cloth', 180, w=w, vc=vc, aok=0.0)
    # the light of it: skin-tight where there is still wool, standing off and tearing into tongues toward the foot. Turned inside out, so it only shows past the edge of the body
    for off_, al, NA, ph in ((0.035, 0.50, 14, 0.0), (0.11, 0.26, 11, 1.7)):
        v, vc, w = [], [], []; SA = (0.02, 0.07, 0.13, 0.20, 0.27)
        for s in SA:
            for i in range(NA):
                a = math.tau * i / NA; tg_ = 0.5 + 0.5 * math.sin(3 * a + ph) * math.sin(5 * a + 1 + ph); p, n = surf(s, a + 0.5 * (0.27 - s) * math.sin(2 * a + ph)); v.append(p + n * (0.012 + off_ * (1 - s / 0.27) * (0.5 + tg_))); w.append(BW(s)); vc.append((0.80 - 0.9 * s, al * ss(s, 0.02, 0.09) * (1 - ss(s, 0.09 + 0.05 * tg_, 0.17 + 0.09 * tg_)) * (0.25 + 0.75 * tg_), 0.0))
        raw(m, v, [(j * NA + i, (j + 1) * NA + i, (j + 1) * NA + (i + 1) % NA, j * NA + (i + 1) % NA) for j in range(len(SA) - 1) for i in range(NA)], VEIL, 'body', 'lamp', 180, vc=vc, w=w)

    def tailw(p):                                                                                        # which tail bones carry a point below the hem
        a = math.atan2(p.y - 0.15, p.x); ws = [max(0.0, math.cos(math.remainder(a - q, math.tau))) ** 2 for q in TA]; t = sum(ws) or 1; z = p.z - up; k0 = ss(z, 0.10, 0.34); k1 = (1 - k0) * ss(z, -0.36, 0.0); k2 = 1 - k0 - k1; o = {'hem': k0} if k0 > 0.01 else {}
        for i, x in enumerate(ws):
            if x / t > 0.05:
                o['tn%d' % i] = k1 * x / t; o['tm%d' % i] = k2 * x / t
        q = sum(o.values()); return {k: x / q for k, x in o.items() if x > 0.004}
    # the rest of the sock, which is not there: long wisps that pour off the foot of it, spread over the floor past the edge of the head and curl up at the
    # ends. The longest go behind and come along late. (angle, how far, half width, how high the end curls, which way it bends)
    WISP = [(-90, 0.60, 0.26, 0.10, 0.3), (-46, 0.95, 0.24, 0.42, 0.6), (-138, 0.72, 0.26, 0.30, -0.6), (-8, 1.30, 0.26, 0.92, 0.55), (186, 1.05, 0.28, 0.62, -0.6), (30, 0.85, 0.30, 0.35, 0.45), (150, 1.34, 0.28, 0.96, -0.4), (66, 1.42, 0.30, 0.50, -0.3), (104, 0.95, 0.30, 0.30, 0.5), (126, 1.62, 0.24, 0.80, 0.25)]
    for i, (deg, L, hw, cu, bd) in enumerate(WISP):
        a0 = rad(deg); v, vc, w = [], [], []; NU, NV = 2, 10
        near_ = sorted(((max(0.0, math.cos(math.remainder(a0 - q, math.tau))) ** 2, k) for k, q in enumerate(TA)), reverse=True)[:2]; tot_ = near_[0][0] + near_[1][0]
        for j in range(NV + 1):
            t = j / NV; a1 = a0 + bd * t * t; r = 0.84 + L * t ** 1.15; ct = V((r * math.cos(a1), 0.11 + r * math.sin(a1), 0.44 - 0.60 * math.sin(min(1.0, t / 0.42) * math.pi / 2) + cu * ease((t - 0.42) / 0.58) + 0.05 * math.sin(t * 9 + i) * t)); tw = 1.0 * t; sd = V((-math.sin(a1), math.cos(a1), 0)) * math.cos(tw) + V((0, 0, 1)) * math.sin(tw); wd = hw * 1.25 * (1 - t) ** 1.05 * (1 + 0.35 * math.sin(math.pi * min(1, t * 1.8))) + 0.002
            for u_ in range(NU + 1):
                u = 2 * u_ / NU - 1; p = ct + sd * u * wd + V((math.cos(a1), math.sin(a1), 0.6)) * 0.07 * (1 - u * u) * math.sin(t * 7 + i); v.append(O(*p)); k0 = 1 - ss(t, 0.04, 0.24); k2 = ss(t, 0.34, 0.62); k3 = ss(t, 0.62, 0.92); d_ = {'hem': k0}
                for x, k in near_:
                    x /= tot_; d_['tn%d' % k] = (1 - k0) * (1 - k2) * x; d_['tm%d' % k] = k2 * (1 - k3) * x; d_['tp%d' % k] = k3 * x
                d_ = {k: x for k, x in d_.items() if x > 0.01}; q = sum(d_.values()); w.append({k: x / q for k, x in d_.items()})
                al = 0.96 * min(1, 0.25 + t * 5) * (1 - ss(t, 0.35, 1.0)) ** 0.7 * (1 - abs(u) * min(1, 0.45 + t * 3)); vc.append((max(0.0, min(1.0, 1.0 - 1.05 * ss(t, 0.08, 0.85) - 0.12 * abs(u))), al, 0.0))
        g = [(j * (NU + 1) + k, j * (NU + 1) + k + 1, (j + 1) * (NU + 1) + k + 1, (j + 1) * (NU + 1) + k) for j in range(NV) for k in range(NU)]
        raw(m, v + v, g + [tuple(len(v) + q for q in f_[::-1]) for f_ in g], VEIL, 'hem', 'lamp', 180, vc=vc * 2, w=w * 2)
    # and the wool that is still leaving: loops that have slipped off the needle, in four lengths, and here and there an end
    for i in range(9):
        a = math.tau * i / 9 + 0.35 + 0.12 * math.sin(i * 2.3); L = (0.42, 0.24, 0.55, 0.32)[i % 4]; wd = 0.10 + 0.03 * (i % 3); s0 = waist(a) + 0.012; x0_, x1_ = surf(s0, a - wd), surf(s0 + 0.006, a + wd); x2_ = surf(max(0.0, s0 - L * 0.17), a + 0.03); dn = V((0.02 * math.sin(i * 3), 0, -L)); mid = x0_[0].lerp(x1_[0], 0.5); lo_ = V((x2_[0].x, x2_[0].y, mid.z)) + dn + x2_[1] * 0.07; col_ = mix((WOOL, ROSE, MUST, TEAL)[i % 4], SOUL, 0.42)
        q = [x0_[0] - x0_[1] * 0.01, x0_[0].lerp(lo_, 0.45) + x0_[1] * 0.07, lo_] + ([x1_[0].lerp(lo_, 0.45) + x1_[1] * 0.07, x1_[0] - x1_[1] * 0.01] if i % 3 != 2 else [lo_ + V((0.05, 0, -0.10)) + x2_[1] * 0.05])
        pc = m.tube(q, [0.034, 0.032, 0.032] + ([0.032, 0.034] if i % 3 != 2 else [0.010]), col_, 'hem', fuse=None, mat='srfw_cloth', n=4, sub=2); pc['w'] = [BW(s0)] * len(pc['v'])

    # ---- its hands are smaller socks with opinions
    def hand(k, c1, c2, toe, kind):
        sh, el, wr, hd = SH[k], EL[k], WR[k], HD[k]; sx = 1 if k == 'L' else -1; nm = lambda s: s + k; d = (hd - wr).normalized()
        W = chainw([(0.0, 'chest'), (0.10, 'arm' + k), (0.30, 'arm' + k), (0.42, 'fore' + k), (0.60, 'fore' + k), (0.70, 'hand' + k)])

        def col(row, s, a):
            if row > 11 or (row in (6, 7) and math.sin(a) < 0):
                return toe
            if s > 0.70 and math.sin(a) < -0.2:
                return DARK
            if kind == 'argyle':
                return c2 if row % 3 == 0 else c1
            return c1 if row % 2 else c2

        def shp(s, a, x, y):
            q = sstep(np.array([s]), 0.64, 0.74)[0]; return x * (1 + 0.15 * q), y * (1 - 0.75 * q) if y < 0 else y
        x0 = (0, 1, 0) if abs((el - sh).normalized().y) < 0.9 else (1, 0, 0)
        # start side: chosen so that the back of the hand ends up on top
        T0 = (el - sh).normalized(); X = V((1, 0, 0)); path = [sh, sh.lerp(el, 0.55) + V((0, 0.03, 0.05)), el, el.lerp(wr, 0.6) + V((0, 0.02, -0.02)), wr, wr.lerp(hd, 0.45), wr.lerp(hd, 0.85), hd]
        T = d; want = (V((1, 0, 0)) - T * T.x).normalized(); fr = _resample(path, 0.02); tn = [(b_ - a).normalized() for a, b_ in zip(fr, fr[1:])]; X = want
        for t in reversed(tn):
            X = (X - t * X.dot(t)).normalized()
        knit(m, path, [0.20, 0.17, 0.19, 0.18, 0.24, 0.31, 0.25, 0.03], 12, 14, col, W, relief=0.016, shape=shp, x0=X, vee=0.17, crowd=1.12)
        s_ = want; u_ = T.cross(s_); u_ = u_ if u_.z > 0 else -u_
        j0 = wr + d * 0.02 - u_ * 0.10; j1 = j0 + d * 0.62 - u_ * 0.22
        knit(m, [j0, j0.lerp(j1, 0.4), j0.lerp(j1, 0.8), j1], [0.22, 0.25, 0.20, 0.03], 10, 5, lambda row, s, a: DARK if math.sin(a) > 0.2 else toe if row > 2 else c1 if row % 2 else c2, lambda s: {'nip' + k: 1.0}, relief=0.013, vee=0.17, crowd=1.3, x0=want, shape=lambda s, a, x, y: (x * 1.1, y * (0.2 if y > 0 else 0.75)))
        e = wr + d * 0.40 + u_ * 0.30
        if kind == 'argyle':                                                          # the cross one, one eye left
            button(m, e + s_ * 0.02, d * 0.8 + u_ * 0.6, 0.15, C('#ff7a3c'), 'hand' + k, 2, GHOST, up=s_ + u_); m.rope([e + s_ * -0.16 + u_ * 0.18, e + u_ * 0.12 + d * 0.06, e + s_ * 0.18 + u_ * 0.2], 0.03, INK, 'hand' + k, n=4)
        else:
            for q, r, c in ((0.13, 0.125, C('#ff5a7a')), (-0.13, 0.095, C('#f2f2f6'))):
                button(m, e + s_ * q, d * 0.8 + u_ * 0.6, r, c, 'hand' + k, 2, GHOST, up=s_ * 0.3 + u_)
            m.rope([e + s_ * -0.24 + u_ * 0.10, e + s_ * -0.1 + u_ * 0.19], 0.025, INK, 'hand' + k, n=4); m.rope([e + s_ * 0.1 + u_ * 0.22, e + s_ * 0.28 + u_ * 0.12], 0.025, INK, 'hand' + k, n=4)
    hand('L', NAVY, MUST, C('#e8743c'), 'stripe'); hand('R', C('#3a8f56'), C('#e2d3a0'), ROSE, 'argyle')

    # ---- the other singles
    ST = [(LILAC, WOOL, TEAL), (C('#46a86a'), C('#f7e08a'), ROSE), (C('#ff7a3c'), WOOL, NAVY), (NAVY, C('#8fd0ff'), MUST), (PINK, C('#c83a5a'), WOOL), (C('#e6e2ee'), C('#8a86a0'), C('#e84040'))]
    STZ = (1.50, 2.75, 1.05, 2.30, 1.25, 2.95)

    def place(i, turn):
        """Where stray i is when the ring has made that much of a turn, and the angle it is at (0 = in front). They keep out of the way of the
        face: they hurry past the front, low and wide, at the height of the hem, and dawdle at the sides and behind, each at its own height."""
        ph = math.tau * ((i + 0.5) / 6 + turn); th = ph + 0.5 * math.sin(ph); f = 1 - ss(abs(math.remainder(th, math.tau)), rad(52), rad(100)); r = 2.05 * (1 + 0.30 * f)
        return V((r * math.sin(th), 0.2 - 0.95 * r * math.cos(th), STZ[i] * (1 - f) + 0.72 * f)), th
    for i, (c1, c2, toe) in enumerate(ST):
        c, a = place(i, 0.0); a -= math.pi / 2; m.bone('o%d' % i, c, 'orb'); tg = V((-math.sin(a), math.cos(a), 0)); s = (1.0, 0.8, 1.1, 0.85, 1.0, 0.9)[i]; tilt = Matrix.Rotation(rad((14, -22, 30, -10, 40, -30)[i]), 3, V((math.cos(a), math.sin(a), 0)))
        q = lambda f_, z: c + tilt @ (tg * f_ + V((0, 0, z))) * s
        knit(m, [q(-0.08, 0.50), q(-0.05, 0.22), q(-0.02, -0.06), q(0.11, -0.27), q(0.31, -0.33), q(0.45, -0.34), q(0.505, -0.34)], [0.17, 0.145, 0.15, 0.17, 0.162, 0.105, 0.015], 7, 6, lambda row, s_, a_, c1=c1, c2=c2, toe=toe: toe if row > 4 or row < 1 or (row == 3 and math.sin(a_) * 1 < -0.2) else (c1 if row % 2 else c2), lambda s_, i=i: {'o%d' % i: 1.0}, relief=0.010 * s, open0=DARK, vee=0.17, crowd=1.35)
        v, vc = [], []; K_ = 8; e1_ = tg; e2_ = V((math.cos(a), math.sin(a), 0))
        for h_, r_, p_, al in ((-0.05, 0.176, 0.95, 0.0), (0.005, 0.180, 1.0, 0.95), (0.07, 0.150, 0.80, 0.50), (0.24, 0.07, 0.45, 0.0)):
            for k in range(K_):
                an = math.tau * k / K_; v.append(q(-0.08, 0.50 + h_ + 0.03 * math.sin(3 * an + i) * (h_ > 0.05)) + tilt @ (e1_ * math.cos(an) + e2_ * math.sin(an)) * r_ * s); vc.append((p_, al, 0.0))
        g = [(j * K_ + k, j * K_ + (k + 1) % K_, (j + 1) * K_ + (k + 1) % K_, (j + 1) * K_ + k) for j in range(3) for k in range(K_)]; raw(m, v + v, g + [tuple(len(v) + x for x in f_[::-1]) for f_ in g], VEIL, 'o%d' % i, 'lamp', 180, vc=vc * 2)
        m.tube([q(-0.08, 0.5), q(-0.18, 0.62), q(-0.32, 0.60), q(-0.36, 0.50), q(-0.28, 0.47)], [0.016, 0.015, 0.013, 0.010, 0.004], c1, 'o%d' % i, fuse=None, mat='srfw_cloth', n=4, sub=2)
    # static: only there while it crackles
    for i, (p, q) in enumerate((((0.8, -0.2, 1.3), (1.7, -0.6, 2.0)), ((-0.8, 0.0, 1.1), (-1.7, -0.5, 1.6)), ((0.7, -0.7, 0.7), (0.8, -0.5, 1.8)), ((0.7, 0.9, 2.0), (0.5, 0.9, 3.1)), ((-0.8, 0.6, 2.4), (-1.0, -0.4, 3.3)), ((0.9, -0.9, 3.1), (1.2, -0.4, 2.3)))):
        bolt(m, O(*p), O(*q), 0.026, GHOST, 'zap', seed=i + 3, amp=0.15)

    _scale(m, 0.87); _tally(m); m.post = lambda path: spectral(path, 'lamp_', [[C('#2a1c86'), C('#12707f'), C('#a8f5dd')], [C('#1746b0'), C('#3fa9e6'), C('#d6faff')], [WHITE, C('#ffffff')]])
    # ---- motion
    TINY = 0.001; OFF = {'zap': P(s=TINY)}

    def wave(t, amp, f=1, side=3.0):
        return {b_: R(amp * sn(t * f, -0.13 * i), side * sn(t * f, 0.25 - 0.13 * i), 0) for i, b_ in enumerate(('chest', 'neck', 'head'))} | {'cuff': R(-amp * 1.2 * sn(t * f, 0.1), -side * sn(t * f, 0.35), 0), 'hem': R(-amp * 1.8 * sn(t * f, 0.0), -side * 1.5 * sn(t * f, 0.25), 0)}

    def loose(t, f=2, a=9, back=0):                          # back: how far the tails stream behind
        return {'tn%d' % i: R(a * sn(t * f, 0.21 * i) + back, a * sn(t * f, 0.21 * i + 0.3), 0) for i in range(4)} | {'tm%d' % i: R(a * 1.7 * sn(t * f, 0.21 * i - 0.17) + back * 0.8, a * 1.6 * sn(t * f, 0.21 * i + 0.13), 0) for i in range(4)} | {'tp%d' % i: R(a * 2.0 * sn(t * f, 0.21 * i - 0.36) + back * 0.5, a * 2.2 * sn(t * f, 0.21 * i - 0.05), a * 1.2 * sn(t * f, 0.21 * i)) for i in range(4)} | {'tag': R(4 * sn(t * f, 0.2) - back * 0.3, 6 * sn(t * f, 0.05), 0), 'btnR': R(-3 - 3 * sn(t * f, 0.3), 9 * sn(t * f, 0.1), 0), 'peg': R(3 * sn(t * f, 0.4), 0, 0), 'label': R(7 * sn(t * f, 0.3) - 4, 0, 3 * sn(t * f, 0.1))}

    def strays(t, f=2, turn=1, a=16):
        o = {}
        for i in range(6):
            (p0_, a0_), (p_, a_) = place(i, 0.0), place(i, turn * t); d = (p_ - p0_) * 0.87; o['o%d' % i] = T(d.x, d.y, d.z + 0.08 * sn(t * f, i * 0.37), a * sn(t * f, i * 0.31), a * 0.7 * sn(t * f, i * 0.17 + 0.2), math.degrees(a_ - a0_))
        return o

    def weep(t):                                             # swell, slide, let go; the first two go with the sob
        o = {}
        for (bn, L), ph in zip(TR, (0.92, 0.84, 0.28)):
            u = (t + ph) % 1.0; o[bn] = T(0, 0, L * 0.80 * (1 - seg(u, 0.12, 0.55)) - 1.9 * max(0.0, (u - 0.55) / 0.10) ** 2 * (u < 0.65) - 1.9 * (u >= 0.65), s=max(TINY, seg(u, 0.0, 0.12) * (0.45 + 0.55 * seg(u, 0.12, 0.5)) * (1 - seg(u, 0.63, 0.66))))
        return o

    def nip(t, a, b_, f=2):
        return {'nipL': R(a + b_ * max(0, sn(t * f)), 0, 0), 'nipR': R(a + b_ * max(0, sn(t * f, 0.4)), 0, 0)}

    def brow(k, up_=0.0):                                    # 0 = heartbroken, 1 = that is quite enough
        # each lid turns round its own button, so it never leaves the wool
        return {bn: P((0, 0, up_), _eul(Matrix.Rotation(rad(sg * 58 * k), 3, d_)), 1) for bn, sg, d_ in (('brL', 1, d0), ('brR', -1, d1))}

    def idle(t):                                           # it sighs, and its hands talk about you
        sob = bump(t, 0.60, 0.63, 0.67) + 0.7 * bump(t, 0.68, 0.71, 0.76); look = seg(t, 0.12, 0.2) - seg(t, 0.44, 0.52)
        return merge({'body': T(0, 0, 0.10 * sn(t * 2) + 0.07 * sob, 4), 'head': R(11 - 9 * sob, 0, 14 * look), 'neck': R(4 - 3 * sob, 0, 6 * look), 'jaw': R(-21 + 2.5 * sn(t * 2, 0.2) + 9 * sob + 1.5 * sn(t * 40) * bump(t, 0.50, 0.66, 0.90), 1.2 * sn(t * 36) * bump(t, 0.50, 0.66, 0.90), 0),
                      'armL': R(4 * sn(t * 2, 0.1), -5 * sn(t * 2), 0), 'foreL': R(6 * sn(t * 2, 0.2), 0, -16 * look), 'handL': R(5 * sn(t * 3), 0, -20 * look), 'armR': R(5 * sn(t * 2, 0.6), 5 * sn(t * 2, 0.5), 0), 'foreR': R(6 * sn(t * 2, 0.7), 0, 14 * look), 'handR': R(-6 * look + 5 * sn(t * 3, 0.4), 0, 22 * look)},
                     wave(t, 3.0, 2), loose(t, 4, 9), strays(t, 3), nip(t, 0, 24, 6), brow(-0.10 * sob, -0.05 * sob), weep(t), OFF)

    def move(t):
        return merge({'body': T(0, 0, 0.12 * sn(t * 2), 15, 0, 0), 'chest': R(3), 'neck': R(-4), 'head': R(-3), 'jaw': R(-20 + 4 * sn(t * 4)), 'cuff': R(9), 'hem': R(16), 'armL': R(-10 + 10 * sn(t * 2), 0, 0), 'armR': R(-10 + 10 * sn(t * 2, 0.5), 0, 0), 'foreL': R(8 * sn(t * 2, -0.1)), 'foreR': R(8 * sn(t * 2, 0.4))},
                     wave(t, 5.0, 2, 5.0), loose(t, 4, 14, 26), strays(t, 4), nip(t, 4, 16, 4), brow(0.10), OFF)

    def attack(t):                                         # rears back with its mouth wide, comes in low with its chin up, shuts it on you, holds on, and lets go with a jerk
        w = bump(t, 0.0, 0.12, 0.27); k = seg(t, 0.12, 0.30) * (1 - seg(t, 0.58, 1.0)); op = seg(t, 0.0, 0.12) * (1 - seg(t, 0.29, 0.36)); sh = seg(t, 0.29, 0.36) * (1 - seg(t, 0.52, 0.64)); ch = bump(t, 0.34, 0.39, 0.52); dk = seg(t, 0.22, 0.29) * (1 - seg(t, 0.56, 0.74)); rc = bump(t, 0.52, 0.64, 0.92); fl = bump(t, 0.34, 0.40, 0.62); sob = seg(t, 0.36, 0.50); rest = (1 - op) * (1 - sh) * (1 - seg(t, 0.0, 0.10) * (1 - seg(t, 0.72, 1.0)))
        return merge({'tongue': P((0, 0.20 * dk, -0.03 * dk), (0, 0, 0), 1 - 0.45 * dk), 'thing': P((0, 0.36 * dk, 0.06 * dk), (0, 0, 0), 1 - 0.60 * dk), 'curl': P(s=1 - 0.98 * dk), 'label': R(-30 * k), 'body': T(0, 0.26 * w - 1.90 * k + 0.35 * rc, 0.16 * w - 0.16 * k + 0.10 * rc, -9 * w + 12 * k - 8 * rc), 'chest': R(-12 * w + 7 * k - 6 * rc), 'neck': R(-12 * w - 2 * k - 5 * ch), 'head': P(rot=(12 * rest - 18 * w - 28 * k + 20 * sh - 7 * rc, 0, 7 * ch), s=(1 + 0.17 * ch, 1 + 0.04 * ch, 1 - 0.13 * ch)), 'jaw': P(rot=(-19 * rest + 27 * op - 30.5 * sh + 9 * rc, 0, 0), s=(1, 1 - 0.05 * sh, 1)), 'cuff': R(8 * w + 8 * k), 'hem': R(8 * w + 14 * k),
                      'armL': R(-34 * w - 4 * k, -18 * w - 16 * k, 16 * w - 4 * k), 'armR': R(-34 * w - 14 * k, 18 * w + 16 * k, -16 * w + 4 * k), 'foreL': R(0, 0, 10 * k), 'foreR': R(0, 0, -10 * k), 'nipL': R(34 * op - 20 * sh), 'nipR': R(34 * op - 20 * sh), 'btnL': P(s=1 + 0.06 * op + 0.10 * fl), 'btnR': P(s=1 + 0.12 * fl)},
                     {'tr%d' % i: T(x * sob, -0.30 * sob, 0.34 * math.sin(math.pi * min(1, sob * 1.15)) - 0.30 * sob, 0, 40 * (1 if x > 0 else -1) * sob, 0, s=max(TINY, (1 + 0.5 * bump(sob, 0, 0.3, 1)) * (1 - seg(t, 0.47, 0.52)) + seg(t, 0.90, 1.0) * 0.8)) for i, x in enumerate((0.75, -0.18, -0.80))},
                     loose(t, 2, 6 * k, 34 * k), brow(max(w, 0.45 * k), 0.13 * fl), {'o%d' % i: T(1.0 * max(w, k) * (1 if i < 3 else -1), 0.5 * max(w, k), 0.2 * k, 20 * k, 0, 0) for i in range(6)}, OFF)            # the stray ones get out of the way of the mouth

    def hit(t):
        k = bump(t, 0, 0.22, 1.0)
        return merge({'body': T(0.05 * k, 0.32 * k, 0.05 * k, -14 * k, 0, 10 * k), 'chest': R(-10 * k), 'neck': R(-12 * k), 'head': R(12 - 22 * k, 10 * k, 8 * k), 'jaw': R(-19 + 32 * k), 'cuff': R(16 * k), 'hem': R(18 * k), 'armL': R(-30 * k, -22 * k, 0), 'armR': R(-30 * k, 22 * k, 0), 'btnR': T(0, -0.05 * k, 0, -13 * k, 7 * k, 0), 'tag': R(-24 * k)}, loose(t, 1, 0, -24 * k), brow(-0.35 * k, 0.09 * k), {'orb': R(0, 0, -24 * k)}, OFF)

    def cast(t):                                           # the dark in its mouth takes a breath in
        q = 0.5 + 0.5 * sn(t * 2)
        return merge({'body': T(0, 0.10, 0.26 + 0.08 * sn(t), -8), 'chest': R(-8), 'neck': R(-5), 'head': R(-6 + 3 * sn(t * 4)), 'jaw': R(24 + 7 * q), 'cuff': R(8), 'hem': R(10), 'armL': R(-46 + 6 * sn(t * 2), -34, 0), 'armR': R(-46 + 6 * sn(t * 2, 0.5), 34, 0), 'foreL': R(-24 + 5 * sn(t * 4)), 'foreR': R(-24 + 5 * sn(t * 4, 0.5)), 'zap': P(rot=(0, 0, 90 * (int(t * 8) % 4)), s=(1 + 0.1 * q) if int(t * 16) % 4 != 3 else TINY)},
                     wave(t, 3, 2), loose(t, 4, 18), strays(t, 2, 1, 26), nip(t, 26, 16, 4), brow(0.5))

    def rage(t):
        return merge({'body': T(0.05 * sn(t * 4), 0, 0.12 + 0.05 * sn(t * 2), 6, 0, 6 * sn(t)), 'neck': R(-4), 'head': R(-8, 0, 12 * sn(t, 0.2)), 'jaw': R(14 + 12 * sn(t * 4)), 'armL': R(-30 + 14 * sn(t * 2), -20, 0), 'armR': R(-30 + 14 * sn(t * 2, 0.5), 20, 0), 'zap': P(rot=(0, 0, 90 * (int(t * 6) % 4)), s=1.0 if int(t * 12) % 3 != 2 else TINY)},
                     wave(t, 6, 1, 8), loose(t, 3, 20), strays(t, 2, 1, 24), nip(t, 20, 22, 3), brow(1.0))

    def death(t):                                          # whoever was wearing it lets go
        g = bump(t, 0.0, 0.10, 0.26); a = seg(t, 0.16, 0.50); c = seg(t, 0.26, 0.62); f = seg(t, 0.36, 0.74); fl = seg(t, 0.3, 0.8); pg = seg(t, 0.70, 0.84); pb = bump(t, 0.84, 0.88, 0.93)
        p = {'root': P(s=(1 + 0.14 * fl, 1 + 0.10 * fl, 1 - 0.52 * fl)), 'body': T(0.1 * a, 0.75 * a, 0.25 * g - 1.62 * a * a, -8 * g + 38 * a, 0, 8 * a), 'cuff': P((0, 0, 0), (-14 * a, 0, 0), (1 + 0.12 * fl, 1 + 0.1 * fl, 1 - 0.35 * fl)), 'hem': P((0, 0, 0), (-14 * a, 0, 0), (1.08, 1.05, 1 - 0.3 * fl)),
             'chest': R(-16 * g + 26 * c, 0, 8 * c), 'neck': R(-18 * g + 6 * c, 6 * f, 12 * f), 'head': P((0, 0, 0), (-14 * g - 18 * f, 8 * f, 16 * f), 1), 'jaw': R(-19 * (1 - seg(t, 0, 0.1)) + 26 * g - 16 * f), 'armL': R(-50 * g + 40 * a, 24 * c, 0), 'armR': R(-50 * g + 44 * a, -24 * c, 0), 'foreL': R(20 * c), 'foreR': R(26 * c),
             'peg': T(*(pn * -0.24 * seg(t, 0.15, 0.45)), 14 * bump(t, 0.5, 0.6, 0.7) - 48 * pg + 7 * pb, 16 * pg, 0), 'zap': P(s=TINY), 'orb': R(0, 0, 40 * seg(t, 0, 0.4))}
        for i in range(4):
            p['tn%d' % i] = P((0, 0, 0), (0, 0, 0), max(TINY, 1 - fl)); p['tm%d' % i] = R(20 * a); p['tp%d' % i] = R(20 * a)
        for bn, L in TR:
            p[bn] = P(s=max(TINY, 1 - seg(t, 0.05, 0.3)))
        p.update(brow(-0.2 * f, 0.03 * g))
        for i in range(6):
            h = m.bones['o%d' % i][0].z; u = seg(t, 0.10 + 0.05 * i, 0.44 + 0.05 * i); p['o%d' % i] = T(0, 0, -(h - 0.20) * u * u, (60, -70, 80, 64, -80, 72)[i] * u, 30 * u, 0)
        return p
    m.clip('idle', 5.2, idle, True); m.clip('move', 2.8, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


def _tally(m, label=''):
    """Triangles so far (build helper)."""
    import collections
    c = collections.Counter()
    for p in m.pieces:
        c[p['mat'] if not p['fuse'] else 'fuse:' + p['fuse']] += sum(len(f) - 2 for f in p['f'])
    print('MON tally %s %s %d %s' % (m.name, label, sum(c.values()), dict(c)))


def _scale(m, k):
    """The whole model k times as big, bones and all (after the last piece, before the clips)."""
    seen = set()
    for p in m.pieces:
        for v in p['v']:
            if id(v) not in seen:
                seen.add(id(v)); v *= k
    m.bones = {b_: (hd * k, par) for b_, (hd, par) in m.bones.items()}


# ------------------------------------------------------------------ boss_heap_of_unclaimed
# Everything nobody came back for, in the order it was handed in, stood up one night and started asking for people instead.
# The wardrobe does the eating (the hangers are its teeth, and there is still a sleeve in there feeling about for the owner),
# two lamps that were never a pair do the looking, a steamer trunk does the hitting, and a bear on top thinks he is driving.
def flat(pc, colf, tone=None):
    """One flat colour a face, so a stripe ends where it ends. colf(middle of the face, first corner's number) -> colour; tone(point) -> a
    factor that still runs smoothly over it."""
    pc['lc'] = [[tuple(min(1.0, x * (tone(pc['v'][q]) if tone else 1.0)) for x in c) for q in f] for f in pc['f'] for c in [colf(sum((pc['v'][q] for q in f), V((0, 0, 0))) / len(f), f)]]; return pc


def cells(pc, nu, nv, colf, closed=False):
    """flat() for a BModel sheet: colf(i, j) by the cell of the grid, both sides and the rim."""
    mu = nu if closed else nu + 1; n = mu * (nv + 1)
    def at(p, f):
        ij = [divmod(q % n, nv + 1) for q in f]; i = [a for a, _ in ij]; j = min(min(b_ for _, b_ in ij), nv - 1); return colf(nu - 1 if closed and max(i) - min(i) > 1 else min(min(i), nu - 1), j)
    return flat(pc, at)


def corner(m, o, ax, ay, az, k, col, bone, mat='gloss'):
    """A brass corner that is wrapped round it: three plates and the bit where they were hammered over. o: the corner, ax ay az: inward."""
    c = 0.30 * k; e = (ax, ay, az); v, f, vc = [o + a * c for a in e], [], [light(col, 0.30)] * 3; mid = o + (ax + ay + az) * k
    def put(ps, cs):
        i = len(v); v.extend(ps); vc.extend(cs); g = tuple(range(i, i + len(ps))); f.append(g if (ps[1] - ps[0]).cross(ps[2] - ps[1]).dot(ps[0] - mid) > 0 else g[::-1])
    put([o + a * c for a in e], [light(col, 0.35)] * 3)
    for a, b_ in ((ax, ay), (ay, az), (az, ax)):
        put([o + a * c, o + a * k, o + a * k * 0.92 + b_ * k * 0.92, o + b_ * k, o + b_ * c], [light(col, 0.18), dark(col, 0.72), dark(col, 0.60), dark(col, 0.72), light(col, 0.18)])
    return raw(m, v[3:], [tuple(q - 3 for q in g) for g in f], col, bone, mat, 25, vc=vc[3:])


def decal(m, at, n, s, col, bone, r=0.0, kind=0):
    """A travel sticker. at(x, z) -> a point on the face, metres from the sticker's middle; kind 0 a label, 1 a round one, 2 a pennant."""
    q = lambda x, z, o: at(s * (x * math.cos(r) - z * math.sin(r)), s * (x * math.sin(r) + z * math.cos(r))) + n * o
    out_ = [[(-1, -.62), (1, -.62), (1, .62), (-1, .62)], [(math.cos(math.tau * i / 10), math.sin(math.tau * i / 10)) for i in range(10)], [(-1, -.55), (1.1, 0), (-1, .55)]][kind]
    ins = [[(-.86, -.48), (.86, -.48), (.86, -.05), (-.86, -.05)], [(.70 * math.cos(math.tau * i / 10), .70 * math.sin(math.tau * i / 10)) for i in range(10)], [(-.98, -.30), (-.55, -.20), (-.55, .20), (-.98, .30)]][kind]
    more = [[(-.86, .12), (.40, .12), (.40, .26), (-.86, .26)], [(-.52, -.10), (.52, -.10), (.52, .12), (-.52, .12)], []][kind]; v, f, vc = [], [], []
    for ps, c, o in ((out_, col, 0.008), (ins, light(col, 0.70), 0.014), (more, dark(col, 0.45), 0.019)):
        if ps:
            i = len(v); p3 = [q(x, z, o) for x, z in ps]; v += p3; g = tuple(range(i, i + len(ps))); f.append(g if (p3[1] - p3[0]).cross(p3[2] - p3[0]).dot(n) > 0 else g[::-1]); vc += [c] * len(ps)
    return raw(m, v, f, col, bone, 'srfw_paper', 30, vc=vc)


def trunk(m, c, size, rot, col, bone):
    """The big one at the bottom of the pile, face at -y: it has been dropped, and sat on, and it has burst at one corner."""
    F = Fr(c, rot); w, d, h = size; zl = h * 0.16; dk = dark(col, 0.45); n = F.d(0, -1, 0); SC = light(col, 0.34); R_ = random.Random(4); BRS = C('#e9b84a'); TAN = C('#c98a4c')
    XS = [-0.5, -0.468, -0.36, -0.22, -0.08, 0.08, 0.22, 0.36, 0.468, 0.5]; lift = lambda x: 0.21 * h * max(0.0, x / w + 0.18) ** 1.25
    dent = lambda x, z: sum(q * math.exp(-(((x - a) / ra) ** 2 + ((z - b_) / rb) ** 2)) for a, b_, ra, rb, q in ((-0.40, -0.22, 0.24, 0.17, 0.13), (0.13, -0.40, 0.18, 0.12, 0.07), (0.60, -0.12, 0.17, 0.14, 0.09), (-0.62, 0.42, 0.20, 0.10, 0.07)))
    def panel(zs, lid):
        v = []; vc = []
        for j, z in enumerate(zs):
            for i, x in enumerate(XS):
                ed = i in (0, len(XS) - 1) or j in (0, len(zs) - 1); p = (x * w, -d / 2 + (0.0 if ed else dent(x * w, z)) - (0.03 if lid else 0), z + (lift(x * w) if lid else 0)); v.append(F.p(*p)); dn = dent(x * w, z)
                vc.append(mix(mix(dark(col, 0.72), col, min(1, max(0, 0.5 + z / h))), SC, (0.45 + 0.45 * R_.random()) if ed else 0.0)); vc[-1] = tuple(q * (1 - 4.2 * dn) for q in vc[-1]) if not ed else vc[-1]
        N = len(XS); g = [(j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i) for j in range(len(zs) - 1) for i in range(N - 1)]; e0, e1 = (0, len(zs) - 1)
        for j, zz in ((e0, zs[0]), (e1, zs[-1])):                                                          # the top and the underside of it
            k = len(v); top_ = (j == e1); q_ = [F.p(x * w, d / 2, zz + (lift(x * w) if lid else 0)) for x in XS]; v += q_ + [p.copy() for p in v[j * N:j * N + N]]; vc += [dark(col, 0.55) if (top_ == lid) else C('#160a10')] * (2 * N)
            g += [((k + N + i, k + N + i + 1, k + i + 1, k + i) if top_ else (k + N + i + 1, k + N + i, k + i, k + i + 1)) for i in range(N - 1)]
        for i, sg in ((0, -1), (N - 1, 1)):                                                                 # the ends
            k = len(v); x = XS[i] * w; zz = [z + (lift(x) if lid else 0) for z in (zs[0], zs[-1])]; v += [F.p(x, y, z) for z in zz for y in (-d / 2 - (0.03 if lid else 0), d / 2)]; vc += [dark(col, 0.62), dark(col, 0.62), dark(col, 0.85), dark(col, 0.85)]; g.append((k, k + 1, k + 3, k + 2) if sg > 0 else (k + 1, k, k + 2, k + 3))
        raw(m, v, g, col, bone, 'srfw_leather', 42, vc=vc)
    panel([-h / 2, -h / 2 + 0.05, -h * 0.30, -h * 0.12, zl - 0.05, zl], False); panel([zl + 0.012, zl + 0.055, h * 0.34, h / 2 - 0.045, h / 2], True)
    bx = lambda p, sz, cc, mat='srfw_leather', rx=0, ry=0, **k: m.bx(F.p(*p), sz, cc, bone, rot=F.r((rx, ry, 0)), mat=mat, **k); X, Y, Z = F.d(1), F.d(0, 1), F.d(0, 0, 1)
    for sx in (-1, 1):
        for sz in (-1, 1):
            corner(m, F.p(sx * (w / 2 + 0.012), -d / 2 - 0.012 - (0.03 if sz > 0 else 0), sz * (h / 2 + 0.012) + (lift(sx * w / 2) if sz > 0 else 0)), -X * sx, Y, -Z * sz, 0.20, BRS, bone)
    x = -0.27 * w; bx((x, -0.01, 0.012), (0.15, d + 0.09, h + 0.07), TAN, bevel=0); bx((x, -d / 2 - 0.065, 0.02), (0.21, 0.035, 0.15), BRS, 'gloss', bevel=0.012); bx((x, -d / 2 - 0.080, 0.02), (0.11, 0.03, 0.07), dk, bevel=0)      # one strap holds
    x = 0.27 * w; bx((x, -0.005, (zl - h / 2) / 2 - 0.02), (0.15, d + 0.07, zl + h / 2), TAN, bevel=0)                                                                                                                                # the other one let go
    m.sheet(lambda u, v: F.p(x + (u - 0.5) * 0.15 + 0.10 * v * v, -d / 2 - 0.045 - 0.26 * math.sin(v * 2.4) * v, zl - 0.03 + 0.10 * v - 0.42 * v * v), 1, 5, 0.022, TAN, bone, mat='srfw_leather', back=0.7); bx((x, -d / 2 - 0.05, h * 0.36 + lift(x)), (0.15, 0.03, h * 0.26), TAN, bevel=0); bx((x, -d / 2 - 0.075, h * 0.25 + lift(x)), (0.21, 0.035, 0.13), BRS, 'gloss', bevel=0.012)
    bx((0, -d / 2 - 0.020, zl - 0.07), (0.24, 0.05, 0.20), BRS, 'gloss', bevel=0.02); bx((0, -d / 2 - 0.060, zl + 0.07 + lift(0)), (0.11, 0.04, 0.17), light(BRS, 0.2), 'gloss', bevel=0.015, ry=9); bx((0, -d / 2 - 0.050, zl - 0.09), (0.035, 0.02, 0.085), C('#160a10'), bevel=0)      # the lock
    hz = -h * 0.17                                                                                          # and the handle you would drag it by
    for sx in (-1, 1):
        bx((sx * 0.21, -d / 2 - 0.015, hz), (0.09, 0.06, 0.11), BRS, 'gloss', bevel=0.012)
    m.tube([F.p(-0.21, -d / 2 - 0.03, hz), F.p(-0.19, -d / 2 - 0.10, hz - 0.08), F.p(0.0, -d / 2 - 0.12, hz - 0.13), F.p(0.19, -d / 2 - 0.10, hz - 0.08), F.p(0.21, -d / 2 - 0.03, hz)], 0.034, dk, bone, fuse=None, mat='srfw_leather', n=6, sub=1)
    v, g = [], []                                                                                           # studs
    for x, z, ld in [(q * w, zl - 0.04, 0) for q in (-0.42, -0.35, -0.16, -0.10, 0.10, 0.17, 0.36, 0.42)] + [(q * w, zl + 0.045, 1) for q in (-0.42, -0.35, -0.16, -0.10, 0.10, 0.17, 0.36, 0.42)] + [(q * w, -h / 2 + 0.05, 0) for q in (-0.36, -0.18, -0.09, 0.0, 0.09, 0.18, 0.36)]:
        k = len(v); y = -d / 2 - (0.03 if ld else 0); z += lift(x) if ld else 0; v += [F.p(x + a, y - 0.002, z + b_) for a, b_ in ((-0.026, 0), (0, -0.026), (0.026, 0), (0, 0.026))] + [F.p(x, y - 0.026, z)]; g += [(k + i, k + (i + 1) % 4, k + 4) for i in range(4)]
    raw(m, v, g, BRS, bone, 'gloss', 60)
    for x, z, sz, cc, r, kd, ld in ((-0.36, 0.33, 0.13, C('#d8383a'), 0.25, 0, 1), (0.10, 0.36, 0.11, C('#1f9a94'), 0.0, 1, 1), (-0.10, -0.34, 0.14, C('#efaf2f'), -0.2, 0, 0), (0.39, -0.33, 0.12, C('#8fd6b4'), 0.0, 1, 0), (-0.40, -0.02, 0.13, C('#7c3f8c'), 0.35, 2, 0), (0.14, 0.02, 0.09, C('#f59ab0'), -0.3, 0, 0)):               # where it has been
        decal(m, lambda a, b_, x=x, z=z, ld=ld: F.p(x * w + a, -d / 2 + dent(x * w + a, z * h + b_) - (0.03 if ld else 0) - 0.006, z * h + b_ + (lift(x * w + a) if ld else 0)), n, sz, cc, bone, r, kd)
    RD, CR = C('#d8483a'), C('#fff0d0')                                                                         # what is getting out: a nightshirt, and a sock behind it
    pc = m.sheet(lambda u, v: F.p(w * (0.20 + 0.27 * u) + 0.05 * math.sin(v * 5), -d / 2 + 0.12 - 0.25 * min(1, v * 3.2) - 0.05 * math.sin(u * 9 + v * 2) * min(1, v * 3), zl + 0.05 + 0.08 * math.sin(min(1, v * 3) * math.pi) + 0.06 * u - (0.52 + 0.16 * math.sin(u * 5 + 1)) * max(0, v - 0.18)), 7, 8, 0.03, CR, bone, mat='srfw_cloth', back=0.6); cells(pc, 7, 8, lambda i, j: RD if i % 2 else CR)
    return F


def case(m, c, size, rot, col, bone, strap=None, trim=C('#e9b84a'), stick=(), handle=True, seam=True, ck=None):
    """A suitcase: w wide, d deep (thin), h high, the handle on top (+z), the face at -y."""
    F = Fr(c, rot); w, d, h = size; dk = dark(col, 0.45); bx = lambda p, s, cc, mat='srfw_leather', **k: m.bx(F.p(*p), s, cc, bone, rot=F.R, mat=mat, **k)
    bx((0, 0, 0), (w, d, h), col, bevel=min(w, d, h) * 0.12, edge=1.3, vc=lambda v: mix(dark(col, 0.68), light(col, 0.06), min(1, max(0, 0.5 + (F.R.transposed() @ (v - V(c))).z / h))))
    if seam:
        bx((0, d * 0.10, 0), (w + 0.022, 0.05, h + 0.022), dk, bevel=0)
    X_, Y_, Z_ = F.d(1), F.d(0, 1), F.d(0, 0, 1); k = ck or min(w, d, h) * 0.26
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                corner(m, F.p(x * (w / 2 + 0.012), y * (d / 2 + 0.012), z * (h / 2 + 0.012)), -X_ * x, -Y_ * y, -Z_ * z, k, trim, bone)
    if strap:
        for x in (-0.27, 0.27):
            bx((x * w, 0, 0), (w * 0.085, d + 0.035, h + 0.035), strap, bevel=0); bx((x * w, -d / 2 - 0.02, h * 0.16), (w * 0.12, 0.03, h * 0.12), trim, 'gloss', bevel=0)
    else:
        for x in (-0.28, 0.28):
            bx((x * w, -d * 0.12, h / 2 + 0.012), (w * 0.1, d * 0.28, 0.03), trim, 'gloss', bevel=0)
    if handle:
        m.tube([F.p(-w * 0.13, 0, h / 2 - 0.01), F.p(-w * 0.11, 0, h / 2 + 0.10), F.p(w * 0.11, 0, h / 2 + 0.10), F.p(w * 0.13, 0, h / 2 - 0.01)], 0.028, dk, bone, fuse=None, mat='srfw_leather', n=5, sub=1)
    for i, (x, z, s, cc, r) in enumerate(stick):                                                    # where it has been
        decal(m, lambda a, b_, x=x, z=z: F.p(x * w + a, -d / 2 - 0.002, z * h + b_), F.d(0, -1, 0), s, cc, bone, r, i % 2)
    return F


def tailor(m, grp, c, out, up=(0, 0, 1)):
    """Garment parts laid on a finished fused pile: everything is drawn on a flat pattern (h across, z up, metres) in front of c and pressed
    onto the skin along -out, and it takes the skin's weights. Returns lay(corners, nu, nv, off, col ...) and at(h, z) for later use."""
    c = V(c); out = V(out).normalized(); U = (V(up) - out * V(up).dot(out)).normalized(); H = U.cross(out)

    def hit(skins, h, z):
        return skins[grp].cast(c + H * h + U * z + out * 1.4, -out, 2.4)

    def lay(corners, nu, nv, off, col, vc=None, mat='srfw_cloth', puff=0.0, fold=None):         # fold(u, v): how much further out the cloth stands there; such a panel has no back
        a, b_, d, e = corners                                                                       # u runs a -> b, v runs a -> e
        def run(skins):
            v, w, cc = [], [], []; uv = [(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
            for back in (0, 1):
                for u, t in uv:
                    h = (a[0] * (1 - u) + b_[0] * u) * (1 - t) + (e[0] * (1 - u) + d[0] * u) * t; z = (a[1] * (1 - u) + b_[1] * u) * (1 - t) + (e[1] * (1 - u) + d[1] * u) * t; loc, n, wt, _ = hit(skins, h, z); nn = (n * 0.5 + out * 0.5).normalized()
                    v.append(loc + nn * (-0.03 if back else off + puff * 16 * u * (1 - u) * t * (1 - t) + (fold(u, t) if fold else 0.0))); w.append(wt); q = vc(u, t) if vc else col; cc.append(dark(q, 0.5) if back else q)
            n1 = nu + 1; g = [(j * n1 + i, j * n1 + i + 1, (j + 1) * n1 + i + 1, (j + 1) * n1 + i) for j in range(nv) for i in range(nu)]; flip = sum((v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]).dot(out) for q in g) < 0
            ed = [(i, i + 1) for i in range(nu)] + [(nu + n1 * j, nu + n1 * (j + 1)) for j in range(nv)] + [(nv * n1 + i + 1, nv * n1 + i) for i in range(nu)] + [(n1 * (j + 1), n1 * j) for j in range(nv)]
            if fold:
                v, w, cc, ed = v[:len(uv)], w[:len(uv)], cc[:len(uv)], []
            g += [(y, x, x + n1 * (nv + 1), y + n1 * (nv + 1)) for x, y in ed]; pc = raw(m, v, [q[::-1] for q in g] if flip else g, col, 'root', mat, 60, vc=cc, w=w); m.late.append(pc)
        m.later(run)

    def cord(pts, r, col, off=0.02, n=4, mat='srfw_cloth', loop=False, hang=None):                       # hang: hangs from there, so all of it moves with that one place
        def run(skins):
            q = [hit(skins, h, z) for h, z in pts]; q = q + q[:1] if loop else q; pc = m.rope([p[0] + (p[1] * 0.5 + out * 0.5).normalized() * off for p in q], r, col, 'root', n=n, sub=1); pc['mat'] = mat; k = len(pc['v']); ring = [p[0] for p in q]
            pc['w'] = [q[min(range(len(q)), key=lambda i: (ring[i] - v).length)][2] for v in pc['v']] if hang is None else [hit(skins, *hang)[2]] * k; m.late.append(pc)
        m.later(run)

    def stud_(h, z, r, col, hang=None):
        def run(skins):
            loc, n, wt, _ = hit(skins, h, z); wt = hit(skins, *hang)[2] if hang else wt; d = (n * 0.4 + out * 0.6).normalized(); k = len(m.pieces); m.lathe([(r * 0.9, -0.03), (r, 0.018), (r * 0.80, 0.034), (r * 0.60, 0.018), (0, 0.018)], col, 'root', base=loc + d * 0.035, axis=d, n=6, mat='gloss', thr=40)
            for pc in m.pieces[k:]:
                pc['w'] = [wt] * len(pc['v']); m.late.append(pc)
        m.later(run)
    return lay, cord, stud_


def brolly_shut(m, a, b_, r, col, bone, hook=True, hcol=C('#8a4f26'), band=CREAM):
    """A rolled umbrella with its spike at b_ and its crook behind a."""
    a, b_ = V(a), V(b_); d = (b_ - a).normalized(); L = (b_ - a).length; s = d.orthogonal().normalized(); u = d.cross(s)
    pc = m.lathe([(r * 0.35, 0), (r * 1.15, L * 0.05), (r, L * 0.30), (r * 0.8, L * 0.55), (r * 0.36, L * 0.82), (0.018, L * 0.86), (0.014, L)], col, bone, base=a, axis=d, n=8, mat='srfw_cloth', thr=60)
    pc['vc'] = [tuple(x * (1.15 if i % 2 else 0.68) for x in (col if (v - a).dot(d) < L * 0.83 else STEEL)) for i, v in enumerate(pc['v'])]
    m.torus(a + d * L * 0.32, r * 1.0, r * 0.22, band, bone, rot=_align(d), mat='srfw_cloth', n=8, m=4)
    if hook:
        m.tube([a + d * 0.02, a - d * 0.16, a - d * 0.27 + s * 0.05, a - d * 0.27 + s * 0.15, a - d * 0.17 + s * 0.18], 0.032, hcol, bone, fuse=None, mat='srfw_timber', n=5, sub=2)


@model('boss_heap_of_unclaimed', tris=27900, size=4.6)
def boss_heap_of_unclaimed(m):
    b(m)
    WOOD = C('#a8622e'); WOODL = C('#d18f4a'); WOODD = C('#5d2f18'); BRS = C('#f0bd4a'); DARK = C('#0c0610'); BULB = C('#ffc23a'); RED_ = C('#d8383a'); TEAL = C('#1f9a94'); MUST = C('#efaf2f'); NAVY = C('#35508f'); PLUM = C('#7c3f8c'); MINT = C('#8fd6b4'); CORAL = C('#f2755a'); TAN = C('#c98a4c'); COCOA = C('#7a4526'); PINK = C('#f59ab0'); OLIVE = C('#7f8f3a'); BEAR = C('#c9914e'); GREEN = C('#2f8f56')
    m.alias = {'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_cloth'}; m.ao = 0.5; m.cool = 0.14; m.dirt = (C('#4a3a4c'), 0.5, 0.35)
    # ---- skeleton
    m.bone('body', (0, 0.35, 1.05)); m.bone('top', (0, 0.55, 2.45), 'body'); m.bone('ward', (0, -0.40, 0.85), 'body')
    for k, sx in (('L', 1), ('R', -1)):
        m.bone('door' + k, (sx * 0.82, -1.22, 1.9), 'ward'); m.bone('leg' + k, (sx * 0.98, 0.10, 0.98), 'body')
    m.bone('t1', (0.04, -0.95, 1.38), 'ward'); m.bone('t2', (0.06, -1.62, 1.24), 't1'); m.bone('t3', (0.10, -1.92, 0.80), 't2'); m.bone('glim', (0, -0.62, 1.16), 'ward')
    m.bone('stL', (0.92, 0.20, 2.75), 'top'); EC = {'L': V((0.93, -1.17, 3.56)), 'R': V((-0.93, -1.11, 3.30))}; ED = {'L': V((0.17, -1, 0.62)).normalized(), 'R': V((-0.20, -1, 0.56)).normalized()}; m.bone('eyeL', (0.92, -0.74, 3.62), 'stL'); m.bone('lidL', EC['L'] - ED['L'] * 0.03, 'eyeL'); m.bone('bulbL', EC['L'] - ED['L'] * 0.03, 'eyeL')
    m.bone('stR', (-0.95, 0.10, 2.70), 'top'); m.bone('stR2', (-1.42, 0.0, 3.28), 'stR'); m.bone('eyeR', (-0.92, -0.70, 3.36), 'stR2'); m.bone('lidR', EC['R'] - ED['R'] * 0.03, 'eyeR'); m.bone('bulbR', EC['R'] - ED['R'] * 0.03, 'eyeR'); m.bone('hotL', EC['L'] - ED['L'] * 0.03, 'eyeL'); m.bone('hotR', EC['R'] - ED['R'] * 0.03, 'eyeR')
    m.bone('bear', (0.0, -0.40, 3.12), 'top'); m.bone('bhead', (0.0, -0.42, 3.62), 'bear'); m.bone('barmL', (0.2, -0.48, 3.48), 'bear'); m.bone('barmR', (-0.2, -0.48, 3.48), 'bear')
    m.bone('tree', (0.42, 0.95, 2.9), 'top'); m.bone('brol', (-0.95, 1.0, 2.7), 'top')
    m.bone('armL', (1.30, 0.25, 2.25), 'body'); m.bone('foreL', (2.02, -0.02, 1.72), 'armL'); m.bone('handL', (2.02, -0.72, 1.55), 'foreL'); m.bone('fg1', (1.86, -0.95, 1.52), 'handL'); m.bone('fg2', (2.24, -0.95, 1.52), 'handL')
    m.bone('armR', (-1.30, 0.25, 2.25), 'body'); m.bone('foreR', (-2.06, 0.12, 1.66), 'armR'); GRIP = V((-2.16, -0.86, 0.95)); m.bone('fistR', GRIP, 'foreR'); m.bone('flid', (-2.21, -0.55, 0.78), 'fistR'); m.bone('fcl', (-2.21, -1.28, 0.70), 'fistR'); DRC = V((0.42, 2.02, 0.465)); m.bone('drag', (0.42, 2.255, 0.0), 'body'); m.bone('tag', (0.62, -1.42, 0.0 + 1.02), 'ward')

    # ---- the clothes in the middle, and what they are stuffed into
    LUMP = [((0, 0.60, 1.55), (1.20, 0.95, 0.85), PLUM, 'body'), ((0.95, 0.35, 1.35), (0.62, 0.66, 0.55), NAVY, 'body'), ((-0.95, 0.40, 1.30), (0.62, 0.66, 0.55), TEAL, 'body'), ((0.15, 1.20, 1.20), (0.85, 0.55, 0.60), CORAL, 'body'),
            ((0.98, 0.35, 2.15), (0.58, 0.62, 0.50), MUST, 'body'), ((-1.00, 0.35, 2.10), (0.58, 0.60, 0.52), RED_, 'body'), ((0.1, 0.95, 2.20), (0.85, 0.62, 0.55), OLIVE, 'top'), ((0.55, 0.15, 2.72), (0.52, 0.52, 0.34), MINT, 'top'), ((-0.55, 0.15, 2.68), (0.55, 0.52, 0.36), PINK, 'top'),
            ((0.62, -0.15, 0.95), (0.45, 0.5, 0.34), RED_, 'body'), ((-0.62, -0.15, 0.95), (0.45, 0.5, 0.34), MUST, 'body')]
    m.group('cl', voxel=0.05, tris=3250, smooth=2)
    for c, r, col, bn in LUMP:
        m.ell(c, r, col, bn, fuse='cl', mat='srfw_cloth', sub=3, rot=(c[0] * 12, c[1] * 20, c[0] * 25))
    for k, sx, c1, c2 in (('L', 1, OLIVE, NAVY), ('R', -1, COCOA, PLUM)):                                # trouser-leg legs
        m.ell((sx * 0.92, 0.18, 0.92), (0.48, 0.50, 0.38), c1, 'leg' + k, fuse='cl', mat='srfw_cloth'); m.cap((sx * 1.00, 0.10, 0.86), (sx * 1.10, -0.14, 0.52), 0.38, 0.36, c2, 'leg' + k, fuse='cl', mat='srfw_cloth')
    m.sculpt('cl', s_ridge(2.1, 0.085)); m.sculpt('cl', s_ridge(4.6, 0.040, seed=5)); m.sculpt('cl', s_lumps(1.3, 0.05))
    m.pattern('cl', lambda P_, C_: C_ * np.where((np.abs(P_[:, 0]) > 0.5) & (P_[:, 2] > 1.75) & (np.sin(P_[:, 2] * 26 + P_[:, 1] * 6) > 0.45), 1.55, 1.0)[:, None])

    # look twice and the pile is people's clothes: a good coat, somebody's hood with nobody in it, a sleeve off a dressing gown
    def coat(c, out, col, col2, btn, s=1.0, body=None):
        lay, cord, stud_ = tailor(m, 'cl', c, out); dk = dark(col, 0.55); S2 = lambda q, sx: [(sx * h * s, z * s) for h, z in q]
        if body:                                                                                        # the whole of it, cut out and hemmed, so it stops where it stops and the next coat begins
            a_, b2, z0, z1 = body; lay(S2([(-b2, z0), (b2, z0), (a_, z1), (-a_, z1)], 1), 6, 4, 0.012, col, vc=lambda u, t: tuple(x * (0.80 + 0.26 * math.sin(u * 19 + 2.5 * math.sin(t * 3)) * (1 - 0.6 * t)) for x in col)); cord(S2([(-b2, z0), (-b2 * 0.5, z0 - 0.01), (0, z0), (b2 * 0.5, z0 - 0.01), (b2, z0)], 1), 0.028, col2, 0.02)
            for sx in (1, -1):
                cord(S2([(b2, z0), ((a_ + b2) / 2, (z0 + z1) / 2), (a_, z1)], sx), 0.018, dk, 0.016); cord(S2([(b2 * 0.60, z1 * 0.8), (b2 * 0.66, 0.0), (b2 * 0.72, z0)], sx), 0.010, dk, 0.018, n=3)
        lay(S2([(-0.055, -0.50), (0.06, -0.50), (0.06, 0.02), (-0.055, 0.02)], 1), 1, 5, 0.030, light(col, 0.06), vc=lambda u, t: mix(dk, light(col, 0.10), u))          # the edge that buttons over
        for sx in (1, -1):
            lay(S2([(0.02, -0.02), (0.17, 0.10), (0.27, 0.27), (0.05, 0.20)], sx), 3, 3, 0.055, col2, vc=lambda u, t: mix(dark(col2, 0.62), light(col2, 0.12), 0.25 + 0.75 * u), puff=0.02)                        # lapel
            lay(S2([(0.06, 0.225), (0.29, 0.31), (0.25, 0.47), (0.07, 0.40)], sx), 3, 2, 0.065, col2, vc=lambda u, t: mix(dark(col2, 0.70), light(col2, 0.18), u), puff=0.02)                                          # collar
            lay(S2([(0.17, -0.30), (0.38, -0.27), (0.38, -0.19), (0.17, -0.22)], sx), 3, 1, 0.045, dk, vc=lambda u, t: mix(dark(col, 0.45), light(col, 0.05), t))                                                   # pocket flap
        for z in (-0.09, -0.23, -0.37):
            stud_(0.0, z * s, 0.050 * s, btn)
    coat((-1.00, 0.74, 2.06), (-1, 0.22, 0.14), RED_, C('#6d1730'), BRS, 0.92); coat((0.98, 0.72, 2.10), (1, 0.22, 0.14), C('#f0ae3c'), C('#8a4a1c'), NAVY, 0.80, body=(0.40, 0.46, -0.52, 0.48)); coat((0.98, 0.34, 1.36), (1, 0.04, 0.02), C('#6f9be6'), C('#e8d9b4'), BRS, 0.80, body=(0.42, 0.48, -0.56, 0.40)); coat((0.86, 0.98, 1.36), (0.80, 0.60, 0.02), C('#a86bbd'), C('#f0d9a8'), BRS, 0.80, body=(0.40, 0.50, -0.58, 0.44))
    lay, cord, stud_ = tailor(m, 'cl', (-0.95, 0.52, 1.36), (-1, -0.10, 0.14)); TEALD = dark(TEAL, 0.55)
    hoop = lambda k: [(0.225 * k * math.cos(a) * (1 - 0.34 * max(0.0, math.sin(a)) ** 2), 0.04 + 0.24 * k * math.sin(a) + 0.13 * k * max(0.0, math.sin(a)) ** 5) for a in [math.tau * i / 16 for i in range(16)]]              # comes to a point at the top, which is what makes it a hood and not a pipe
    lay([(-0.30, -0.62), (0.30, -0.62), (0.20, -0.36), (-0.20, -0.36)], 5, 3, 0.045, TEAL, vc=lambda u, t: mix(TEALD, light(TEAL, 0.10), 0.2 + 0.8 * min(1, 6 * min(u, 1 - u))) if t < 0.95 else light(TEAL, 0.30), puff=0.03)                                                  # the pouch in front
    cord([(0.0, -0.20), (0.0, -0.36)], 0.016, CREAM, 0.03)                                          # the zip
    lay([(-0.17, -0.14), (0.17, -0.14), (0.15, 0.27), (-0.15, 0.27)], 4, 4, 0.020, DARK, vc=lambda u, t: mix(DARK, TEALD, 0.5 * max(abs(2 * u - 1), abs(2 * t - 1)) ** 3)); cord(hoop(1.22), 0.075, mix(TEAL, TEALD, 0.35), 0.03, n=4, loop=True); cord(hoop(0.98), 0.055, light(TEAL, 0.15), 0.065, n=4, loop=True)              # an empty hood
    for h0, L in ((-0.10, 0.30), (0.09, 0.22)):
        cord([(h0, -0.15), (h0 * 1.15, -0.15 - L * 0.5), (h0 * 0.95, -0.15 - L)], 0.018, CREAM, 0.085, n=4, hang=(h0, -0.15)); stud_(h0 * 0.95, -0.17 - L, 0.030, BRS, hang=(h0, -0.15))
    pc = knit(m, [(-0.62, -0.08, 2.92), (-0.95, -0.20, 2.88), (-1.14, -0.27, 2.62), (-1.17, -0.30, 2.34), (-1.14, -0.31, 2.16)], [0.17, 0.165, 0.15, 0.155, 0.20], 7, 10, lambda row, s, a: CREAM if row > 7 else mix(PINK, C('#b8456c'), 0.55 * (0.5 + 0.5 * math.sin(s * 34 + math.sin(a) * 1.4))), chainw([(0.0, 'top'), (0.35, 'top'), (0.75, 'body')]), relief=0.012)
    m.torus((-1.145, -0.31, 2.235), 0.175, 0.024, C('#b8456c'), 'body', rot=(4, 6, 0), mat='srfw_cloth', n=12, m=4)

    # the corner behind the arm that hits, which is what you look at while it does: four garments hung one over the other like tiles, each with its own folds
    # and a hem rolled up at the bottom of it, and under every hem the dark
    lay, cord, stud_ = tailor(m, 'cl', (-0.94, 0.12, 1.50), (-0.80, -0.60, 0.04))
    for z0, z1, w0, w1, off, c, c2, n_, ph in ((-0.80, -0.30, 0.52, 0.56, 0.035, C('#c08a55'), C('#f0d9a8'), 3.0, 0.4), (-0.42, 0.10, 0.60, 0.60, 0.075, C('#1f8f8a'), C('#9fe0cf'), 3.5, 1.7), (0.00, 0.46, 0.62, 0.58, 0.115, C('#a8713c'), C('#5d2f18'), 3.0, 2.9), (0.34, 0.92, 0.62, 0.48, 0.150, C('#b5303a'), C('#f0bd4a'), 3.5, 0.9)):
        NU = 13; rg = lambda u, t, n_=n_, ph=ph: (0.5 +  0.5 * math.sin(math.tau * n_ * u + ph + 0.7 * t)) ** 1.5; sw = lambda u, z0=z0, ph=ph: z0 + 0.030 * math.sin(math.tau * 1.3 * u + ph)
        lay([(-w0, z0), (w0, z0), (w1, z1), (-w1, z1)], NU, 4, off, c, vc=lambda u, t, c=c, rg=rg, z1=z1: tuple(x * (0.42 + 0.72 * rg(u, t)) * (1.0 - (0.88 if z1 < 0.9 else 0.0) * smooth(0.45, 0.85, t)) for x in c), fold=lambda u, t, rg=rg: 0.075 * rg(u, t) * (1 - 0.75 * t))
        cord([(-w0 + 2 * w0 * i / 6, z0 + 0.012) for i in range(7)], 0.034, c2, off + 0.045, n=4)

    # sleeves that still hold out hope
    for pts, c1, c2, nr in (([(0.95, 0.62, 2.30), (1.42, 0.66, 1.95), (1.58, 0.60, 1.40), (1.50, 0.50, 0.98)], CORAL, CREAM, (3, 9)), ([(-0.95, 0.75, 2.25), (-1.38, 0.92, 1.85), (-1.48, 0.90, 1.30), (-1.36, 0.80, 0.92)], NAVY, MUST, (4, 9)), ([(0.50, -0.05, 3.00), (0.86, -0.12, 2.72), (1.10, -0.16, 2.30), (1.06, -0.20, 1.98)], TEAL, CREAM, (2, 12))):
        knit(m, pts, [0.21, 0.20, 0.18, 0.16], 6, nr[1], lambda row, s, a, c1=c1, c2=c2, nr=nr: c2 if row > nr[1] - 3 or row % nr[0] == 0 else c1, lambda s: {'body': 1.0}, relief=0.016)

    # ---- feet: a wheeled case and a trunk, big enough to see it walk on them
    case(m, (1.13, -0.27, 0.37), (1.02, 1.46, 0.54), (0, 0, 7), C('#2f86d0'), 'legL', None, STEEL, ((-0.2, 0.05, 0.14, RED_, 0.2),), handle=False)
    for x in (0.76, 1.50):
        for y in (-0.86, 0.32):
            m.cyl((x - 0.06, y, 0.105), (x + 0.06, y, 0.105), 0.105, INK, 'legL', n=9, mat='gloss')
    case(m, (-1.13, -0.29, 0.33), (1.04, 1.50, 0.62), (0, 0, -8), C('#8a4f2c'), 'legR', TAN, BRS, handle=False)

    # ---- the wardrobe
    Y0, Y1, Z0, Z1, W2 = -1.20, -0.40, 0.72, 2.86, 0.86; tb = lambda c, s, col, bone='ward', **k: m.bx(c, s, col, bone, **{**dict(mat='srfw_timber', bevel=0.022, edge=1.35), **k})
    with m.st(aok=0.7):
        for sx in (1, -1):
            tb((sx * (W2 - 0.04), (Y0 + Y1) / 2, (Z0 + Z1) / 2), (0.09, Y1 - Y0, Z1 - Z0), WOOD, vc=lambda v: mix(WOODD, WOOD, min(1, 0.35 + (v.z - Z0) / 1.6)))
            m.lathe([(0, 0), (0.09, 0.0), (0.12, 0.07), (0.07, 0.15), (0.10, 0.24), (0, 0.24)], WOODD, 'ward', base=(sx * 0.70, Y0 + 0.10, Z0 - 0.22), n=8, mat='srfw_timber')
        tb((0, (Y0 + Y1) / 2, Z1), (2 * W2, Y1 - Y0, 0.10), WOOD); tb((0, Y0 + 0.02, Z1 + 0.08), (2 * W2 + 0.16, 0.24, 0.10), WOODL); tb((0, Y0 + 0.0, Z1 + 0.17), (2 * W2 + 0.30, 0.34, 0.08), WOOD)
        crest = [(-0.95, 0), (0.95, 0), (0.92, 0.10), (0.60, 0.16), (0.34, 0.36), (0, 0.44), (-0.34, 0.36), (-0.60, 0.16), (-0.92, 0.10)]
        m.fin([V((x, Y0 - 0.04, Z1 + 0.20 + z)) for x, z in crest], 0.11, WOODL, 'ward', mat='srfw_timber', thr=30); m.ball((0, Y0 - 0.12, Z1 + 0.38), (0.12, 0.05, 0.12), BRS, 'ward', mat='gloss', sub=1)
        for sx in (1, -1):
            m.torus((sx * 0.34, Y0 - 0.10, Z1 + 0.30), 0.10, 0.028, BRS, 'ward', rot=(90, 0, 0), mat='gloss', n=10, m=4)
        # the drawer is the lower lip
        tb((0, Y0 + 0.12, 0.94), (2 * W2 - 0.10, 0.62, 0.38), WOOD, vc=lambda v: mix(WOODD, WOOD, 0.7)); tb((0, Y0 - 0.21, 0.94), (2 * W2 - 0.02, 0.09, 0.42), WOODL); tb((0, Y0 - 0.265, 0.94), (2 * W2 - 0.34, 0.03, 0.24), WOOD)
        for sx in (1, -1):
            m.ball((sx * 0.40, Y0 - 0.33, 0.95), (0.075, 0.07, 0.075), BRS, 'ward', mat='gloss', sub=1)
    m.bx((0, Y1 - 0.02, 1.95), (2 * W2 - 0.1, 0.06, 1.7), DARK, 'ward', bevel=0, mat='srfw_timber'); m.bx((0, -0.78, 1.17), (2 * W2 - 0.1, 0.7, 0.04), C('#3a1216'), 'ward', bevel=0, mat='srfw_timber')
    for sx in (1, -1):
        m.bx((sx * (W2 - 0.10), (Y0 + Y1) / 2 + 0.04, 1.95), (0.03, Y1 - Y0 - 0.10, 1.68), C('#1c0b14'), 'ward', bevel=0, mat='srfw_timber', vc=lambda v: mix(C('#6a2016'), DARK, min(1, max(0, (v.z - 1.15) / 0.8))))
    m.ball((0, -0.62, 1.16), (0.70, 0.20, 0.17), C('#ff5a24'), 'glim', mat='ember', sub=2)
    # what hangs in the back of the throat: coats, seen dark against the glow
    for x, c, z in ((-0.50, C('#3a1a34'), 1.52), (0.16, C('#1f2440'), 1.72), (0.56, C('#4a2a1c'), 1.40)):
        m.sheet(lambda u, v, x=x, z=z: V((x + (u - 0.5) * (0.20 + 0.12 * v), -0.80 + 0.05 * math.sin(u * 9 + v * 3), 2.50 - (2.50 - z) * v)), 3, 2, 0.05, c, 'ward', mat='srfw_cloth')
    m.cyl((-W2 + 0.08, -0.98, 2.64), (W2 - 0.08, -0.98, 2.64), 0.03, BRS, 'ward', n=6, mat='gloss')
    BONE_ = C('#f7edd2')
    for i, x in enumerate((-0.63, -0.33, 0.0, 0.32, 0.63)):                                          # the upper teeth: hangers, filed, no two the same and two of them broken
        L = (0.80, 0.98, 1.08, 0.70, 0.90)[i]; q = (0.98, 0.92, 1.12, 0.94, 1.02)[i]; tl = rad((5, -4, 2, 6, -7)[i]); chip = (None, None, 1, -1, None)[i]; top = V((x, -1.05 - 0.05 * (i % 2), 2.70)); G_ = lambda a_, z, y=0.0: top + V((a_ * math.cos(tl) + z * math.sin(tl), y, z * math.cos(tl) - a_ * math.sin(tl) * 0.5))
        m.tube([top + V((0, 0, 0.02)), top + V((0.04, 0, -0.02)), top + V((0, 0, -0.10))], 0.016, STEEL, 'ward', fuse=None, mat='gloss', n=4, sub=1)
        side = lambda sg: [(sg * a_ * q, z) for a_, z in ((0.17, -0.17), (0.178, -0.25), (0.135, -0.25 - (L - 0.25) * 0.34), (0.080, -0.25 - (L - 0.25) * 0.66))]; tip = [(0.0, -L)] if not chip else [(0.052 * chip, -L * 0.80), (0.012 * chip, -L * 0.74), (-0.030 * chip, -L * 0.91), (-0.068 * chip, -L * 0.72)]
        ring = [(0.0, -0.07)] + side(1) + (tip[::-1] if chip == -1 else tip) + side(-1)[::-1]; ridge = [(0.0, -0.14), (0.012, -0.30), (-0.006, -L * 0.62), (0.0, -L * (0.90 if not chip else 0.70))]; n = len(ring)
        vs = [G_(*p) for p in ring] + [G_(a_, z, -d_) for (a_, z), d_ in zip(ridge, (0.035, 0.072, 0.055, 0.012 if not chip else 0.045))] + [G_(a_, z, 0.045) for a_, z in ridge]; fs = []
        near = [min(range(4), key=lambda k: abs(ridge[k][1] - (ring[j][1] + ring[(j + 1) % n][1]) / 2)) for j in range(n)]
        for o in (n, n + 4):
            tri = [(j, (j + 1) % n, o + near[j]) for j in range(n)]
            for j in range(n):                                        # close the fan where the nearest ridge point changes
                k0, k1 = near[j], near[(j + 1) % n]; st = 1 if k1 > k0 else -1
                tri += [((j + 1) % n, o + k + st, o + k) for k in range(k0, k1, st)] if k0 != k1 else []
            for f_ in tri:
                nn = (vs[f_[1]] - vs[f_[0]]).cross(vs[f_[2]] - vs[f_[0]]); fs.append(f_ if (nn.y < 0) == (o == n) else f_[::-1])
        tone = lambda v: mix(mix(C('#7a4a1c'), C('#e2b45c'), ease((top.z - 0.08 - v.z) / 0.24)), C('#fff8e6'), ease((top.z - 0.26 - v.z) / (L * 0.42)))
        raw(m, vs, fs, BONE_, 'ward', 'gloss', 22, aok=0.22, vc=[mix(tone(v), C('#a87a48'), 0.35 if j < n and 0 < j < n - 1 else 0.0) for j, v in enumerate(vs)])
    for i, x in enumerate((-0.68, -0.46, -0.24, 0.32, 0.52, 0.70)):                                     # the lower ones: coat hooks, broken off sharp
        z = (0.40, 0.56, 0.38, 0.40, 0.58, 0.42)[i]; c = (BONE_, BRS)[i % 2]; m.cyl((x, -1.25, 1.12), (x, -1.25, 1.17), 0.085, dark(c, 0.7), 'ward', n=7, mat='gloss' if i % 2 else 'srfw_timber'); m.tube([(x, -1.25, 1.14), (x, -1.33, 1.14 + z * 0.35), (x, -1.27, 1.14 + z * 0.72), (x, -1.15, 1.14 + z)], [0.072, 0.066, 0.042, 0.006], c, 'ward', fuse=None, mat='gloss' if i % 2 else 'srfw_timber', n=6, sub=2)
    for k, sx in (('L', 1), ('R', -1)):                                                                 # doors
        with m.st(aok=0.25):
            c = V((sx * 0.425, Y0 - 0.05, 1.94)); bn = 'door' + k; tb(c, (0.83, 0.08, 1.46), WOOD, bn, vc=lambda v: mix(WOODD, WOOD, min(1, 0.5 + (v.z - 1.2) / 1.6)))
            for z, h in ((0.36, 0.56), (-0.36, 0.56)):
                for sy in (-1, 1):
                    if k == 'L' and sy > 0:
                        continue
                    tb(c + V((0, sy * 0.045, z)), (0.60, 0.05, h), WOODL, bn, bevel=0.03); tb(c + V((0, sy * 0.066, z)), (0.40, 0.03, h - 0.2), WOOD, bn, bevel=0.014)
            m.ball((sx * 0.09, Y0 - 0.15, 1.94), 0.06, BRS, bn, mat='gloss', sub=1)
            if k == 'L':                                                                                # the mirror
                tb(c + V((0, 0.05, 0)), (0.62, 0.05, 1.24), BRS, bn, bevel=0.03); m.bx(c + V((0, 0.08, 0)), (0.50, 0.012, 1.10), C('#a9d4e6'), bn, mat='gloss', bevel=0.0, vc=lambda v: mix(C('#5f86b8'), C('#e4f6fb'), min(1, max(0, 0.5 + (v.x - 0.42) + (v.z - 1.94) * 0.6))))
                O_ = (0.45, 2.02); FA = [(18, 0.24), (52, 0.42), (97, 0.40), (131, 0.31), (168, 0.23), (212, 0.29), (251, 0.47), (287, 0.40), (326, 0.27)]; Y_ = Y0 + 0.0385; pt_ = lambda a_, r_, y=0.0: V((min(0.660, max(0.180, O_[0] + r_ * math.cos(rad(a_)))), Y_ + y, min(2.48, max(1.40, O_[1] + r_ * math.sin(rad(a_))))))
                face = lambda vs, c_: raw(m, vs, [tuple(range(len(vs))) if (vs[1] - vs[0]).cross(vs[2] - vs[0]).y > 0 else tuple(range(len(vs)))[::-1]], c_, bn, 'gloss', 30, aok=0.1)
                for (a0, a1), rr, c_ in (((52, 97), (0.30, 0.31), C('#f4fdff')), ((212, 251), (0.25, 0.33), C('#4d6fa6')), ((287, 326), (0.24, 0.20), C('#cfe6f2'))):       # bits that have moved and catch another light
                    face([pt_(a0 + 3, 0.07), pt_(a0 + 2, rr[0]), pt_((a0 + a1) / 2, max(rr) * 0.93), pt_(a1 - 2, rr[1]), pt_(a1 - 3, 0.07)], c_)
                for i, (a_, L) in enumerate(FA):                                                       # where something hit it: a star of thin lines
                    a2 = a_ + (9, -7, 6, -10, 8, -6, 7, -8, 10)[i]; p0, p1, p2 = pt_(a_, 0.012, 0.002), pt_(a2, L * 0.5, 0.002), pt_(a_, L, 0.002); d_ = (p1 - p0).normalized(); w_ = V((d_.z, 0, -d_.x))
                    face([p0 + w_ * 0.011, p1 + w_ * 0.006, p1 - w_ * 0.006, p0 - w_ * 0.011], C('#22365c')); face([p1 + w_ * 0.006, p2, p1 - w_ * 0.006], C('#22365c'))
                for i, r_ in enumerate((0.115, 0.10, 0.125, 0.105, 0.12)):                            # and the ring round it, not quite joined up
                    a0, a1 = FA[(i * 2) % 9][0], FA[(i * 2 + 1) % 9][0] + (360 if (i * 2 + 1) % 9 < (i * 2) % 9 else 0); face([pt_(a0, r_ + 0.006, 0.002), pt_(a1, r_ * 0.9 + 0.003, 0.002), pt_(a1, r_ * 0.9 - 0.003, 0.002), pt_(a0, r_ - 0.004, 0.002)], C('#22365c'))
            for z in (0.5, -0.5):
                m.cyl((sx * 0.85, Y0 - 0.09, 1.94 + z - 0.08), (sx * 0.85, Y0 - 0.09, 1.94 + z + 0.08), 0.03, BRS, bn, n=6, mat='gloss')

    # ---- a sleeve with somebody's glove on the end
    TW = chainw([(0.0, 't1'), (0.3, 't1'), (0.55, 't2'), (0.8, 't3')])
    VEL = C('#b01f4a'); knit_ = lambda row, s, a: BRS if row in (13, 14) else mix(VEL, C('#5a0f30'), 0.4 * (0.5 + 0.5 * math.cos(a * 3)))
    knit(m, [(0.02, -0.70, 1.32), (0.05, -1.15, 1.42), (0.06, -1.52, 1.34), (0.08, -1.80, 1.02), (0.10, -1.98, 0.72)], [0.17, 0.18, 0.17, 0.17, 0.22], 7, 15, knit_, TW, relief=0.014)
    H = V((0.10, -2.0, 0.70)); hd = V((0.02, -0.35, -0.9)).normalized(); fw = V((0, -0.94, 0.36)); GL = C('#fbf6ea')
    m.ell(H + hd * 0.14, (0.15, 0.09, 0.17), GL, 't3', rot=(-20, 0, 0), fuse=None, mat='srfw_cloth', sub=2)
    for i in range(4):
        p = H + hd * 0.26 + V((-0.12 + 0.08 * i, 0, 0)); L = (0.16, 0.2, 0.19, 0.15)[i]; q = p + (hd * 0.7 + fw * 0.4).normalized() * L * 0.6 + V(((i - 1.5) * 0.03, 0, 0)); m.tube([p, q, q + (fw * 0.9 + hd * 0.1).normalized() * L * 0.7], [0.046, 0.044, 0.034], GL, 't3', fuse=None, mat='srfw_cloth', n=6, sub=1)
    p = H + hd * 0.1 + V((0.13, -0.02, 0)); m.tube([p, p + V((0.10, -0.05, -0.05)), p + V((0.13, -0.14, -0.08))], [0.048, 0.044, 0.034], GL, 't3', fuse=None, mat='srfw_cloth', n=6, sub=1)

    # ---- the eyes: a standard lamp and a desk lamp
    def pole(pts, bones, r=0.045, col=BRS):
        for (a, b_), bn in zip(zip(pts, pts[1:]), bones):
            m.cyl(a, b_, r, col, bn, n=7, mat='gloss'); m.ball(b_, r * 1.7, light(col, 0.15), bn, mat='gloss', sub=1)
    pole([(0.92, 0.25, 2.55), (1.02, 0.22, 3.10), (1.02, -0.05, 3.62), (0.92, -0.72, 3.40)], ['stL'] * 3)
    def eye_(k, c, d, R, col, col2, pleat, pup, tilt):
        c = V(c); d = V(d).normalized(); F = _frame(d, (tilt, 0, 1)); bn = 'eye' + k; b0 = c - d * 0.03; gz = V((-0.16 if k == 'L' else 0.18, -1, 0.10)).normalized()        # the lamp is tipped up to the room, the eye in it looks at you
        n = 24 if pleat else 16; L = R * (1.15 if pleat else 0.95)
        prof = (lambda v: 0.52 + 0.48 * v ** 0.9) if pleat else (lambda v: 0.25 + 0.75 * math.sin(math.pi / 2 * min(1, v * 1.02)) ** 0.8)
        pc = m.sheet(lambda u, v: c + F @ V((math.cos(math.tau * u) * R * prof(v) * (1 + (0.035 if pleat and int(round(u * n)) % 2 else 0)), math.sin(math.tau * u) * R * prof(v) * (1 + (0.035 if pleat and int(round(u * n)) % 2 else 0)), L * (v - 1))), n, 4, 0.035, col, bn, closed=True, mat='srfw_cloth' if pleat else 'gloss', thr=60, back=0.42, flip=False,
                     vc=lambda u, v: col2 if v > 0.95 or v < 0.05 else mix(col, col2, 0.25 * (int(round(u * n)) % 2)) if pleat else mix(dark(col, 0.7), light(col, 0.12), v))
        m.lathe([(0, 0), (R * prof(0) * 0.95, 0), (R * prof(0) * 0.9, 0.05), (R * 0.2, 0.08), (0.05, 0.14)], col2, bn, base=c - d * (L - 0.01), axis=-d, n=10, mat='gloss', thr=40)
        if pleat:                                                                                        # fringe
            for i in range(24):
                a = math.tau * i / 24; p = c + F @ V((math.cos(a) * R, math.sin(a) * R, 0)); m.cone(p, p + d * 0.10 + V((0, 0, -0.07)), 0.026, 0.012, (BRS, RED_)[i % 2], bn, n=3, mat='srfw_cloth')
        else:
            m.torus(c, R * 1.0, 0.03, light(col2, 0.2), bn, rot=F, mat='gloss', n=18, m=5)
        # the light in it: a bulb you can see, white, off to one side of where it is looking; then yellow, then amber, then the dark of the shade. Behind
        # the lit glass is the same glass unlit, for when it goes out, and over it one that is much too bright, for when it means it (see bulb())
        RL = R * 0.74; ox = 1 if k == 'L' else -1; FL_ = _frame(d, (0, 0, 1)); bd = (gz + V((ox * 0.30, 0, -0.40))).normalized()
        def lens(bone, rings, n_, pf, rk=1.0):
            v, vc = [b0 + d * RL * rk], [pf(d, 0)]
            for th in rings:
                for q in range(n_):
                    a = math.tau * q / n_; dd = FL_ @ V((math.sin(rad(th)) * math.cos(a), math.sin(rad(th)) * math.sin(a), math.cos(rad(th)))); v.append(b0 + dd * RL * rk); vc.append(pf(dd, th))
            g = [(0, 1 + q, 1 + (q + 1) % n_) for q in range(n_)] + [(1 + j * n_ + q, 1 + (j + 1) * n_ + q, 1 + (j + 1) * n_ + (q + 1) % n_, 1 + j * n_ + (q + 1) % n_) for j in range(len(rings) - 1) for q in range(n_)]; f0 = g[0]
            g = g if (v[f0[1]] - v[0]).cross(v[f0[2]] - v[0]).dot(d) > 0 else [q[::-1] for q in g]; raw(m, v, g, BULB, bone, 'lamp', 180, vc=vc, aok=0.0)
        ss = lambda x, a, b_: ease((x - a) / (b_ - a))
        away = lambda dd: math.degrees(math.acos(max(-1, min(1, dd.dot(bd)))))
        lens(bn, (40, 86), 12, lambda dd, th: (0.10 if th < 60 else 0.0, 1.0, 0.0), 0.985)
        lens('bulb' + k, (18, 36, 54, 66, 74, 88), 18, lambda dd, th: ((0.70 - 0.24 * ss(away(dd), 18, 66)) * (1 - 0.72 * ss(th, 60, 76)), 1.0, 0.0))
        lens('hot' + k, (24, 48, 68, 86), 16, lambda dd, th: ((1.0 - 0.22 * ss(away(dd), 24, 80)) * (1 - 0.60 * ss(th, 66, 86)), 1.0, 0.0), 1.055)
        def dab(ax, rs, n_, val, bone, rk):                                                       # a round patch on the glass, rings of its own round ax, so its edge is a real edge
            Q_ = _align(ax.normalized()); pt_ = lambda th, q: b0 + (Q_ @ V((math.sin(rad(th)) * math.cos(math.tau * q / n_), math.sin(rad(th)) * math.sin(math.tau * q / n_), math.cos(rad(th))))) * RL * rk; v = [pt_(0, 0)] + [pt_(th, q) for th in rs for q in range(n_)]
            g = [(0, 1 + q, 1 + (q + 1) % n_) for q in range(n_)] + [(1 + j * n_ + q, 1 + (j + 1) * n_ + q, 1 + (j + 1) * n_ + (q + 1) % n_, 1 + j * n_ + (q + 1) % n_) for j in range(len(rs) - 1) for q in range(n_)]
            g = g if (v[2] - v[1]).cross(v[0] - v[1]).dot(ax) > 0 else [q[::-1] for q in g]; raw(m, v, g, BULB, bone, 'lamp', 180, vc=[(x, 1.0, 0.0) for x in [val[0]] + [y for y in val[1:] for _ in range(n_)]], aok=0.0)
        dab(bd, (13, 21, 24), 14, (1.0, 1.0, 0.90, 0.70), 'bulb' + k, 1.004)                       # the bulb itself, half behind the pupil, white in the middle
        dab(V((-ox * 0.10, 0, 0.0)) + FL_ @ V((-0.30, 0.62, 0.62)), (6,), 7, (1.0, 1.0), 'bulb' + k, 1.012)                                                       # and the one hard glint on the glass
        n_ = 18; rr = (R * 0.70, R * 0.84, R * 0.97); v = [c + F @ V((math.cos(math.tau * q / n_) * r_, math.sin(math.tau * q / n_) * r_, z_)) for r_, z_ in zip(rr, (0.055 * R, 0.075 * R, 0.030 * R)) for q in range(n_)]     # what it spills on the inside of its shade
        g = [(j * n_ + q, (j + 1) * n_ + q, (j + 1) * n_ + (q + 1) % n_, j * n_ + (q + 1) % n_) for j in range(2) for q in range(n_)]; g = g if (v[g[0][1]] - v[g[0][0]]).cross(v[g[0][2]] - v[g[0][0]]).dot(d) > 0 else [q[::-1] for q in g]
        raw(m, v, g, BULB, 'bulb' + k, 'lamp', 180, vc=[(x, 1.0, 0.0) for x in (0.36, 0.24, 0.10) for _ in range(n_)], aok=0.0)
        pc = m.lathe([(0, 0.05), (pup * 0.9, 0.012), (pup, -0.05), (pup * 0.9, -0.12), (0, -0.14)], DARK, bn, base=b0 + gz * (R * 0.74 + 0.03), axis=gz, n=16, mat='gloss', thr=180); m.ball(b0 + gz * (R * 0.74 + 0.065) + V((pup * 0.35, 0, pup * 0.42)), pup * 0.20, C('#ffffff'), bn, mat='gloss', sub=1)
        # the lids: the shade's own lining, drawn down when it does not like you (their own bones, clear of the bulb at any size)
        with m.st(aok=0.5):
            m.lathe([(R * 0.80 * math.sin(rad(50)), R * 0.80 * math.cos(rad(50)))] + [(R * k_ * math.sin(rad(a)), R * k_ * math.cos(rad(a))) for a, k_ in ((52, 0.92), (45, 0.90), (32, 0.89), (16, 0.89), (0, 0.89))], dark(col, 0.62), 'lid' + k, base=c - d * 0.03, axis=F @ V((0.0, 1.0, 0.10)), n=16, mat='srfw_cloth' if pleat else 'gloss', thr=60)
    eye_('L', EC['L'], ED['L'], 0.52, C('#f6dfa8'), CORAL, True, 0.15, 0.30)
    m.rope([(1.17, -1.02, 3.26), (1.18, -1.04, 3.12), (1.17, -1.04, 2.98)], 0.014, BRS, 'eyeL', n=4); m.ball((1.17, -1.04, 2.94), 0.04, BRS, 'eyeL', mat='gloss', sub=1)
    for o in (0.05, -0.05):
        pole([V((-0.95 + o, 0.14, 2.55)), V((-1.42 + o, 0.02, 3.28))], ['stR'], 0.026, STEEL); pole([V((-1.42 + o, 0.02, 3.28)), V((-0.95 + o, -0.78, 3.22))], ['stR2'], 0.026, STEEL)
    coil(m, (-1.02, 0.12, 2.75), (-1.34, 0.05, 3.15), 0.055, 0.013, 5, C('#c9d0d8'), 'stR', mat='gloss', n=3, seg_=6)
    eye_('R', EC['R'], ED['R'], 0.42, GREEN, C('#e9c65a'), False, 0.12, -0.42)

    # ---- luggage
    ST = lambda *c: tuple((x, z, 0.10, col, r) for x, z, col, r in c)
    k0 = len(m.pieces); FTk = trunk(m, (-0.05, 1.42, 1.75), (1.85, 0.72, 1.22), (-10, 0, 184), C('#a8643a'), 'body')          # the one light, warm mass at the back: what lies behind it is dark
    bigtag(m, FTk.p(-0.50, -0.47, 0.03), 'body', FTk.d(0, -1, 0.05), 0.56, 0.60, [('NO', 0.115, -0.02, RED), ('OWNER', 0.090, -0.19, INK)], string=0.05, side=FTk.d(1), col=C('#fff1cf')); lit = {id(pc) for pc in m.pieces[k0:]}
    # and one more on a strap, that is towed: whatever the pile does, this one stays on the floor
    k0 = len(m.pieces); FD = case(m, DRC, (0.92, 0.36, 0.96), (-48, 0, 172), C('#d9a441'), 'drag', None, BRS, ((0.24, 0.16, 0.13, RED_, 0.2), (-0.22, -0.20, 0.12, TEAL, -0.1)), handle=False)
    bigtag(m, FD.p(-0.10, -0.20, 0.36), 'drag', FD.d(0, -1, 0), 0.34, 0.44, [('?', 0.17, -0.15, INK)], string=0.03, side=FD.d(1), col=C('#ffc7cf'))
    m.tube([FD.p(-0.14, 0, 0.46), FD.p(-0.10, 0, 0.60), V((0.40, 1.28, 1.02)), V((0.38, 1.05, 1.25))], 0.034, TAN, 'drag', fuse=None, mat='srfw_leather', n=4, sub=1); m.tube([FD.p(0.14, 0, 0.46), FD.p(0.10, 0, 0.60), V((0.36, 1.28, 1.02)), V((0.38, 1.05, 1.25))], 0.034, TAN, 'drag', fuse=None, mat='srfw_leather', n=4, sub=1)
    case(m, (0.98, 1.10, 2.50), (1.05, 0.42, 0.76), (8, 24, 205), CORAL, 'top', None, STEEL, ST((0.1, 0.1, NAVY, 0.2), (-0.2, -0.15, MUST, -0.3)))
    case(m, (-0.72, 0.62, 2.86), (1.05, 0.80, 0.42), (4, -14, 18), TEAL, 'top', C('#f0dca8'), BRS, handle=False)
    case(m, (0.10, 0.55, 3.10), (1.30, 0.95, 0.40), (-3, 6, -10), TAN, 'top', COCOA, BRS, ST((-0.3, 0.0, RED_, 0.0), (0.02, 0.0, NAVY, 0.1)))
    case(m, (0.02, 0.62, 3.46), (0.92, 0.70, 0.34), (0, -5, 14), PLUM, 'top', None, BRS, ST((0.25, 0.0, MUST, 0.1),))
    for c, r, h, col, c2, bn, ax in (((-0.34, 0.74, 3.62), 0.33, 0.36, PINK, C('#fff0f2'), 'top', (0.08, 0.02, 1)), ((1.30, 0.30, 2.42), 0.36, 0.34, C('#f3e6cc'), RED_, 'armL', (0.75, -0.1, 0.6))):       # hat boxes, striped
        pc = m.lathe([(0, 0), (r * 0.94, 0), (r * 0.94, h * 0.72), (r, h * 0.72), (r, h), (r * 0.9, h * 1.06), (0, h * 1.08)], col, bn, base=c, axis=ax, n=13, mat='srfw_cloth', thr=40); pc['fk'] = [1.0] * len(pc['f'])
        q = V(c) + V(ax).normalized() * h * 0.36; m.torus(q, r * 0.95, 0.035, c2, bn, rot=_align(ax), mat='srfw_cloth', n=14, m=4)
    # ---- the arm that hits: a carpet, a golf bag, a steamer trunk
    def roll(a, b_, r, col, c2, bn, swirl=True):
        a, b_ = V(a), V(b_); d = (b_ - a).normalized(); L = (b_ - a).length
        pc = m.lathe([(0, 0.02), (r * 0.5, 0.0), (r, 0.03), (r * 1.02, L * 0.14), (r * 1.02, L * 0.21), (r * 1.02, L * 0.79), (r * 1.02, L * 0.86), (r, L - 0.03), (r * 0.5, L), (0, L - 0.02)], col, bn, base=a, axis=d, n=12, mat='srfw_cloth', thr=70)
        flat(pc, lambda p, f: c2 if 0.14 < (p - a).dot(d) / L < 0.21 or 0.79 < (p - a).dot(d) / L < 0.86 or not 0.0 < (p - a).dot(d) / L < 1.0 else col)
        for t in (0.28, 0.72):
            m.torus(a + d * L * t, r * 1.02, 0.035, COCOA, bn, rot=_align(d), mat='srfw_leather', n=11, m=3)
        if swirl:
            for o, s_ in ((a, -1), (b_, 1)):
                F = _frame(d, (0, 0, 1)); m.tube([o + d * s_ * 0.015 + F @ V((math.cos(q * 1.1) * r * (0.92 - q * 0.075), math.sin(q * 1.1) * r * (0.92 - q * 0.075), 0)) for q in range(11)], 0.028, c2, bn, fuse=None, mat='srfw_cloth', n=4, sub=1)
    EL = m.bones['foreR'][0]; R0_ = V((-1.08, 0.27, 2.42)); ud = (EL - R0_).normalized(); roll(R0_, EL - ud * 0.06, 0.34, C('#b8323c'), C('#f2c56a'), 'armR', swirl=False)
    d = (GRIP - EL).normalized(); a = EL - d * 0.16; L_ = (GRIP - a).length
    # the forearm: a canvas duffel, packed until it creased. Its elbow is the stuffed end of it, round the joint, so no edge ever shows
    OLV = C('#5c8a3c'); OLVD = C('#26401f'); WEB = C('#e2b56a'); Fd = _frame(d, (0, 0, 1)); NS, N_ = 15, 12; v, vc = [], []
    for j_ in range(NS + 1):
        t = j_ / NS; z = 0.10 + (L_ - 0.12) * t; fold = max(math.exp(-((t - t0) / 0.045) ** 2) * h for t0, h in ((0.26, 0.8), (0.44, 1.0), (0.60, 0.7), (0.76, 1.0)))
        for k in range(N_):
            a_ = math.tau * k / N_; tw = 0.5 + 0.5 * math.sin(a_ * 2 + t * 5); r = 0.275 + 0.020 * math.sin(a_ * 3 + t * 4) + 0.030 * (0.45 + 0.55 * tw) * fold - 0.020 * (1 - fold) * tw; e_ = max(0.0, (t - 0.88) / 0.12); r = r * (1 - 0.34 * e_ ** 1.6) * (1 + 0.05 * e_ * (1 if k % 2 else -1)); v.append(a + d * z + Fd @ V((r * math.cos(a_), r * math.sin(a_), 0)))
            vc.append(mix(mix(OLVD, light(OLV, 0.10), 0.25 + 0.75 * fold * (0.5 + 0.5 * tw)), OLVD, 0.55 * e_ * (k % 2)))
    g = [(j_ * N_ + k, j_ * N_ + (k + 1) % N_, (j_ + 1) * N_ + (k + 1) % N_, (j_ + 1) * N_ + k) for j_ in range(NS) for k in range(N_)]; g = g if (v[1] - v[0]).cross(v[N_] - v[0]).dot(v[0] - a - d * 0.10) > 0 else [q[::-1] for q in g]
    raw(m, v, g, OLV, 'foreR', 'srfw_cloth', 180, vc=vc)
    ring_ = lambda z, R_, r, col, bn='foreR', ax=d, o=a, k=5: m.torus(o + ax * z, R_, r, col, bn, rot=_align(ax), mat='srfw_cloth', n=13, m=k)
    ring_(L_ - 0.055, 0.205, 0.034, CREAM); ring_(L_ - 0.015, 0.215, 0.026, mix(CREAM, WEB, 0.5))                                                          # the drawstring, pulled tight
    tw_ = [a + d * z + Fd @ V((0.312 * math.cos(q), 0.312 * math.sin(q), 0)) for z, q in ((0.16, 2.2), (0.30, 2.1), (0.45, 2.15), (0.60, 2.05), (0.75, 2.1), (L_ - 0.10, 2.15))]; m.rope(tw_, 0.016, CREAM, 'foreR', n=4, sub=2)      # the seam
    for t0 in (0.35, 0.68):                                                                             # webbing right round it, with a buckle where you can see it
        z = 0.10 + (L_ - 0.12) * t0; m.lathe([(0.285, -0.042), (0.318, -0.040), (0.318, 0.040), (0.285, 0.042)], WEB, 'foreR', base=a + d * z, axis=d, n=14, mat='srfw_cloth', thr=40); q = a + d * z + Fd @ V((0.325 * math.cos(2.75), 0.325 * math.sin(2.75), 0)); m.bx(q, (0.13, 0.12, 0.05), BRS, 'foreR', rot=_frame((Fd @ V((math.cos(2.75), math.sin(2.75), 0))), d), mat='gloss', bevel=0.012); m.bx(q + (Fd @ V((math.cos(2.75), math.sin(2.75), 0))) * 0.022, (0.075, 0.07, 0.03), dark(WEB, 0.6), 'foreR', rot=_frame((Fd @ V((math.cos(2.75), math.sin(2.75), 0))), d), mat='srfw_cloth', bevel=0)
    hs = [a + d * z + Fd @ V((r * math.cos(3.5), r * math.sin(3.5), 0)) for z, r in ((0.30, 0.30), (0.36, 0.42), (0.52, 0.47), (0.68, 0.42), (0.74, 0.30))]; m.tube(hs, 0.032, WEB, 'foreR', fuse=None, mat='srfw_cloth', n=5, sub=2)          # the carrying handle
    # the elbow: the end of the duffel bunched up round the joint, folds running to the patch somebody sewed on the point of it
    pc = m.ball(EL, 0.385, OLV, 'foreR', mat='srfw_cloth', sub=3); pt = (V((-0.55, 0.35, 0.42)) - d * 0.55).normalized(); q = _align(pt).transposed(); vc = []
    for v_ in pc['v']:
        l_ = q @ (v_ - EL); an = math.atan2(l_.y, l_.x); h_ = l_.z / 0.385; k = abs(math.sin(an * 4.5 + 0.8 * math.sin(h_ * 4))) ** 0.8; amt = smooth(0.92, 0.55, h_); v_ += (v_ - EL) * ((0.13 * k - 0.075) * amt); vc.append(mix(OLVD, light(OLV, 0.12), 1 - amt * (1 - k) * 0.95))
    pc['vc'] = vc; Fp = _frame(pt, (0, 0, 1)); LP = C('#8a4a26')
    cap = lambda r_, a_, o: EL + Fp @ V((r_ * math.cos(a_), r_ * math.sin(a_), math.sqrt(max(0.0, 0.385 ** 2 - r_ * r_)) + o)); K_ = 14; rs = (0.0, 0.11, 0.19, 0.215); vs = [cap(r_ * (1 + 0.06 * math.sin(3 * k)), math.tau * k / K_, o) for r_, o in zip(rs[1:], (0.035, 0.030, -0.01)) for k in range(K_)] + [cap(0, 0, 0.036)]
    g = [(3 * K_, k, (k + 1) % K_) for k in range(K_)] + [(j_ * K_ + k, (j_ + 1) * K_ + k, (j_ + 1) * K_ + (k + 1) % K_, j_ * K_ + (k + 1) % K_) for j_ in range(2) for k in range(K_)]; raw(m, vs, g, LP, 'foreR', 'srfw_leather', 60, vc=[light(LP, 0.10)] * K_ + [LP] * K_ + [dark(LP, 0.5)] * K_ + [light(LP, 0.15)])
    for k in range(9):
        a_ = math.tau * k / 9 + 0.15; m.rope([cap(0.165, a_, 0.040), cap(0.20, a_ + 0.03, 0.046), cap(0.245, a_ + 0.06, 0.028)], 0.013, CREAM, 'foreR', n=4, sub=1)
    ring_(-0.255, 0.345, 0.050, WEB, 'armR', ud, EL, 6); ring_(-0.325, 0.352, 0.034, mix(WEB, OLVD, 0.35), 'armR', ud, EL, 5)                                           # the cuff that closes it over the carpet
    pc = m.ball(GRIP, (0.25, 0.25, 0.22), CREAM, 'foreR', mat='srfw_cloth', sub=2); pc['vc'] = [mix(CREAM, C('#a88a70'), 0.5 * max(0, math.sin(math.atan2(v.y - GRIP.y, v.x - GRIP.x) * 7))) for v in pc['v']]        # the wrist: a stuffed joint that sits in the lid, so the two never part
    for i, (x, z, L) in enumerate(((0.10, 0.10, 0.62), (-0.09, 0.12, 0.50), (0.0, 0.02, 0.74))):
        F = _frame(-d, (0, 0, 1)); o = a + F @ V((x, z, 0)); e = o - d * L + F @ V((x, z, 0)) * 0.6; m.cyl(o + d * 0.1, e, 0.022, STEEL, 'foreR', n=5, mat='gloss'); m.ball(e, (0.10, 0.07, 0.07), (WOODL, STEEL, RED_)[i], 'foreR', mat='gloss', sub=1)
    case(m, (-2.21, -1.03, 0.39), (1.14, 0.98, 0.72), (0, 0, 5), C('#8f3f2a'), 'fistR', C('#e0a860'), BRS, ST((0.02, 0.18, MINT, 0.15), (-0.02, -0.26, MUST, -0.2)), handle=False, seam=False, ck=0.24); case(m, (-2.21, -1.03, 0.875), (1.15, 0.99, 0.23), (0, 0, 5), C('#8f3f2a'), 'flid', C('#e0a860'), BRS, handle=False, seam=False, ck=0.115)
    m.bx((-2.21, -1.03, 0.735), (1.02, 0.86, 0.07), DARK, 'fistR', rot=(0, 0, 5), bevel=0, mat='srfw_cloth')                    # shut it is full; and when it lands the lid jumps and some of it nearly gets away
    for x, wd, c1, c2, lg in ((-2.60, 0.24, PINK, CREAM, 0.15), (-2.24, 0.34, CREAM, RED_, 0.10), (-1.84, 0.26, TEAL, MUST, 0.18)):
        pc = m.sheet(lambda u, v, x=x, wd=wd, lg=lg: V((x + (u - 0.5) * wd * (1 + 0.3 * v), -1.10 - 0.445 * min(1, v * 2) - 0.03 * math.sin(u * 7 + x) * v + 0.087 * (x + 2.21), 0.745 + 0.035 * math.sin(math.pi * min(1, v * 2)) - lg * max(0.0, v * 2 - 1) - 0.03 * math.sin(u * 6) * v)), 3, 4, 0.03, c1, 'fcl', mat='srfw_cloth', back=0.7); cells(pc, 3, 4, lambda i, j, c1=c1, c2=c2: c2 if j == 2 else c1)
    m.tube([GRIP + V(q) for q in ((-0.37, -0.02, 0.02), (-0.33, -0.05, 0.20), (0, -0.07, 0.27), (0.33, -0.05, 0.20), (0.37, -0.02, 0.02))], 0.040, COCOA, 'flid', fuse=None, mat='srfw_leather', n=6, sub=2)
    # ---- the arm that grabs: a duffel bag, a case, and four umbrellas for fingers
    roll((1.12, 0.28, 2.36), (2.06, 0.0, 1.70), 0.31, NAVY, C('#f0e6cc'), 'armL', swirl=False)
    case(m, (2.03, -0.34, 1.62), (0.50, 0.92, 0.62), (6, 0, 4), MUST, 'foreL', COCOA, STEEL, handle=True)
    for i, (x, z, c, bn) in enumerate(((1.80, 1.72, RED_, 'fg1'), (2.26, 1.74, TEAL, 'fg2'), (1.86, 1.42, PLUM, 'fg1'), (2.22, 1.42, C('#3a3444'), 'fg2'))):
        q = V((x, -0.70, z)); e = q + V(((x - 2.03) * 0.95, -1.0, -0.30 + (0.25 if z > 1.6 else -0.25))); brolly_shut(m, q, e, 0.115, c, bn, hook=False)

    # ---- toys and other people's hobbies
    c = V((-1.32, 0.72, 2.62)); r = 0.36; pc = m.lathe([(0, -r)] + [(r * math.sin(math.pi * q / 9), -r * math.cos(math.pi * q / 9)) for q in range(1, 9)] + [(0, r)], RED_, 'armR', base=c, axis=(0.35, 0.2, 1), n=12, mat='gloss', thr=180); X_ = V((1, 0, -0.35)).normalized(); Y_ = V((0.35, 0.2, 1)).normalized().cross(X_)
    flat(pc, lambda p, f: (RED_, CREAM, C('#3f7fe0'), CREAM, MUST, CREAM)[int((math.atan2((p - c).dot(Y_), (p - c).dot(X_)) / math.tau + 0.5) * 6) % 6])
    dk = V((1.36, 0.10, 2.98)); m.ball(dk, (0.20, 0.25, 0.15), C('#ffd62b'), 'armL', mat='gloss', sub=2); m.ball(dk + V((0, -0.15, 0.20)), 0.13, C('#ffd62b'), 'armL', mat='gloss', sub=2); m.cone(dk + V((0, -0.25, 0.19)), dk + V((0, -0.40, 0.17)), 0.06, 0.03, C('#f07a20'), 'armL', n=6, mat='gloss')
    for sx in (1, -1):
        m.ball(dk + V((sx * 0.07, -0.25, 0.25)), 0.026, INK, 'armL', mat='gloss', sub=1)
    for x, rz, c, L in ((-0.42, 16, C('#e84a4a'), 2.2), (-0.12, 7, C('#e84a4a'), 2.3)):                          # skis
        F = Fr((x, 1.62, 1.9), (6, -rz, 0)); TS = (0.0, 0.40, 0.46, 0.49, 0.52, 0.66, 0.69, 0.72, 0.75, 0.86, 0.92, 0.97, 1.0); v = []; NV_ = C('#2f4a9a')
        for t in TS:                                                                                         # painted bands, and a tip that turns up
            k = max(0.0, (t - 0.84) / 0.16); hw = 0.078 * (1 - 0.72 * k ** 2.2); y = -0.30 * k ** 1.8; z = -L * 0.18 + L * t - 0.06 * k * k; v += [F.p(a * hw, y + b_ * 0.024, z) for a, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        g = [(j * 4 + q, j * 4 + (q + 1) % 4, j * 4 + 4 + (q + 1) % 4, j * 4 + 4 + q) for j in range(len(TS) - 1) for q in range(4)] + [tuple(4 * (len(TS) - 1) + q for q in range(4))]; g = g if (v[1] - v[0]).cross(v[4] - v[0]).dot(F.d(0, -1, 0)) > 0 else [q[::-1] for q in g]
        flat(raw(m, v, g, c, 'body', 'gloss', 35), lambda p, f: {2: CREAM, 3: NV_, 4: CREAM, 6: CREAM, 7: NV_, 8: CREAM}.get(min(f) // 4, c), lambda p: 0.95)
        for z, sz, cc, mt in ((L * 0.385, (0.13, 0.05, 0.34), INK, 'gloss'), (L * 0.385 - 0.11, (0.15, 0.11, 0.08), STEEL, 'gloss'), (L * 0.385 + 0.12, (0.17, 0.09, 0.07), STEEL, 'gloss')):
            m.bx(F.p(0, 0.045, z), sz, cc, 'body', rot=F.R, mat=mt, bevel=0.0)
        m.tube([F.p(-0.085, 0.03, L * 0.385 + 0.05), F.p(-0.07, 0.13, L * 0.385 + 0.05), F.p(0.07, 0.13, L * 0.385 + 0.05), F.p(0.085, 0.03, L * 0.385 + 0.05)], 0.024, C('#8a4a26'), 'body', fuse=None, mat='srfw_leather', n=5, sub=1)                    # where the boot went
    F = Fr((1.05, 1.42, 2.7), (12, 34, 10)); m.torus(F.p(0, 0, 0.72), 0.27, 0.035, C('#e9e0c8'), 'top', rot=F.R @ Euler((rad(90), 0, 0)).to_matrix(), mat='gloss', n=14, m=5); m.cyl(F.p(0, 0, -0.1), F.p(0, 0, 0.46), 0.04, COCOA, 'top', n=6, mat='srfw_leather')
    for i in range(-2, 3):
        w = math.sqrt(max(0, 0.27 ** 2 - (i * 0.09) ** 2)); m.cone(F.p(i * 0.09, 0, 0.72 - w), F.p(i * 0.09, 0, 0.72 + w), 0.008, 0.008, CREAM, 'top', n=3, mat='gloss'); m.cone(F.p(-w, 0, 0.72 + i * 0.09), F.p(w, 0, 0.72 + i * 0.09), 0.008, 0.008, CREAM, 'top', n=3, mat='gloss')
    for a, b_, c in (((0.2, 1.4, 2.6), (0.75, 2.0, 3.5), NAVY), ((-0.9, 1.3, 2.3), (-1.65, 1.75, 3.0), C('#e0a02c')), ((1.0, 1.1, 1.9), (1.85, 1.6, 2.6), PLUM)):
        brolly_shut(m, b_, a, 0.11, c, 'top' if a[2] > 2.4 else 'body')

    # ---- the coat tree is its antlers
    pole([(0.42, 0.95, 2.7), (0.46, 0.98, 4.55)], ['tree'], 0.05, WOODL); m.ball((0.46, 0.98, 4.66), 0.085, BRS, 'tree', mat='gloss', sub=1)
    for i in range(6):
        a = math.tau * i / 6 + 0.25; dx, dy = math.cos(a), math.sin(a); z = 4.40 - 0.32 * (i % 2); m.tube([(0.46, 0.98, z - 0.08), (0.46 + dx * 0.26, 0.98 + dy * 0.26, z - 0.10), (0.46 + dx * 0.46, 0.98 + dy * 0.46, z + 0.12), (0.46 + dx * 0.44, 0.98 + dy * 0.44, z + 0.30)], [0.04, 0.036, 0.032, 0.026], WOOD, 'tree', fuse=None, mat='srfw_timber', n=5, sub=2)
        if i in (0, 3, 4):                                                                                    # hats
            hc, hb = ((C('#3a3444'), RED_), (C('#d9b070'), TEAL), (PLUM, MUST))[(0, 3, 4).index(i)]; p = V((0.46 + dx * 0.44, 0.98 + dy * 0.44, z + 0.20)); ax = V((dx * 0.5, dy * 0.5, 1)).normalized()
            m.lathe([(0, 0.0), (0.36, -0.02), (0.37, 0.01), (0.19, 0.035), (0.185, 0.12)], hc, 'tree', base=p, axis=ax, n=9, mat='srfw_cloth', thr=60); m.lathe([(0.192, 0.03), (0.19, 0.12)], hb, 'tree', base=p, axis=ax, n=9, mat='srfw_cloth', thr=60); m.lathe([(0.185, 0.12), (0.17, 0.26), (0.10, 0.30), (0, 0.27)], hc, 'tree', base=p, axis=ax, n=9, mat='srfw_cloth', thr=60)
    # a scarf left on it
    m.sheet(lambda u, v: V((0.70 + 0.35 * v + 0.05 * math.sin(v * 6), 1.10 + 0.5 * v, 4.30 - 1.25 * v + 0.25 * v * v)) + V((0.02, -0.12, 0.05)) * ((u - 0.5) * 2.2), 2, 14, 0.035, RED_, 'tree', mat='srfw_cloth'); cells(m.pieces[-1], 2, 14, lambda i, j: MUST if j % 4 < 2 else RED_)

    # ---- one umbrella is open, indoors. That is where the luck went.
    F = Fr((-0.95, 1.0, 2.7), (-16, -30, 0)); tip = 1.62; RU = 0.98
    def can(u, v):
        g = (u * 8) % 1.0; sc = math.sin(math.pi * g); r = RU * v * (1 - 0.10 * sc * v); a = math.tau * u; return F.p(r * math.cos(a), r * math.sin(a), tip - 0.46 * v ** 1.9 - 0.05 * sc * v)
    m.sheet(lambda u, v: can(u, (0, 0.28, 0.55, 0.78, 0.94, 1.0)[int(round(v * 5))]), 24, 5, 0.02, TEAL, 'brol', closed=True, mat='srfw_cloth', flip=True, thr=50, back=0.6); cells(m.pieces[-1], 24, 5, lambda i, j: BRS if j == 4 else (TEAL, CREAM)[i // 3 % 2], True)
    m.cyl(F.p(0, 0, -0.1), F.p(0, 0, tip + 0.18), 0.026, STEEL, 'brol', n=6, mat='gloss')

    # ---- the bear
    B0 = V((0, -0.40, 3.12)); bb = lambda x, y, z: B0 + V((x, y, z)); m.group('br', voxel=0.028, tris=1300, smooth=3)
    fz = lambda c, r, bn, col=BEAR: m.ell(c, r, col, bn, fuse='br', mat='srfw_cloth')
    fz(bb(0, 0, 0.26), (0.27, 0.23, 0.29), 'bear'); fz(bb(0, -0.03, 0.70), (0.26, 0.24, 0.23), 'bhead'); fz(bb(0, -0.23, 0.63), (0.12, 0.10, 0.09), 'bhead', light(BEAR, 0.45))
    for k, sx in (('L', 1), ('R', -1)):
        fz(bb(sx * 0.20, 0.0, 0.89), (0.10, 0.06, 0.10), 'bhead'); m.cap(bb(sx * 0.17, -0.10, 0.08), bb(sx * 0.27, -0.42, 0.06), 0.11, 0.12, BEAR, 'bear', fuse='br', mat='srfw_cloth'); m.cap(bb(sx * 0.21, -0.06, 0.40), bb(sx * 0.34, -0.33, 0.44), 0.085, 0.09, BEAR, 'barm' + k, fuse='br', mat='srfw_cloth')
        m.lathe([(0.085, 0), (0.08, 0.02), (0, 0.025)], light(BEAR, 0.5), 'bear', base=bb(sx * 0.28, -0.535, 0.06), axis=(0.2 * sx, -1, 0.05), n=9, mat='srfw_cloth', thr=40)
    m.paint(bb(0, -0.22, 0.26), (0.17, 0.12, 0.2), light(BEAR, 0.45), 1.0, group='br'); m.sculpt('br', s_lumps(9, 0.010))
    m.ball(bb(0.10, -0.235, 0.765), 0.045, INK, 'bhead', mat='gloss', sub=1); button(m, bb(-0.10, -0.245, 0.77), (-0.15, -1, 0.15), 0.075, C('#e8e0f0'), 'bhead', 4, None, cross=False); m.ball(bb(0, -0.335, 0.675), (0.045, 0.03, 0.032), INK, 'bhead', mat='gloss', sub=1)
    m.rope([bb(0.06, -0.325, 0.585), bb(0, -0.33, 0.60), bb(-0.07, -0.322, 0.565)], 0.012, INK, 'bhead', n=3)
    pc = m.lathe([(0.22, 0), (0.24, 0.05), (0.27, 0.15), (0.20, 0.19), (0, 0.18)], NAVY, 'bhead', base=bb(0, -0.02, 0.86), axis=(0.10, -0.10, 1), n=12, mat='srfw_cloth', thr=50); m.sheet(lambda u, v: bb((u - 0.5) * 0.36, -0.20 - 0.14 * v * math.sin(math.pi * (0.15 + 0.7 * u)), 0.87 - 0.03 * v), 6, 2, 0.02, INK, 'bhead', mat='gloss'); m.ball(bb(0, -0.27, 0.97), (0.05, 0.02, 0.05), BRS, 'bhead', mat='gloss', sub=1)      # the driver's cap
    for sx, bn, e in ((1, 'barmL', (0.80, -0.62, 3.40)), (-1, 'barmR', (-0.76, -0.55, 3.22))):                   # reins
        p = bb(sx * 0.35, -0.36, 0.45); m.rope([p, p.lerp(V(e), 0.5) + V((0, -0.05, -0.14)), V(e)], 0.018, RED_, 'top', n=4, sub=2)

    # ---- cloth round the bottom, tags
    GAR = (RED_, NAVY, MUST, TEAL, PLUM, CORAL, OLIVE, PINK)
    m.skirt = None; k0 = len(m.pieces)
    skirt(m, (0, 0.52, 1.22), (1.28, 0.98), (1.42, 1.18), 0.74, PLUM, 'body', n=24, rows=3, k=11, amp=0.07, rag=0.5, a0=-42, a1=222, th=0.03, seed=8, vc=lambda u, v: tuple(x * (1.05 - 0.45 * v) * (1.2 if int(u * 60) % 2 else 0.85) for x in GAR[int(u * 11.99) % 8]))
    SKP = m.pieces[k0:]
    for pc in SKP:
        nr_ = lambda c: V(c).normalized(); flat(pc, lambda p, f, pc=pc: max(GAR, key=lambda g_: nr_(g_).dot(nr_(pc['vc'][min(f, key=lambda q: (pc['v'][q].x, q))]))), lambda p: 1.05 - 0.45 * min(1, max(0, (1.22 - p.z) / 0.74)))
    bigtag(m, m.bones['tag'][0], 'tag', (0.05, -1, 0.12), 0.40, 0.50, [('LOST', 0.105, 0.0, RED)], string=0.10)
    bigtag(m, (-2.24, -1.60, 0.90), 'fistR', (0.02, -1, 0.10), 0.48, 0.66, [('NOT', 0.112, 0.0, INK), ('MINE', 0.112, -0.20, INK)], string=0.10)
    bigtag(m, (1.17, -1.04, 2.95), 'eyeL', (0, -1, 0.1), 0.34, 0.42, [('?', 0.2, -0.12, RED)], string=0.06, col=C('#ffc7cf'))
    # ---- the pile goes back into the dark behind the face: full colour is for the wardrobe, the eyes, the fists and one umbrella
    def dusk(c, v):
        k = 0.38 * max(0.30, ease((v.y + 0.1) / 1.3), ease((2.1 - v.z) / 1.3)); g = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]; q = mix(c, (g * 0.95, g * 0.88, g * 1.12), 0.9 * k); return tuple(x * (1 - k) for x in q)
    for pc in m.pieces:
        if pc['mat'] not in ('glow', 'ember', 'lamp') and pc['bone'] in ('body', 'top', 'tree', 'armL', 'legL', 'legR') and pc['col'] != C('#ffd62b') and id(pc) not in lit:
            foot = pc['bone'].startswith('leg') and not pc['fuse']
            if not foot:
                pc['vc'] = [dusk(c, v) for c, v in zip(pc.get('vc') or [pc['col']] * len(pc['v']), pc['v'])]
                if pc.get('lc'):
                    pc['lc'] = [[dusk(c, pc['v'][q]) for c, q in zip(cs, f)] for cs, f in zip(pc['lc'], pc['f'])]
    for pc in m.pieces:                       # and what stands right beside it steps back: the sleeve on the cornice, the ball, the hat box, the duck
        q = sum(pc['v'], V((0, 0, 0))) / len(pc['v'])
        if pc['bone'] in ('body', 'top', 'armL', 'armR') and pc['mat'] in ('srfw_cloth', 'gloss') and not pc['fuse'] and 0.7 < abs(q.x) < 1.75 and q.y < 0.85 and q.z > 2.0 and not (pc['bone'] == 'armR' and pc['mat'] == 'srfw_cloth'):
            pc['vc'] = [tuple(x * 0.76 for x in c) for c in (pc.get('vc') or [pc['col']] * len(pc['v']))]
            if pc.get('lc'):
                pc['lc'] = [[tuple(x * 0.76 for x in c) for c in cs] for cs in pc['lc']]
        if pc['bone'] == 'ward' and q.z > 2.7 and pc['mat'] == 'srfw_timber':                       # the lamps light the cornice they stand over
            WR = C('#ffb347'); pc['vc'] = [mix(c, tuple(min(1, x * 0.55 + y * 0.75) for x, y in zip(WR, c)), 0.92 * max(math.exp(-((v - EC[k]).length / 0.66) ** 2) for k in 'LR')) for c, v in zip(pc.get('vc') or [pc['col']] * len(pc['v']), pc['v'])]
    sk = {}                                # one light edge to every garment that hangs down behind
    for v_ in (v_ for pc in SKP for v_ in pc['v']):
        a_ = round(((math.degrees(math.atan2((v_.y - 0.52) / 1.18, v_.x / 1.42)) + 90) % 360 - 48) / 11); sk[a_] = v_ if a_ not in sk or v_.z < sk[a_].z else sk[a_]
    run = []
    for a_ in range(0, 26):
        v_ = sk.get(a_) or (V((0, -9, 0)) if a_ == 25 else None)
        if v_ is None: continue
        if v_.y < 0.4 or len(run) == 6:                # a new colour every few folds: another coat
            if len(run) > 1: m.rope(run, 0.026, (CREAM, C('#f0bd4a'))[a_ % 2], 'body', n=3, sub=1)['mat'] = 'srfw_cloth'
            run = run[-1:]
        if v_.y >= 0.4: run.append(v_ + V((v_.x, v_.y - 0.52, 0)).normalized() * 0.02 + V((0, 0, 0.012)))
    _tally(m)

    # ---- motion
    OL, OR = 158, 132                      # the doors at rest: both folded back past the cabinet like ears, so the teeth show from the side too

    def doors(a=OL, b_=OR):
        return {'doorL': R(0, 0, a), 'doorR': R(0, 0, -b_)}

    def bulb(k=1.0, j=None, hot=0.0, hotr=None):               # never over 1.04: past that it comes through the pupil
        return {'bulbL': P(s=min(1.04, k)), 'bulbR': P(s=min(1.04, k if j is None else j)), 'hotL': P(s=max(0.001, hot)), 'hotR': P(s=max(0.001, hot if hotr is None else hotr))}

    def lids(a, b_=None, sc=0.0):          # + down, - wide open; sc = scowl, the inner ends lower
        return {'lidL': R(a, -sc, 0), 'lidR': R(a if b_ is None else b_, sc, 0)}

    def junk(t, f=1, a=3.0):
        return {'tree': R(a * sn(t * f, 0.1), a * 1.3 * sn(t * f, 0.35), 0), 'brol': R(a * sn(t * f, 0.5), a * sn(t * f, 0.2), a * 3 * sn(t * f, 0.4)), 'tag': R(5 * sn(t * f, 0.3), 7 * sn(t * f, 0.1), 0)}
    FT = {'legL': (0.46, -1.0), 'legR': (0.46, -1.04), 'fistR': (-0.54, -1.52)}                       # where a foot case rolls: its heel edge, its toe edge (y)

    def stand(p, feet=None, fist=(0, 0, 0.005, 0), drag=0.0):
        """The feet stand where the floor says, whatever the body does: feet = {bone: (y, z, rx)}, rx + rolls onto the toe, - onto the heel.
        The trunk is put where fist = (x, y, z, rx) says (from its rest place on the floor) and the arm is worked out from there: carpet, golf bag, cuff in the lid."""
        for bn in ('legL', 'legR'):
            y, z, rx = (feet or {}).get(bn, (0, 0, 0)); hd, par = m.bones[bn]; M = _wm(m, p, par); Ri = M.to_3x3().inverted(); Rf = Euler((rad(rx), 0, 0)).to_matrix()
            piv = V((hd.x, FT[bn][1 if rx > 0 else 0], 0)); tgt = Rf @ (hd - piv) + piv + V((0, y, z)); lo = Ri @ (tgt - M.translation) - (hd - m.bones[par][0]); p[bn] = P(loc=tuple(lo), rot=_eul((Ri @ Rf).normalized()))
        if 'body' in p:                                # the case on the strap: a little behind whatever pulls it, never off the floor
            hd = m.bones['drag'][0]; M = _wm(m, p, 'body'); Ri = M.to_3x3().inverted(); q = M @ (hd - m.bones['body'][0]) - hd; Rf = Euler((rad(max(-14, min(14, 50 * q.y))), 0, rad(max(-14, min(14, 60 * q.x + drag))))).to_matrix(); lo = Ri @ (hd + V((0.5 * q.x, 0.6 * q.y, 0.004)) - M.translation) - (hd - m.bones['body'][0]); p['drag'] = P(loc=tuple(lo), rot=_eul((Ri @ Rf).normalized()))
        if fist:
            x, y, z, rx = fist; hd = GRIP; Rf = Euler((rad(rx), 0, 0)).to_matrix(); piv = V((hd.x, FT['fistR'][1 if rx > 0 else 0], 0)); reach(m, p, 'armR', 'foreR', 'fistR', Rf @ (hd - piv) + piv + V((x, y, z)), Rf, (-1, 0.75, 0.35))
        return p

    def idle(t):                                           # it breathes through the doors; the glove feels about; the bear salutes
        br = sn(t); look = seg(t, 0.10, 0.18) - seg(t, 0.44, 0.52); bl = bump(t, 0.60, 0.615, 0.64); sal = bump(t, 0.68, 0.76, 0.92)
        return stand(merge({'body': P((0, 0, 0.02 * br), (0, 1.2 * sn(t, 0.2), 0), (1 + 0.012 * br, 1 + 0.012 * br, 1 + 0.018 * br)), 'top': R(1.5 * br, 2.0 * sn(t, 0.15), 0), 'ward': R(-3 + 1.5 * br, 0, 0), 't1': R(-4 + 4 * sn(t * 2), 0, 9 * sn(t)), 't2': R(6 * sn(t * 2, 0.2), 0, 13 * sn(t, -0.1)), 't3': R(-10 + 14 * sn(t * 2, 0.35), 0, 18 * sn(t, -0.2)),
                      'stL': R(3 * br, 0, 0), 'eyeL': R(3 * sn(t, 0.2), 0, 16 * look), 'stR': R(0, 3 * br, 0), 'stR2': R(0, 4 * sn(t, 0.3), 0), 'eyeR': R(-3 * sn(t, 0.3), 0, 12 * look - 12 * bump(t, 0.72, 0.8, 0.95)), 'armL': R(3 * br, -2 * br, 0), 'foreL': R(4 * sn(t, 0.2), 0, 0), 'fg1': R(0, 0, 6 * sn(t * 2)), 'fg2': R(0, 0, -6 * sn(t * 2)), 'armR': R(2 * sn(t, 0.4), 2 * br, 0),
                      'bhead': R(3 * sn(t * 2), 0, 14 * look), 'barmR': R(-105 * sal, 0, 26 * sal), 'glim': P(s=(1, 1, 1 + 0.14 * br))}, doors(OL + 4 * br, OR + 7 * sn(t, 0.1)), bulb(1 - 0.25 * bl), lids(-38 + 2 * br + 78 * bl, -30 + 2 * br + 72 * bump(t, 0.605, 0.63, 0.66)), junk(t)))

    def move(t):                                           # a mountain in a hurry: foot, foot, and the trunk put down like a knuckle
        ST, SW = 0.375, 1.32; u = (t * 2) % 1.0; land = bump(u, 0.0, 0.20, 0.80); late = bump((u - 0.14) % 1.0, 0.0, 0.22, 0.86); s = sn(t, 0.06)              # 4.4 m/s x 0.8 s x stance = the stride, on whole frames
        side = 1 if (t % 1.0) < 0.5 else -1; bz = 0.10 - 0.20 * land; f = {}
        for bn, ph in (('legL', t), ('legR', t + 0.5)):
            o = feet_at(ph, SW, 0.40, ST, 15, 20); f[bn] = (o[1], o[2], o[3])
        o = feet_at(t + 1 / 24, SW, 0.36, ST, 8, 12)
        p = merge({'body': T(0.09 * s, 0, bz, 5 + 3 * land, 5.5 * s, 9 * sn(t, 0.25)), 'top': R(3.5 * late, -4.5 * sn(t, -0.05), 0), 'ward': R(-4 + 4 * late, 2 * sn(t, 0.1), 0),
                   'armL': R(20 * sn(t, 0.25), -4, 0), 'foreL': R(-8 + 6 * s, 0, 0), 't1': R(-6 + 8 * late, 0, 12 * sn(t, 0.1)), 't2': R(8 * sn(t * 2), 0, 16 * s), 't3': R(10 * sn(t * 2, 0.2), 0, 20 * sn(t, -0.1)), 'eyeL': R(-4 + 9 * late), 'eyeR': R(-4 + 9 * bump((u - 0.2) % 1.0, 0, 0.22, 0.86)), 'stL': R(-3 + 8 * late, 3 * s, 0), 'stR': R(-3 + 8 * bump((u - 0.2) % 1.0, 0, 0.22, 0.86), 3 * s, 0),
                   'bear': T(0, 0, 0.12 * (1 - land), 0, 4 * s, 0), 'barmL': R(-30 + 22 * sn(t * 2)), 'barmR': R(-30 + 22 * sn(t * 2)), 'bhead': R(5 * sn(t * 2, 0.2)), 'tree': R(-4 + 11 * late, 6 * sn(t, -0.1), 0), 'brol': R(-4 + 10 * bump((u - 0.22) % 1.0, 0, 0.22, 0.86), 6 * sn(t, -0.14), 5 * s), 'tag': R(12 * late, 9 * s, 0)}, doors(OL - 14 * land, OR - 16 * late), bulb(), lids(-24 + 6 * land, -18 + 6 * land, 8))
        return stand(p, f, (0.02, o[1] + 0.42, o[2], o[3]), 9 * sn(t, -0.1))

    def attack(t):                                         # trunk up, trunk down, and the doors go bang
        w = bump(t, 0.0, 0.14, 0.32); k = seg(t, 0.15, 0.33) * (1 - seg(t, 0.55, 1.0)); shut = bump(t, 0.45, 0.54, 0.74); pop = bump(t, 0.33, 0.41, 0.60) + 0.35 * bump(t, 0.60, 0.65, 0.72); hit_ = bump(t, 0.32, 0.37, 0.55); sq = bump(t, 0.32, 0.37, 0.50); hop = 1.7 * bump(t, 0.41, 0.51, 0.64) + 0.5 * bump(t, 0.64, 0.69, 0.75)     # the trunk stays down and gives a little; what is loose on top jumps
        p = stand(merge({'body': T(0, 0.10 * w - 0.50 * k, 0.05 * w - 0.08 * k - 0.06 * hit_, -9 * w + 15 * k, 0, -10 * w + 12 * k), 'top': R(-6 * w + 9 * k), 'ward': R(-12 * w + 7 * k), 'armL': R(-62 * w + 10 * k, -16 * w, -14 * k), 'foreL': R(-20 * w, 0, -10 * k), 'fg1': R(0, 0, -16 * w + 14 * k), 'fg2': R(0, 0, 16 * w - 14 * k),
                      't1': R(-20 * w - 16 * k), 't2': R(-26 * k), 't3': R(-30 * k), 'eyeL': R(6 * w - 20 * k), 'eyeR': R(6 * w - 20 * k), 'barmL': R(-80 * w), 'barmR': R(-80 * w), 'tree': P((0, 0, 0.13 * hop), (-8 * w + 12 * k + 6 * hit_ - 5 * hop, 0, 0)), 'brol': P((0, 0, 0.10 * hop), (-8 * w + 14 * k + 6 * hit_ - 6 * hop, 0, 0)), 'bear': P((0, 0, 0.10 * hop)), 'glim': P(s=(1, 1, 1 + 0.9 * w))}, doors(OL + 8 * w - 148 * shut, OR + 14 * w - 122 * shut), bulb(1.0, None, 1.0 if t > 0.03 and t < 0.50 and int(t * 60) not in (4, 7, 8, 11) else 0.0, 1.0 if t > 0.06 and t < 0.54 and int(t * 60) not in (5, 9, 10, 13) else 0.0), lids(-34 + 54 * max(w, k), -28 + 48 * max(w, k), 24 * max(w, k))), {'legL': (-0.42 * k, 0.10 * bump(t, 0.15, 0.24, 0.33), 0)}, (0.38 * w + 0.40 * k, 0.78 * w - 0.92 * k, 2.95 * w - 0.112 * sq + 0.004, -62 * w))
        p['fistR'] = P(tuple(p['fistR'][:3]), tuple(p['fistR'][3:6]), (1 + 0.06 * sq, 1 + 0.06 * sq, 1 - 0.12 * sq)); p['flid'] = R(-13 * pop, 0, 3 * pop); p['fcl'] = P((0, -0.08 * pop, 0.10 * pop), (-16 * pop, 0, 0), (1, 1 + 0.25 * pop, 1 + 0.9 * pop)); return p

    def hit(t):
        k = bump(t, 0, 0.22, 1.0)
        return stand(merge({'body': T(0.04 * k, 0.16 * k, 0, -8 * k, 3 * k, 7 * k), 'top': R(-7 * k, 5 * k, 0), 'ward': R(-5 * k), 'stL': R(-14 * k), 'stR': R(-12 * k), 'eyeL': R(16 * k, 0, 12 * k), 'eyeR': R(18 * k, 0, -14 * k), 'armL': R(-16 * k, -12 * k, 0), 't1': R(-22 * k), 't2': R(-20 * k), 'bear': T(0, 0, 0.12 * k, -8 * k), 'barmL': R(-110 * k), 'barmR': R(-110 * k), 'tree': R(-14 * k, 10 * k, 0), 'brol': R(-12 * k, -10 * k, 0)}, doors(OL - 20 * k, OR - 40 * k), bulb(1 - 0.12 * k, 1 - 0.18 * k), lids(-34 + 46 * k, -28 + 10 * k, 14 * k)), None, (0, 0.10 * k, 0, -9 * k))

    def cast(t):                                           # everything in the wardrobe wants out at once
        q = 0.5 + 0.5 * sn(t * 2); z = sn(t * 8)
        return stand(merge({'body': T(0.012 * z, 0.06, 0.02 * q, -7), 'top': R(-3 + 1.2 * z, 1.2 * sn(t * 8, 0.3), 0), 'ward': R(-6 + 1.5 * z, 0.8 * z, 0), 'armL': R(-58 + 6 * sn(t), -26, 0), 'foreL': R(-18), 'armR': R(-58 + 6 * sn(t, 0.5), 26, 0), 'foreR': R(-14), 'fg1': R(0, 0, -14 + 8 * z), 'fg2': R(0, 0, 14 - 8 * z), 't1': R(-34 + 6 * sn(t * 4), 0, 20 * sn(t)), 't2': R(-40 + 10 * sn(t * 4, 0.2), 0, 20 * sn(t, -0.1)), 't3': R(-34 + 14 * sn(t * 4, 0.4), 0, 24 * sn(t, -0.2)),
                      'eyeL': R(2 + 4 * z), 'eyeR': R(2 - 4 * z), 'glim': P(s=(1.0, 1.1, 2.2 + 0.5 * q)), 'barmL': R(-120 + 14 * sn(t * 4)), 'barmR': R(-120 + 14 * sn(t * 4, 0.5)), 'bear': T(0, 0, 0.03 * abs(z))}, doors(OL + 6 + 4 * z, 138 - 5 * z), bulb(1.0, None, 1.0 if int(t * 24) % 5 else 0.0, 1.0 if int(t * 24 + 2) % 7 else 0.0), lids(-40 + 3 * z, -36 - 3 * z), junk(t, 4, 4)), None, None)

    def rage(t):
        s = sn(t * 2)
        return stand(merge({'body': T(0.05 * s, 0, 0.04 * abs(s), 3, 4 * s, 3 * sn(t)), 'top': R(2 * sn(t * 4), -4 * s, 0), 'ward': R(-4 + 3 * sn(t * 4)), 'armL': R(-30 + 14 * s, -10, 0), 't1': R(-16, 0, 16 * s), 't2': R(-12, 0, 20 * sn(t * 2, -0.1)), 't3': R(-10, 0, 24 * sn(t * 2, -0.2)), 'eyeL': R(-2, 0, 10 * s), 'eyeR': R(-2, 0, -10 * s), 'barmL': R(-100 + 20 * sn(t * 4)), 'barmR': R(-100 + 20 * sn(t * 4, 0.5)), 'glim': P(s=(1, 1, 1.7 + 0.4 * sn(t * 4)))},
                     doors(132 + 26 * sn(t * 2), 112 + 26 * sn(t * 2)), bulb(1.0, None, 1.0 if int(t * 20) % 4 < 2 else 0.0, 1.0 if int(t * 20 + 1) % 5 < 3 else 0.0), lids(4, 6, 20), junk(t, 2, 6)), None, (0.05, -0.12, 0.55 * max(0.0, s), -16 * max(0.0, s)))
    m.clip('idle', 4.0, idle, True); m.clip('move', 0.8, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)

    def last(t):                                           # the lights go first
        fl = 1.0 if t < 0.05 else (0.15 if int(t * 60) % 2 else 1.0) if t < 0.22 else 0.001
        return merge({'body': R(-7 * bump(t, 0, 0.1, 0.24), 5 * sn(t * 7) * (1 - seg(t, 0, 0.25)), 0), 'doorL': R(0, 0, OL + 14 * seg(t, 0.1, 0.4)), 'doorR': R(0, 0, -(OR + 30 * seg(t, 0.12, 0.45))), 'lidL': R(-34 + 50 * bump(t, 0.02, 0.08, 0.14) + 80 * seg(t, 0.24, 0.5)), 'lidR': R(-28 + 74 * seg(t, 0.2, 0.42)), 'bulbL': P(s=fl), 'bulbR': P(s=fl), 'hotL': P(s=1.0 if t < 0.04 else 0.001), 'hotR': P(s=1.0 if 0.02 < t < 0.07 else 0.001), 'glim': P(s=max(0.001, 1 - seg(t, 0.2, 0.5))), 't1': R(-20 * bump(t, 0, 0.15, 0.5) + 14 * seg(t, 0.4, 0.7)), 't2': R(10 * seg(t, 0.4, 0.7)), 'barmL': R(-120 * bump(t, 0.05, 0.25, 0.62)), 'barmR': R(-120 * bump(t, 0.05, 0.25, 0.62)), 'fg1': R(0, 0, -30 * seg(t, 0.3, 0.6)), 'fg2': R(0, 0, 34 * seg(t, 0.3, 0.6))})
    scatter2(m, {'body': ((0, 0.45, 0.10), (4, -6, 8), 0.20, 0.50), 'top': ((0.15, 0.75, 1.10), (-12, 14, -18), 0.24, 0.56), 'ward': ((0.05, -1.15, 0.42), (-58, 6, -8), 0.18, 0.48, dict(hop=0.08)), 'drag': ((0.70, 3.05, 0.01), (42, 0, -14), 0.16, 0.40, dict(hop=0.0)), 'legL': ((1.25, 0.1, 0.62), (0, 32, 26), 0.18, 0.40), 'legR': ((-1.25, 0.1, 0.62), (0, -30, -24), 0.18, 0.40),
                 'armL': ((1.55, 0.35, 1.05), (10, 24, 20), 0.18, 0.48), 'foreL': ((2.35, 0.0, 0.42), (6, 10, 28), 0.18, 0.44), 'handL': ((2.55, -0.75, 0.30), (-4, 0, 30), 0.2, 0.46), 'armR': ((-1.55, 0.35, 1.0), (8, -26, -16), 0.16, 0.46), 'foreR': ((-2.45, 0.45, 0.32), (-34, -8, -20), 0.16, 0.42), 'fistR': ((-2.65, -0.85, 0.37), (-88, 0, -26), 0.14, 0.42, dict(hop=0.12)),
                 'stL': ((1.45, -0.5, 1.05), (38, 16, 14), 0.24, 0.60), 'stR': ((-1.4, -0.5, 1.0), (30, -18, -10), 0.22, 0.58), 'tree': ((0.75, 1.2, 1.0), (-52, 40, 0), 0.26, 0.62), 'brol': ((-1.5, 1.35, 0.8), (-10, -40, 0), 0.26, 0.66), 'bear': ((0.05, 0.05, 1.62), (-6, 5, 10), 0.34, 0.66, dict(arc=0.45, hop=0.10))}, 2.0, extra=last)
    LAMP_ = [(0.055, 0.014, 0.004), (0.42, 0.085, 0.008), (0.95, 0.34, 0.03), (1.10, 0.66, 0.12), (1.20, 0.95, 0.42), (1.45, 1.38, 1.15)]
    m.post = lambda path: (spectral(path, 'lamp_', [LAMP_]), check)[1](m, [('foreR', 'fistR', GRIP)], {'legL': [(1.13, 0.46, 0), (1.13, -1.0, 0)], 'legR': [(-1.13, 0.46, 0), (-1.13, -1.04, 0)], 'fistR': [(-2.21, -0.54, 0), (-2.21, -1.52, 0)]}, 4.4)
