# The Endgame is 3D, real look: the kit behind the animal critters (blender-real/critters_farms.py, critters_wall.py,
# critters_fen.py: cow, pig, hen, rat, the Evil Cow, the fen steer, the fen Minotaur). Not a script to run.
#
# It stands on riders_kit.py (read-only, imported whole: Kit, ring, crom, chain, assemble, the rig and clip code of
# the toon scripts) and adds:
#   Trunk, Snout          a body or a head as a table of cross-sections, with points and normals on its surface
#   two_tone()            cuts a part along the edge of a coat patch and gives the patch its own material (the role
#                         the engine recolours), so a patch has a clean outline however coarse the mesh is
#   tuft(), cloven()      locks of hair in a fan; a split hoof
#   Bovine                one head of cattle from parameters: the cow, the Evil Cow and the fen steer are this
#   gait(), stand()       a planted, weighted walk for one-bone legs; a pose lifted so its lowest hoof is on the ground
#   finish()              exports to a scratch folder, compares the GLB with its toon twin (nodes, bones, clips and
#                         their lengths, empties), and only then copies it into assets-real/
#   preview()             contact sheets in common_real's daylight studio
#
# Poses, as in the toon scripts: rotations about the armature's REST axes (+X forward, +Y left, +Z up), applied in
# order: ('y', +30) pitches nose-down / swings a hanging limb back, ('x', +30) rolls to the right side (left side
# up), ('z', +30) turns left; 't' is an offset in rest space.

import json
import shutil
import struct
import tempfile
from mathutils import noise

from riders_kit import *  # noqa: F401,F403
import riders_kit as RK  # noqa: E402

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


def flag(name):
    return name in ARGV


# ------------------------------------------------------------------------------------------------ sections

class Trunk:
    """A body along +X: rows = [(x, top, bottom, half-width, pinch of the top)] back to front."""

    def __init__(self, rows, p=2.25, mid=0.47, n=14):
        self.rows, self.p, self.mid, self.n = rows, p, mid, n

    def at(self, x):
        top, bot, hw, pinch = crom(self.rows, x)
        zc = bot + self.mid * (top - bot)
        return zc, top - zc, zc - bot, hw, pinch

    def ring(self, x, n=None, off=0.0, a0=None, a1=None):
        """Angles: 0 = its left side, 90 = the spine, 270 = the belly."""
        zc, up, dn, hw, pinch = self.at(x)
        return ring((x, 0, zc), Y, Z, hw + off, up + off, n=n or self.n, rv_dn=dn + off, p=self.p, pinch=pinch, a0=a0, a1=a1)

    def pt(self, x, a, off=0.0):
        return self.ring(x, n=2, off=off, a0=a, a1=a)[0]

    def nrm(self, x, a):
        return (self.pt(x, a, 0.2) - self.pt(x, a, 0.0)).normalized()

    def rings(self, xs=None, **kw):
        return [self.ring(x, **kw) for x in (xs or [r[0] for r in self.rows])]


class Snout:
    """A head along T from A: rows = [(s, half-width, radius toward U (the forehead), radius toward the jaw)]."""

    def __init__(self, A, T, rows, p=2.4, n=10):
        self.A = V(A)
        self.T = V(T).normalized()
        self.U = V((-self.T.z, 0, self.T.x))          # T turned a quarter up: the forehead's side
        self.rows, self.p, self.n = rows, p, n

    def ring(self, s, n=None, off=0.0, a0=None, a1=None):
        """Angles: 0 = its left, 90 = the forehead, 270 = the jaw."""
        hw, up, dn = crom(self.rows, s)
        return ring(self.A + self.T * s, Y, self.U, hw + off, up + off, n=n or self.n, rv_dn=dn + off, p=self.p, a0=a0, a1=a1)

    def pt(self, s, a, off=0.0):
        return self.ring(s, n=2, off=off, a0=a, a1=a)[0]

    def nrm(self, s, a):
        return (self.pt(s, a, 0.2) - self.pt(s, a, 0.0)).normalized()

    def side(self, s, deg, sgn, off=0.0):
        """A point `deg` degrees down from the forehead line on the left (sgn = 1) or right (-1) side."""
        return self.pt(s, 90 - sgn * deg, off)

    def rings(self, ss, **kw):
        return [self.ring(s, **kw) for s in ss]


# ------------------------------------------------------------------------------------------------ coat patches

def blotch(seed=0.0, sx=0.21, sy=0.26, sz=0.30, bias=0.0):
    """A soft noise field for big coat patches: f(co) > 0 inside a patch."""
    def f(co):
        return noise.noise(V((co.x * sx + 3.1 + seed, co.y * sy + seed * 0.37, co.z * sz + 1.7 - seed * 0.61)),
                           noise_basis='PERLIN_NEW') + bias
    return f


def two_tone(kit, P, m2, f, snap=0.18):
    """Cuts part P along the line f(co) = 0 and gives the faces where f > 0 the material m2 (a second slot on the
    part's mesh). The cut follows the line across the faces, so the patch has a clean edge on a coarse mesh."""
    ob = P['ob']
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    val = {v: f(v.co) for v in bm.verts}
    # a crossing close to a vertex: the line is taken through that vertex (no sliver faces)
    zero = set()
    for e in bm.edges:
        a, b = e.verts
        fa, fb = val[a], val[b]
        if fa * fb < 0:
            t = fa / (fa - fb)
            if t < snap:
                zero.add(a)
            elif t > 1 - snap:
                zero.add(b)
    for v in zero:
        val[v] = 0.0
    on = set(zero)
    for e in list(bm.edges):
        a, b = e.verts
        fa, fb = val[a], val[b]
        if fa * fb >= 0:
            continue
        t = fa / (fa - fb)
        pa, pb = a.co.copy(), b.co.copy()
        ne, nv = bmesh.utils.edge_split(e, a, 0.5)
        nv.co = pa + (pb - pa) * t
        val[nv] = 0.0
        on.add(nv)

    def sides(vs):
        return any(val[v] > 0 for v in vs), any(val[v] < 0 for v in vs)
    # join the points of the line across each face: a cut where one side of it is patch and the other is coat
    todo = list(bm.faces)
    while todo:
        fc = todo.pop()
        loop = list(fc.verts)
        idx = [i for i, v in enumerate(loop) if v in on]
        cut = None
        for x in range(len(idx)):
            for y in range(x + 1, len(idx)):
                ia, ib = idx[x], idx[y]
                s1, s2 = loop[ia + 1:ib], loop[ib + 1:] + loop[:ia]
                if not s1 or not s2:
                    continue
                p1, n1 = sides(s1)
                p2, n2 = sides(s2)
                if (p1 and not n1 and n2 and not p2) or (n1 and not p1 and p2 and not n2):
                    cut = (loop[ia], loop[ib])
                    break
            if cut:
                break
        if cut:
            try:
                nf, nl = bmesh.utils.face_split(fc, cut[0], cut[1])
            except Exception:
                nf = None
            if nf:
                todo += [fc, nf]
    slot = len(me.materials)
    for face in bm.faces:
        tot = sum(val[v] for v in face.verts)
        if tot > 0 or (tot == 0 and f(face.calc_center_median()) > 0):
            face.material_index = slot
    bm.to_mesh(me)
    bm.free()
    me.materials.append(kit.material(m2))
    for p in me.polygons:
        p.use_smooth = True
    weigh(ob, P['w'])
    return P


# ------------------------------------------------------------------------------------------------ small forms

def tuft(k, base, d, m, w, count=5, L=0.6, spread=0.5, width=0.14, thick=0.07, droop=0.25, seed=0.0, **kw):
    """A fan of locks from base along d (a forelock, a tail switch, a beard). spread: how far the tips part."""
    base, d = V(base), V(d).normalized()
    a = d.orthogonal().normalized()
    b = d.cross(a)
    for i in range(count):
        t = math.tau * (i + 0.5 * (seed % 1)) / count + seed
        out = (a * math.cos(t) + b * math.sin(t)) * (spread if count > 1 else 0.0)
        Li = L * (0.8 + 0.35 * (0.5 + 0.5 * math.sin(i * 2.3 + seed * 5)))
        pts = [base + out * 0.12, base + d * (0.35 * Li) + out * 0.42, base + d * (0.72 * Li) + out * 0.8 - Z * (droop * 0.4 * Li),
               base + d * Li + out - Z * (droop * Li)]
        ref = out if out.length > 1e-4 else a
        k.lock(pts, width, thick, m, w, n=5, ref=ref, **kw)


def cloven(k, c, m, w, L=0.44, wd=0.2, h=0.44, gap=0.045, splay=0.03, **kw):
    """A split hoof standing at c (the middle of its sole): two claws, each a short flared wedge, the toes forward."""
    c = V(c)
    for s in (1, -1):
        y = (gap + wd * 0.5) * s
        rows = [((c.x - 0.02, c.y + y * 0.9, h), L * 0.62, wd * 0.50),
                ((c.x + 0.04, c.y + y, h * 0.45), L * 0.80, wd * 0.56),
                ((c.x + 0.10, c.y + y + splay * s, 0.0), L * 0.92, wd * 0.60)]
        kw.setdefault('sharp', 42)
        k.limb(rows, m, w, n=6, cap1='flat', **kw)


def disc(pts, flip=False):
    """A flat fan over a closed loop of points (a cap of another material)."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    c = bm.verts.new(sum((V(p) for p in pts), V((0, 0, 0))) / len(pts))
    n = len(vs)
    for i in range(n):
        a, b = vs[i], vs[(i + 1) % n]
        bm.faces.new((b, a, c) if flip else (a, b, c))
    return bm


# ------------------------------------------------------------------------------------------------ cattle

# the trunk, back to front: (x, top, bottom, half-width, pinch of the top)
COW_TRUNK = [
    (-4.42, 5.28, 4.55, 0.34, 0.00),     # the pin bones under the tail head
    (-4.18, 5.60, 3.85, 1.02, 0.08),
    (-3.60, 5.72, 3.02, 1.52, 0.18),     # the rump: wide, flat on top, square
    (-2.90, 5.70, 2.58, 1.74, 0.22),     # the hooks (hip bones)
    (-2.00, 5.56, 2.28, 1.92, 0.34),
    (-1.00, 5.50, 2.12, 2.02, 0.40),     # the belly at its deepest
    (0.00, 5.50, 2.20, 1.94, 0.46),
    (1.00, 5.58, 2.38, 1.70, 0.54),      # the heart girth
    (1.85, 5.76, 2.52, 1.42, 0.66),      # the withers
    (2.55, 5.52, 2.72, 1.16, 0.56),
    (3.05, 5.05, 3.02, 0.84, 0.36),      # the brisket
    (3.36, 4.58, 3.52, 0.40, 0.15),
]
# the neck, chest to poll: (q, x, z, half-width, radius up to the crest, radius down to the throat)
COW_NECK = [
    (0.00, 2.40, 4.36, 1.04, 1.16, 1.36),
    (0.30, 3.02, 4.72, 0.84, 0.92, 1.16),
    (0.62, 3.62, 5.14, 0.66, 0.70, 0.90),
    (1.00, 4.22, 5.58, 0.56, 0.54, 0.64),
]
# the head from the poll down the face to the lips: (s, half-width, radius to the forehead, radius to the jaw)
COW_HEAD_A = (4.26, 0, 6.02)
COW_HEAD_T = (0.72, 0, -0.69)
COW_HEAD = [
    (-0.22, 0.30, 0.24, 0.30),
    (0.00, 0.66, 0.42, 0.62),            # the poll: a wide flat forehead
    (0.36, 0.76, 0.46, 0.88),            # the eyes: widest, the jaw deep
    (0.82, 0.66, 0.42, 0.82),
    (1.30, 0.52, 0.38, 0.62),            # the bridge of the nose
    (1.74, 0.50, 0.36, 0.50),
    (2.08, 0.57, 0.36, 0.48),            # the muzzle flares
    (2.30, 0.53, 0.31, 0.42),
    (2.44, 0.30, 0.16, 0.22),
]
# legs: (z, x, y, half-length fore and aft, half-width)
COW_FORE = [
    (4.80, 1.86, 0.66, 0.50, 0.24),
    (4.10, 2.08, 0.84, 0.74, 0.42),      # the shoulder
    (3.52, 2.20, 0.96, 0.70, 0.43),      # the point of the shoulder
    (3.05, 2.04, 1.04, 0.58, 0.39),      # the elbow
    (2.50, 2.07, 1.08, 0.44, 0.33),      # the forearm
    (1.86, 2.14, 1.05, 0.37, 0.315),     # the knee
    (1.56, 2.12, 1.05, 0.275, 0.245),
    (1.15, 2.10, 1.05, 0.245, 0.22),     # the cannon
    (0.80, 2.10, 1.05, 0.30, 0.27),      # the fetlock
    (0.42, 2.19, 1.05, 0.30, 0.29),      # the coronet
]
COW_HIND = [
    (5.05, -3.10, 0.92, 0.95, 0.32),
    (4.42, -3.02, 1.22, 1.28, 0.55),     # the thigh
    (3.80, -2.86, 1.27, 1.22, 0.56),
    (3.30, -2.66, 1.23, 0.96, 0.50),     # the stifle
    (2.76, -3.00, 1.14, 0.58, 0.38),     # the gaskin
    (2.26, -3.42, 1.08, 0.41, 0.295),    # the hock
    (1.96, -3.35, 1.07, 0.30, 0.25),
    (1.40, -3.21, 1.06, 0.255, 0.22),    # the cannon
    (0.85, -3.09, 1.06, 0.30, 0.27),     # the fetlock
    (0.42, -2.97, 1.06, 0.30, 0.29),
]
COW_HOOF_X = {'F': 2.24, 'H': -2.92}
COW_LEG_Y = 1.055


class Bovine:
    """One head of cattle, modelled in the cow's own units (5.7 at the withers, hooves at x = 2.1 and -3.0), then
    scaled by the caller (scale_rig). W: the bones to hang it on:
        trunk     a bone, or (rear bone, front bone) to build it in two halves that meet on x = 0 (the Evil Cow)
        neck      [bone at the chest, ..., bone at the poll] (blended along the neck)
        head, tail, tail_from (the bone the tail hangs from)
        leg       {'FL': (leg bone, the bone above it), ...}
    o: the options (see DEFAULTS)."""

    DEFAULTS = dict(
        ox=0.0,                    # shifts the whole animal along x
        lx=1.0,                    # stretches the trunk about its middle
        wy=1.0,                    # widens the trunk
        coat='fur', patch=None,    # patch = (material, f(co) > 0) over the trunk, neck and upper legs
        head='fur_head', blaze=None, forelock='fur_spot', switch='fur_dark', sock=None, sock_z=1.9,
        muzzle='muzzle', udder='skin_udder', udder_k=1.0, horn='horn', hoof='hoof', ear_in='ear_in',
        eye='eye', eye_hi='eye_hi', sclera=None,
        horns=None,                # [(x, y, z, r)] from the poll, the left one
        neck_k=1.0, hump=0.0, dewlap=1.0, head_k=1.0, leg_k=1.0, tint=None, seam=None,
    )

    def __init__(self, k, W, **o):
        self.k, self.W = k, W
        self.o = dict(self.DEFAULTS)
        self.o.update(o)
        o = self.o
        xc = -0.5
        self.fx = lambda x: (x - xc) * o['lx'] + xc + o['ox']
        self.dF = self.fx(2.1) - 2.1            # the forehand moves as one
        self.dH = self.fx(-3.0) + 3.0           # and the quarters
        rows = [(self.fx(x), top + o['hump'] * math.exp(-((x - 1.7) / 0.9) ** 2), bot, hw * o['wy'], pinch)
                for x, top, bot, hw, pinch in COW_TRUNK]
        self.trunk = Trunk(rows, p=2.35, mid=0.47, n=12)
        self.head = None
        self.tint = o['tint'] or (lambda co: 1.0)

    # ---- where things are

    def F(self, x, y, z):
        return V((x + self.dF, y, z))

    def H(self, x, y, z):
        return V((x + self.dH, y, z))

    # ---- parts

    def build_trunk(self):
        k, o, W, T = self.k, self.o, self.W, self.trunk
        xs = [r[0] for r in T.rows]
        coat = o['coat']
        parts = []
        if isinstance(W['trunk'], tuple):
            rear, front = W['trunk']
            xr = [x for x in xs if x < -0.05] + [0.0]
            xf = [0.0] + [x for x in xs if x > 0.05]
            parts.append(k.loft(T.rings(xr), coat, rear, cap1='flat', soft='b', tint=self.tint, sharp=62))
            parts.append(k.loft(T.rings(xf), coat, front, cap0='flat', soft='b', tint=self.tint, sharp=62))
            if o['seam']:
                # the two faces of the cut, hidden inside the other half until the halves part
                r0 = T.ring(0.0, off=-0.02)
                k.add(disc([p + V((0.012, 0, 0)) for p in r0]), o['seam'], rear, cull=False, closed=False)
                k.add(disc([p - V((0.012, 0, 0)) for p in r0], flip=True), o['seam'], front, cull=False, closed=False)
        else:
            parts.append(k.loft(T.rings(xs), coat, W['trunk'], soft='b', tint=self.tint))
        # the hooks and the pin bones: the square, bony quarters of a cow
        wr = W['trunk'][0] if isinstance(W['trunk'], tuple) else W['trunk']
        wf = W['trunk'][1] if isinstance(W['trunk'], tuple) else W['trunk']
        for s in (1, -1):
            hk = T.pt(self.fx(-2.95), 90 - s * 48, -0.36)
            parts.append(k.ball(hk, (0.66, 0.42, 0.40), coat, wr, rot=(0, 0, 12 * s), seg=(6, 4), soft=('b', 0.45), tint=self.tint))
        self.hide = parts
        return parts

    def neck_at(self, q):
        o = self.o
        x, z, hw, rv, dn = crom(COW_NECK, q)
        x2, z2 = crom(COW_NECK, min(q + 0.02, 1.0))[:2]
        x1, z1 = crom(COW_NECK, max(q - 0.02, 0.0))[:2]
        t = V((x2 - x1, 0, z2 - z1)).normalized()
        perp = V((-t.z, 0, t.x))
        nk = o['neck_k']
        return self.F(x, 0, z), t, perp, hw * nk, rv * (nk + o['hump'] * 0.5 * (1 - q)), dn * nk

    def neck_w(self):
        W = self.W
        bones = W['neck']
        a = along(self.F(2.3, 0, 4.3), self.F(4.3, 0, 5.65))
        if len(bones) == 3:
            return chain([bones[0], (0.22, 0.20), bones[1], (0.86, 0.14), bones[2]], axis=a)
        j = W.get('neck_joint', (0.55, 0.32))
        return chain([bones[0], j, bones[1]], axis=a)

    def build_neck(self):
        k, o = self.k, self.o
        w = self.neck_w()
        pts, rad = [], []
        for q in (0.0, 0.3, 0.62, 1.0):
            c, t, perp, hw, rv, dn = self.neck_at(q)
            pts.append(c)
            rad.append((hw, rv, dn))
        self.hide.append(k.tube(pts, rad, o['coat'], w, n=8, ref=V((-0.55, 0, 1)), p=2.2, soft='b', tint=self.tint))
        # the dewlap: a fold of loose hide from the throat to the brisket
        if o['dewlap'] > 0:
            dk = o['dewlap']
            dl = [self.F(3.95, 0, 4.80), self.F(3.55, 0, 4.12 - 0.06 * dk), self.F(3.22, 0, 3.52 - 0.14 * dk),
                  self.F(3.00, 0, 3.06 - 0.14 * dk), self.F(2.70, 0, 2.90)]
            self.hide.append(k.tube(dl, [(0.14, 0.18), (0.18, 0.36 * dk), (0.24, 0.42 * dk), (0.30, 0.36 * dk), (0.34, 0.2)],
                                    o['coat'], w, n=6, ref=V((1, 0, -0.5)), soft='b', tint=self.tint))

    def build_head(self):
        k, o, W = self.k, self.o, self.W
        hk = o['head_k']
        rows = [(s * hk, hw * hk, up * hk, dn * hk) for s, hw, up, dn in COW_HEAD]
        Hd = self.head = Snout(self.F(*COW_HEAD_A), COW_HEAD_T, rows, p=2.5, n=10)
        hb = W['head']
        hm = o['head']
        face = lambda co: 1.0 - 0.10 * sstep(((co - Hd.A).dot(Hd.T) - 1.2 * hk) / (0.7 * hk))
        k.loft(Hd.rings([s * hk for s in (-0.22, 0.0, 0.36, 0.82, 1.30, 1.74)]), hm, hb, cap1=None, soft='b', tint=face, closed=False)
        k.loft(Hd.rings([s * hk for s in (1.74, 2.08, 2.30, 2.44)]), o['muzzle'], hb, cap0=None, soft='b', closed=False,
               tint=lambda co: 1.0 - 0.25 * sstep(((co - Hd.A).dot(Hd.T) - 2.2 * hk) / (0.25 * hk)))
        if o['blaze']:
            rr = []
            for s, wd in ((-0.02, 20), (0.30, 34), (0.70, 22), (1.10, 12), (1.45, 15), (1.72, 30)):
                rr.append([Hd.pt(s * hk, 90 + wd * j / 2, 0.014) for j in (-2, -1, 0, 1, 2)])
            k.sheet(rr, 0.03, o['blaze'], hb, cull=False, closed=False)
        for s in (1, -1):
            # the cheek and the brow over the eye
            k.ball(Hd.side(0.52 * hk, 112, s, -0.16 * hk), (0.40 * hk, 0.16 * hk, 0.42 * hk), hm, hb, rot=(0, 44, 0), seg=(6, 4), soft='b', tint=0.97)
            ep = Hd.side(0.40 * hk, 58, s, -0.045 * hk)
            k.ball(ep, (0.135 * hk, 0.10 * hk, 0.135 * hk), o['eye'], hb, seg=(6, 4), cull=False)
            if o['sclera']:
                k.ball(ep - Hd.T * (0.035 * hk) - Y * (0.012 * s), (0.125 * hk, 0.085 * hk, 0.12 * hk), o['sclera'], hb, seg=(6, 4), cull=False)
            k.ball(ep + Hd.U * (0.125 * hk) - Hd.T * 0.02 - Y * (0.03 * s), (0.22 * hk, 0.10 * hk, 0.08 * hk), hm, hb, rot=(0, 44, 0), seg=(5, 3), soft=('b', 0.15))
            k.ball(ep - Hd.U * (0.10 * hk) + Hd.T * 0.02, (0.17 * hk, 0.07 * hk, 0.06 * hk), hm, hb, rot=(0, 44, 0), seg=(5, 3), soft=('b', 0.15), tint=0.9)
            if o['eye_hi']:
                k.ball(ep + V((0.04 * hk, 0.075 * hk * s, 0.045 * hk)), 0.024 * hk, o['eye_hi'], hb, seg=(4, 3), cull=False)
            # nostrils: dark commas on the corners of the wet nose; the line of the mouth
            k.ball(Hd.side(2.30 * hk, 42, s, -0.02), (0.085 * hk, 0.06 * hk, 0.12 * hk), 'nostril', hb, rot=(0, 44, 22 * s), seg=(5, 3), cull=False)
            lp = [Hd.side(sv * hk, a, s, 0.006) for sv, a in ((1.78, 128), (2.02, 132), (2.26, 138), (2.40, 150))]
            k.strap(lp, Y * s, 0.04 * hk, 0.014, 'nostril', hb, cull=False)
            # ears: big soft leaves held out sideways under the horns
            eb = Hd.A + Hd.T * (0.20 * hk) + Hd.U * (0.10 * hk) + Y * (0.60 * hk * s)
            ed = V((-0.22, 1.0 * s, 0.10)).normalized()
            fc = V((0.82, 0.25 * s, -0.5)).normalized()
            L = 0.98 * hk
            k.tube([eb - ed * 0.10, eb + ed * (0.25 * L), eb + ed * (0.60 * L), eb + ed * (0.90 * L)],
                   [(0.10 * hk, 0.09 * hk), (0.25 * hk, 0.075 * hk), (0.27 * hk, 0.055 * hk), (0.14 * hk, 0.035 * hk)], hm, hb, n=7, ref=fc,
                   cap1=eb + ed * (1.05 * L), soft=('b', 0.15), tint=0.95)
            if o['ear_in']:
                k.tube([eb + ed * (0.24 * L) + fc * 0.062 * hk, eb + ed * (0.62 * L) + fc * 0.046 * hk], [(0.16 * hk, 0.03), (0.17 * hk, 0.02)],
                       o['ear_in'], hb, n=5, ref=fc, cap0=eb + ed * (0.06 * L) + fc * 0.05 * hk, cap1=eb + ed * (0.92 * L) + fc * 0.03 * hk)
            # horns
            if o['horns']:
                hb0 = Hd.A + Hd.T * (-0.02 * hk) + Hd.U * (0.20 * hk)
                hp = [hb0 + V((x, y * s, z)) for x, y, z, r in o['horns']]
                hr = [r for x, y, z, r in o['horns']]
                tipk = len(hp) - 1
                k.tube(hp[:-1], hr[:-1], o['horn'], hb, n=7, ref=X, cap1=hp[-1],
                       tint=lambda co, a=hp[0], b=hp[-1]: lerp(1.0, 0.42, sstep(((co - a).length / max((b - a).length, 1e-3) - 0.55) / 0.45)))
        # the poll: a ridge between the horns, and a forelock falling over the forehead
        k.ball(Hd.A + Hd.U * (0.30 * hk) - Hd.T * 0.03, (0.26 * hk, 0.56 * hk, 0.22 * hk), hm, hb, rot=(0, 44, 0), seg=(6, 4), soft='b')
        if o['forelock']:
            for j, (dy, L, a) in enumerate(((0.0, 0.40, 0.0), (0.20, 0.30, 0.5), (-0.20, 0.27, -0.5))):
                b0 = Hd.A + Hd.U * (0.50 * hk) - Hd.T * (0.10 * hk) + Y * (dy * hk)
                pts = [b0, Hd.pt(0.10 * hk, 90 - dy * 130, 0.10 * hk), Hd.pt((0.10 + L * 0.55) * hk, 90 - (dy + a * 0.3) * 150, 0.08 * hk),
                       Hd.pt((0.10 + L) * hk, 90 - (dy + a * 0.5) * 150, 0.035 * hk)]
                k.lock(pts, 0.17 * hk, 0.08 * hk, o['forelock'], hb, n=5, ref=Hd.U)
        return Hd

    def leg_w(self, n):
        bone, above = self.W['leg'][n]
        piv = 3.55 if n[0] == 'F' else 3.95
        return chain([bone, (piv, 0.48), above])

    def build_legs(self):
        k, o = self.k, self.o
        lk = o['leg_k']
        for n in ('FL', 'FR', 'HL', 'HR'):
            s = 1 if n[1] == 'L' else -1
            fore = n[0] == 'F'
            rows = COW_FORE if fore else COW_HIND
            dx = self.dF if fore else self.dH
            w = self.leg_w(n)
            yk = o['wy'] if True else 1.0
            ring_rows = [((x + dx, y * s * (yk if z > 3.0 else 1.0), z), rx * (lk if z < 3.2 else 1.0), ry * (lk if z < 3.2 else 1.0))
                         for z, x, y, rx, ry in rows]
            if o['sock']:
                cut = max(i for i, r in enumerate(rows) if r[0] >= o['sock_z'])
                self.hide.append(k.limb(ring_rows[:cut + 1], o['coat'], w, n=8, soft='b', tint=self.tint, cap1=None, closed=False))
                k.limb(ring_rows[cut:], o['sock'], w, n=8, soft='b', cap0=None, closed=False)
            else:
                self.hide.append(k.limb(ring_rows, o['coat'], w, n=8, soft='b', tint=self.tint))
            bone = self.W['leg'][n][0]
            hx = COW_HOOF_X[n[0]] + dx
            cloven(k, (hx, COW_LEG_Y * s, 0), o['hoof'], bone, L=0.46 * lk, wd=0.22 * lk)

    def build_udder(self):
        k, o = self.k, self.o
        uk = o['udder_k']
        if uk <= 0:
            return
        wr = self.W['trunk'][0] if isinstance(self.W['trunk'], tuple) else self.W['trunk']
        c = self.H(-2.25 + 3.0 - 3.0, 0, 2.55)
        k.ball(c, (1.05 * uk, 0.86 * uk, 0.72 * uk), o['udder'], wr, seg=(8, 5), soft=('u', 0.2),
               tint=lambda co: lerp(0.82, 1.0, sstep((2.7 - co.z) / 0.6)))
        for sx in (0.42, -0.36):
            for sy in (0.36, -0.36):
                t0 = c + V((sx * uk, sy * uk, -0.55 * uk))
                k.tube([t0 + Z * 0.12, t0 - Z * 0.12 * uk, t0 - Z * 0.36 * uk], [0.13 * uk, 0.10 * uk, 0.075 * uk], o['udder'], wr, n=5, ref=X,
                       soft=('u', 0.2), tint=0.9)

    def build_tail(self):
        k, o, W = self.k, self.o, self.W
        T = self.trunk
        x0 = self.fx(-4.30)
        top = T.at(self.fx(-4.2))[0] + T.at(self.fx(-4.2))[1]
        pts = [V((x0 + 0.20, 0, top - 0.02)), V((x0 - 0.14, 0, top - 0.06)), V((x0 - 0.36, 0, top - 0.62)), V((x0 - 0.44, 0, top - 1.6)),
               V((x0 - 0.46, 0, top - 2.5)), V((x0 - 0.45, 0, top - 3.05))]
        tw = chain([W['tail'], (x0 - 0.02, 0.16), W['tail_from']], axis='x')
        self.hide.append(k.tube(pts, [0.24, 0.22, 0.17, 0.13, 0.10, 0.09], o['coat'], tw, n=6, ref=X, soft='b', tint=self.tint))
        tip = pts[-1]
        # the switch
        for i, (dx, dy, L, wd) in enumerate(((0.0, 0.0, 1.05, 0.20), (0.07, 0.10, 0.92, 0.17), (0.07, -0.10, 0.86, 0.17),
                                             (-0.08, 0.06, 0.80, 0.16), (-0.07, -0.07, 0.96, 0.16))):
            b0 = tip + V((dx * 0.4, dy * 0.4, 0.22))
            lp = [b0, b0 + V((dx, dy, -0.30 * L)), b0 + V((dx * 1.6, dy * 1.7, -0.68 * L)), b0 + V((dx * 1.2, dy * 1.2, -L))]
            k.lock(lp, wd, 0.13, o['switch'], W['tail'], n=5, ref=V((dx, dy, 0)) if (dx or dy) else X)
        self.tail_tip = tip

    def patches(self):
        o = self.o
        if o['patch']:
            m2, f = o['patch']
            for P in self.hide:
                two_tone(self.k, P, m2, f)

    def build(self):
        self.build_trunk()
        self.build_neck()
        self.build_head()
        self.build_legs()
        self.build_udder()
        self.build_tail()
        self.patches()
        return self


def bovine_grade(sock_dark=0.0):
    """COLOR_0 for cattle: sun on the back, a paler belly, dust toward the hooves, the hide a little uneven."""
    def grade(co, n, m):
        g = 1.0
        hide = m.startswith('fur')
        if hide:
            g *= 0.94 + 0.08 * max(0.0, n.z)
            g *= 1.0 + 0.045 * math.sin(co.x * 2.1 + co.z * 1.6) * math.sin(co.y * 2.9 + co.x * 0.8)
            if sock_dark:
                g *= lerp(1.0 - sock_dark, 1.0, sstep((co.z - 0.9) / 1.2))
        if hide or m.startswith('hoof'):
            d = lerp(0.78, 1.0, sstep(co.z / 1.1))          # dust and mud on the feet
            return (g * d, g * d * 0.985, g * d * 0.95)
        if m.startswith('horn'):
            return g * (0.92 + 0.08 * max(0.0, n.z))
        return g
    return grade


# ------------------------------------------------------------------------------------------------ poses on the ground

def stand(ao, spec, pts, pad=0.0):
    """spec with its root lifted (or dropped) so the lowest of pts = {name: (bone, rest point)} is on the ground."""
    lift = -min(p.z for p in posed(ao, spec, pts).values()) + pad
    return merge(spec, {'root': {'t': (0, 0, lift)}})


def settle(ao, me_ob, spec):
    """A lying pose shifted up or down so the lowest point of the whole mesh just rests on the ground."""
    apply_pose(ao, spec)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = me_ob.evaluated_get(dg)
    me = ev.to_mesh()
    zmin = min((ev.matrix_world @ v.co).z for v in me.vertices)
    ev.to_mesh_clear()
    out = dict(spec)
    r = dict(out.get('root', {}))
    t = r.get('t', (0, 0, 0))
    r['t'] = (t[0], t[1], t[2] - zmin)
    out['root'] = r
    rest_pose(ao)
    return out


def leg_cycle(ph, duty, fwd, back, lift):
    """One leg of a walk: ph 0..1 from the moment the hoof lands. Returns (degrees forward of straight down, how far
    the leg is drawn up). On the ground for `duty` of the cycle, sweeping back at a steady speed; then picked up and
    swung forward."""
    ph %= 1.0
    if ph < duty:
        u = ph / duty
        # (a steady speed over the ground: the tangent of the angle falls evenly)
        tf, tb = math.tan(math.radians(fwd)), math.tan(math.radians(back))
        return math.degrees(math.atan(tf + (tb - tf) * u)), 0.0
    u = (ph - duty) / (1 - duty)
    e = 0.5 - 0.5 * math.cos(math.pi * u)
    return back + (fwd - back) * e, lift * math.sin(math.pi * u) ** 0.8


def gait(t, phases, duty, fwd, back, lift, fore_k=1.0):
    """Leg poses for a four-legged gait. phases: {'FL': 0.25, ...} (when each hoof lands)."""
    out = {}
    for n, p in phases.items():
        k = fore_k if n[0] == 'F' else 1.0
        a, h = leg_cycle(t - p, duty, fwd * k, back * k, lift)
        out['leg_' + n] = {'r': [('y', -a)], 't': (0, 0, h)}
    return out


def support(t, phases, duty):
    """How much each leg carries, 0..1 (full in the middle of its stance): for shifting the weight over it."""
    out = {}
    for n, p in phases.items():
        ph = (t - p) % 1.0
        out[n] = math.sin(math.pi * ph / duty) if ph < duty else 0.0
    return out


# ------------------------------------------------------------------------------------------------ export + check

def glb_json(path):
    with open(path, 'rb') as f:
        b = f.read()
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n].decode('utf8'))


def glb_facts(path):
    j = glb_json(path)
    nodes = j.get('nodes', [])
    joints = set()
    for s in j.get('skins', []):
        joints |= {nodes[i]['name'] for i in s['joints']}
    parent = {}
    for nd in nodes:
        for c in nd.get('children', []):
            parent[nodes[c]['name']] = nd['name']
    anims = {}
    keyed = {}
    for a in j.get('animations', []):
        mx = 0.0
        for s in a['samplers']:
            mx = max(mx, j['accessors'][s['input']]['max'][0])
        anims[a['name']] = round(mx, 4)
        ks = {}
        for c in a['channels']:
            ks.setdefault(nodes[c['target']['node']]['name'], set()).add(c['target']['path'])
        keyed[a['name']] = ks
    tris = 0
    mats = {}
    for m in j.get('meshes', []):
        for p in m['primitives']:
            acc = j['accessors'][p['indices']] if 'indices' in p else j['accessors'][p['attributes']['POSITION']]
            tris += acc['count'] // 3
            mn = j['materials'][p['material']]['name']
            mats[mn] = mats.get(mn, 0) + acc['count'] // 3
    lo, hi = [1e9] * 3, [-1e9] * 3
    for m in j.get('meshes', []):
        for p in m['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo = [min(lo[i], a['min'][i]) for i in range(3)]
            hi = [max(hi[i], a['max'][i]) for i in range(3)]
    empties = sorted(nd['name'] for nd in nodes if nd['name'] not in joints and 'mesh' not in nd and not nd.get('children')
                     and 'skin' not in nd)
    return dict(scene=[nodes[i]['name'] for i in j['scenes'][0]['nodes']], joints=joints, parent=parent, anims=anims, keyed=keyed,
                tris=tris, mats=mats, lo=lo, hi=hi, empties=empties, meshes=sorted(nd['name'] for nd in nodes if 'mesh' in nd))


def compare(real, toon):
    """What a real GLB lacks of its toon twin: [] when it carries the whole contract."""
    a, b = glb_facts(real), glb_facts(toon)
    bad = []
    if a['scene'] != b['scene']:
        bad.append('scene roots %s != %s' % (a['scene'], b['scene']))
    if a['meshes'] != b['meshes']:
        bad.append('mesh nodes %s != %s' % (a['meshes'], b['meshes']))
    if a['joints'] != b['joints']:
        bad.append('bones differ: missing %s, extra %s' % (sorted(b['joints'] - a['joints']), sorted(a['joints'] - b['joints'])))
    for bn in b['joints']:
        if a['parent'].get(bn) != b['parent'].get(bn):
            bad.append('bone %s hangs from %s, the toon from %s' % (bn, a['parent'].get(bn), b['parent'].get(bn)))
    if set(a['anims']) != set(b['anims']):
        bad.append('clips differ: missing %s, extra %s' % (sorted(set(b['anims']) - set(a['anims'])), sorted(set(a['anims']) - set(b['anims']))))
    for n, d in b['anims'].items():
        if n in a['anims'] and abs(a['anims'][n] - d) > 2e-3:
            bad.append('clip %s is %.4f s, the toon %.4f s' % (n, a['anims'][n], d))
    for n, ks in a['keyed'].items():
        miss = [bn for bn in a['joints'] if ks.get(bn, set()) != {'translation', 'rotation', 'scale'}]
        if miss:
            bad.append('clip %s does not key all of %s' % (n, sorted(miss)))
    if a['empties'] != b['empties']:
        bad.append('empties %s != %s' % (a['empties'], b['empties']))
    return bad, a, b


STAGE = os.path.abspath(arg('--stage') or os.path.join(tempfile.gettempdir(), 'endgame-critters-stage'))
DONE = []


def finish(file, objects, install=True):
    """Exports to the stage folder, checks the file against assets/<file>, and copies it to assets-real/ if it
    carries the toon twin's whole contract (and --no-install was not given)."""
    os.makedirs(STAGE, exist_ok=True)
    path = os.path.join(STAGE, file)
    cr.export_glb(path, objects, animations=True)
    toon = os.path.join(cr.ASSETS_TOON, file)
    bad, a, b = compare(path, toon)
    size = [round(a['hi'][i] - a['lo'][i], 2) for i in range(3)]
    print('[critters] %s: %d tris (toon %d), %d bytes, size x %.2f..%.2f up %.2f..%.2f side %.2f..%.2f (toon x %.2f..%.2f up ..%.2f side %.2f..%.2f)' % (
        file, a['tris'], b['tris'], os.path.getsize(path), a['lo'][0], a['hi'][0], a['lo'][1], a['hi'][1], a['lo'][2], a['hi'][2],
        b['lo'][0], b['hi'][0], b['hi'][1], b['lo'][2], b['hi'][2]))
    print('[critters] %s materials: %s' % (file, ', '.join('%s %d' % kv for kv in sorted(a['mats'].items()))))
    if bad:
        print('[critters] %s DOES NOT MATCH its toon twin, not installed:' % file)
        for x in bad:
            print('[critters]    ' + x)
    elif install and not flag('--no-install'):
        shutil.copyfile(path, os.path.join(cr.ASSETS_REAL, file))
        print('[critters] %s matches its toon twin: installed in assets-real/' % file)
    else:
        print('[critters] %s matches its toon twin (left in %s)' % (file, STAGE))
    DONE.append((file, a['tris'], bad))
    return not bad


# ------------------------------------------------------------------------------------------------ previews

def preview(out, name, ao, me_ob, target, dist, clips, close=None, turn_clip='idle', size=(560, 460)):
    """<name>_turn.png (eight sides and the game camera), <name>_poses.png (clips = [(clip, [frames])]),
    <name>_close.png (close = [(target, dist, yaw, pitch)])."""
    cr.preview_vertex_colors([me_ob])
    cr.studio(samples=24)
    shots = []
    for yaw, pitch in ((90, 8), (40, 14), (0, 8), (-50, 14), (-90, 8), (-140, 14), (180, 8), (60, 52)):
        shots.append(((lambda: set_action(ao, turn_clip, 0)), dict(target=target, dist=dist, yaw=yaw, pitch=pitch)))
    sheet(os.path.join(out, name + '_turn.png'), shots, cols=4, size=size)
    if clips:
        shots = []
        for cn, frames in clips:
            for f in frames:
                shots.append(((lambda cn=cn, f=f: set_action(ao, cn, f)), dict(target=target, dist=dist * 1.12, yaw=66, pitch=14)))
        sheet(os.path.join(out, name + '_poses.png'), shots, cols=4, size=size)
    if close:
        shots = [((lambda: set_action(ao, turn_clip, 0)), dict(target=t, dist=d, yaw=y, pitch=p)) for t, d, y, p in close]
        sheet(os.path.join(out, name + '_close.png'), shots, cols=len(close), size=(720, 620))
    set_action(ao, None, 0)
