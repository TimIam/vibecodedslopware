"""Second-edition creature kit for the beasts, bugs, birds and blobs (mon_beasts.py, mon_critters.py).

Sits on top of monlib.py and changes nothing in it: a model declared with @beast(...) is a ModelA, and this file
wraps monlib.build so that ModelA models go through build_a below; everybody else's go the old way.

What it adds to monlib's vocabulary
  surfaces    mat='fur' | 'hide' | 'chitin' ... writes the shared library's material name (srfw_fur: projected, no
              UVs; 'timber' writes srf_timber and carries UVs in metres). 'jelly' is see-through and takes vertex
              alpha. A fused skin may mix them: every face takes the material of the piece it came from.
  colour      pieces carry colour, tint mask and alpha per vertex; build_a adds cool occlusion, warm top light, worn
              light edges and dirt at the feet, so nothing is one flat value.
  m.shard     one lock of fur, feather, scale or leaf: a ridged, curved blade with a root, mid and tip colour.
  m.coat      covers the fused skin with shards that follow a flow field and take the skin's own paint.
  m.ctube     swept tube with per-point colour, squash, ridges and smooth weights along a bone chain.
  m.orb       an eye: pupil, lit iris, white, highlight, eyelids that can blink.
  m.plank     a worn, bevelled board with UVs along the grain.
  m.leg       a jointed leg (three bones: nm, nm2, nm3) solved by IK in every clip: feet stay where they are put
              while the body leans, crouches and recoils. A clip poses a foot with '#<leg>': P(loc=offset from
              rest, rot=paw rotation, s=(ik weight, 1, 1)); no key = planted; s=(0,1,1) = pose the bones by hand.
  m.spring    a bone that lags and swings after its parent (tails, ears, tongues, loot on strings), simulated over
              the baked clip; loops are run in until they repeat.

The GLB is written here directly (monlib's exporter path keeps floats everywhere and would not fit the budget):
same node layout, bone names, clips and _TINT attribute, with short normals and colours and byte weights.
"""
import json, struct
import numpy as np
import monlib
from monlib import *
from monlib import _rotm, _align, _outward, _reset, _ground, _clip_frames
rotm = _rotm

# mat key -> (material name, roughness, metallic, needs UVs)
SURF = {k: ('srfw_' + k, r, 0.0, False) for k, r in dict(
    fur=0.88, hide=0.78, skin=0.62, scales=0.42, feather=0.72, chitin=0.36, bone=0.6, leather=0.7, cloth=0.9,
    canvas=0.9, bark=0.9, moss=0.95, rust=0.8, wax=0.5, paper=0.85, iron=0.55, brass=0.42, gold=0.38, ice=0.2,
    mushroom_cap=0.6, rubber=0.7, snow=0.9, crystal=0.25, glass=0.2, paint_worn=0.6, leaf=0.8).items()}
SURF['timber'] = ('srf_timber', 0.82, 0.0, True)
SURF['jelly'] = ('aotd_jelly', 0.1, 0.0, False)
SURF['film'] = ('aotd_film', 0.3, 0.0, False)       # thin see-through membrane, both sides
SURF['sheet'] = ('srfw_canvas', 0.9, 0.0, False)


def smooth01(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def lerp(a, b, t):
    return a + (b - a) * t


def pulse(t, a, b, c, d):
    """0 until a, 1 between b and c, 0 after d."""
    return seg(t, a, b) * (1 - seg(t, c, d))


def snap(t, a, b):
    """0..1 fast out of the gate, over-shooting a little: a strike."""
    x = max(0.0, min(1.0, (t - a) / max(1e-6, b - a)))
    return 1 - (1 - x) ** 3


def hue(col, r=1.0, g=1.0, b=1.0):
    return (col[0] * r, col[1] * g, col[2] * b)


# outline of a shard: (t, half width, ridge height) rows, tip last
PROFILES = {
    'lock': ((0.0, 0.55, 0.5), (0.34, 1.0, 1.0), (0.72, 0.66, 0.7), (1.0, 0.0, 0.0)),
    'tuft': ((0.0, 0.7, 0.6), (0.4, 1.0, 1.0), (1.0, 0.0, 0.0)),
    'feather': ((0.0, 0.5, 0.6), (0.35, 0.95, 1.0), (0.75, 0.95, 0.7), (1.0, 0.25, 0.2)),
    'quill': ((0.0, 0.42, 0.5), (0.3, 0.86, 1.0), (0.62, 1.0, 0.8), (0.88, 0.8, 0.5), (1.0, 0.0, 0.0)),
    'scale': ((0.0, 0.7, 0.4), (0.45, 1.0, 1.0), (0.82, 0.72, 0.7), (1.0, 0.0, 0.3)),
    'plate': ((0.0, 0.85, 0.6), (0.4, 1.0, 1.0), (0.8, 0.8, 0.8), (1.0, 0.3, 0.4)),
    'spine': ((0.0, 1.0, 1.0), (0.45, 0.62, 0.7), (1.0, 0.0, 0.0)),
}


class ModelA(Model):
    def _init_a(self):
        self.legs_ = {}
        self.springs_ = []
        self.coats = []
        self.fuse_tris = {}                   # fuse group -> triangles (default: what is left, by area)
        self.voxels = {}                      # fuse group -> voxel size
        self._bake = {}
        self.wsmooth = 4
        self.noise = 0.10
        self.hue_noise = 0.05
        self.ao = 0.42
        self.wear = 0.35                      # how much convex edges of the crisp pieces lighten
        self.tones = []                       # fn(p, n, col) -> col on the fused skins, before the coat samples them
        self.rnd = random.Random(zlib.crc32(self.name.encode()) & 0xffff)

    # ---------------------------------------------------------------- raw pieces
    def mesh(self, v, f, col, bone=None, mat='matte', thr=60, w=None, vt=None, va=None, uv=None, nb=None, fix=False, tint=None):
        """A raw piece. col: one colour or one per vertex. nb=(vector or list, k): bend its normals toward that vector."""
        v = [V(x).copy() for x in v]
        vc = [tuple(c) for c in col] if isinstance(col[0], (tuple, list)) else [tuple(col)] * len(v)
        bone = bone or self.cur_bone
        assert bone in self.bones, "unknown bone %r in %s" % (bone, self.name)
        if fix:
            bm = bmesh.new()
            bv = [bm.verts.new(x) for x in v]
            for q in f:
                try:
                    bm.faces.new([bv[i] for i in q])
                except ValueError:
                    pass
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); _outward(bm)
            bm.verts.index_update()
            f = [[x.index for x in fc.verts] for fc in bm.faces]
            bm.free(); uv = None
        pc = dict(v=v, f=[list(q) for q in f], col=vc[0], vc=vc, bone=bone, mat=mat, fuse=None, thr=thr,
                  tint=self.tint if tint is None else tint, w=w, vt=vt, va=va, uv=uv, nb=nb)
        self.pieces.append(pc)
        return pc

    def shard(self, base, d, up, L, W, H=None, prof='lock', col=None, bone=None, mat='fur', curl=0.0, bend=0.0, lift=0.0,
              w=None, closed=False, soft=0.45, tint=None, flat=0.0, notch=0.0, thr=75):
        """One ridged blade from base along d. up = the side its ridge is on. col = (root, mid, tip).
        lift raises it off the surface, curl bends it back down (+) or up (-), bend swings it sideways."""
        base, d, up = V(base), V(d).normalized(), V(up)
        up = (up - d * up.dot(d))
        up = up.normalized() if up.length > 1e-6 else d.orthogonal().normalized()
        s = d.cross(up)
        H = W * 0.55 if H is None else H
        if not isinstance(col[0], (tuple, list)):
            col = (dark(col, 0.6), col, light(col, 0.18))
        rows = PROFILES[prof]
        v, vc, f, last = [], [], [], None
        for (t, ww, hh) in rows:
            p = base + d * (L * t) + up * (L * (lift * t - curl * t * t)) + s * (bend * L * t * t)
            c = mix(col[0], col[1], min(1.0, t / 0.4)) if t < 0.4 else mix(col[1], col[2], (t - 0.4) / 0.6)
            if ww <= 0:
                v.append(p + up * (hh * H * 0.5)); vc.append(c); row = (len(v) - 1,)
            else:
                e = dark(c, 0.86)
                a = len(v)
                v += [p - s * (W * ww) - up * (H * 0.35 * (1 - flat)), p + up * (H * hh), p + s * (W * ww) - up * (H * 0.35 * (1 - flat))]
                vc += [e, light(c, 0.05), e]
                row = (a, a + 1, a + 2)
            if last is not None:
                if len(row) == 3:
                    f += [(last[1], last[2], row[2], row[1]), (last[0], last[1], row[1], row[0])]
                    if closed:
                        f.append((last[2], last[0], row[0], row[2]))
                else:
                    f += [(last[1], last[2], row[0]), (last[0], last[1], row[0])]
                    if closed:
                        f.append((last[2], last[0], row[0]))
            last = row
        if len(last) == 3 and closed:
            f.append((last[0], last[1], last[2]))
        return self.mesh(v, f, vc, bone, mat, thr, w=[w] * len(v) if w else None, nb=(up, soft), tint=tint)

    def coat(self, region, flow, L=0.12, W=0.04, H=None, gap=0.07, group='a', prof='lock', mat='fur', lift=0.16, curl=0.1,
             tone=(0.62, 1.0, 1.32), jit=0.16, closed=False, soft=0.45, bend=0.25, warm=0.06, sink=0.012, thr=75):
        """Cover the fused skin with shards. region(p, n) -> size (0 = bare), flow(p, n) -> direction the coat lies.
        They take the skin's paint at their root: tone multiplies it at root, middle and tip."""
        self.coats.append(dict(region=region, flow=flow, L=L, W=W, H=H, gap=gap, group=group, prof=prof, mat=mat, lift=lift, curl=curl, tone=tone,
                               jit=jit, closed=closed, soft=soft, bend=bend, warm=warm, sink=sink, tint=self.tint, thr=thr))

    def _grow(self, c, V_, F_, C_, W_, N_, T_, FM):
        """Run one coat over a finished skin."""
        rnd = random.Random(len(self.pieces) * 7 + zlib.crc32(self.name.encode()) % 9973)
        A = np.array([tuple(v) for v in V_]); Fi = np.array(F_)
        e1 = A[Fi[:, 1]] - A[Fi[:, 0]]; e2 = A[Fi[:, 2]] - A[Fi[:, 0]]
        cr = np.cross(e1, e2); ar = np.linalg.norm(cr, axis=1) * 0.5
        cum = np.cumsum(ar); tot = float(cum[-1])
        n = int(tot / (c['gap'] ** 2) * 14)
        pts, szs, out = np.zeros((0, 3)), np.zeros(0), 0
        for _ in range(n):
            fi = int(np.searchsorted(cum, rnd.random() * tot)); fi = min(fi, len(F_) - 1)
            a, b = rnd.random(), rnd.random()
            if a + b > 1:
                a, b = 1 - a, 1 - b
            i0, i1, i2 = F_[fi]
            p = V_[i0] * (1 - a - b) + V_[i1] * a + V_[i2] * b
            nn = (N_[i0] * (1 - a - b) + N_[i1] * a + N_[i2] * b).normalized()
            sz = c['region'](p, nn)
            if sz <= 0.05:
                continue
            q = np.array(tuple(p))
            if len(pts) and float((np.linalg.norm(pts - q, axis=1) / (c['gap'] * 0.5 * (szs + sz))).min()) < 1.0:
                continue
            fl = V(c['flow'](p, nn))
            fl = fl - nn * fl.dot(nn)
            if fl.length < 1e-4:
                continue
            fl.normalize()
            pts = np.vstack([pts, q]); szs = np.append(szs, sz)
            k = min((1 - a - b, i0), (a, i1), (b, i2), key=lambda x: -x[0])[1]
            base = C_[k]
            j = 1 + c['jit'] * (rnd.random() * 2 - 1); wm = c['warm'] * (rnd.random() * 2 - 1)
            cc = [tuple(min(1.0, base[x] * m_ * j * (1 + wm * (1, 0.2, -1)[x])) for x in range(3)) for m_ in c['tone']]
            L = c['L'] * sz * (0.82 + 0.36 * rnd.random()); W = c['W'] * sz * (0.85 + 0.3 * rnd.random())
            pc = self.shard(p - nn * c['sink'], fl, nn, L, W, c['H'] and c['H'] * sz, c['prof'], cc, max(W_[k], key=W_[k].get), c['mat'], curl=c['curl'] * (0.6 + 0.8 * rnd.random()),
                            bend=c['bend'] * (rnd.random() * 2 - 1), lift=c['lift'] * (0.7 + 0.6 * rnd.random()), w=W_[k], closed=c['closed'], soft=c['soft'],
                            tint=T_[k] if c['tint'] is None else c['tint'], thr=c['thr'])
            pc['nb'] = (nn, c['soft'])
            out += 1
        return out

    def ctube(self, pts, radii, cols, bone=None, bones=None, mat='skin', n=8, sub=3, squash=None, ridge=None, caps=True, thr=180, twist=0.0,
              alpha=None, tint=None, up=None):
        """Swept tube: cols one colour or one per point; bones = a chain, one per point (weights blend along it);
        squash = (side, up) scale of the ring, or one per point; ridge = fn(u along 0..1) -> radius multiplier."""
        pts = [V(p) for p in pts]
        N = len(pts)
        radii = list(radii) if isinstance(radii, (list, tuple)) else [radii] * N
        cols = [tuple(c) for c in cols] if isinstance(cols[0], (tuple, list)) else [tuple(cols)] * N
        sq = squash if isinstance(squash, list) else [squash or (1.0, 1.0)] * N

        def cr(a, b, c, d, t):
            return 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
        rows = []
        for i in range(N - 1):
            ix = [max(0, i - 1), i, i + 1, min(N - 1, i + 2)]
            for j in range(sub + (1 if i == N - 2 else 0)):
                t = j / sub
                rows.append((cr(*[pts[k] for k in ix], t), max(1e-4, cr(*[radii[k] for k in ix], t)), mix(cols[i], cols[i + 1], t),
                             (lerp(sq[i][0], sq[i + 1][0], t), lerp(sq[i][1], sq[i + 1][1], t)), i, t))
        v, vc, vw, f = [], [], [], []
        ref = V(up) if up else Vector((0, 0, 1))
        tan0 = (rows[1][0] - rows[0][0]).normalized()
        sd = tan0.cross(ref)
        if sd.length < 1e-3:
            sd = tan0.cross(Vector((0, 1, 0)))
        sd.normalize()
        M = len(rows)
        for i, (p, r, c, q, k, t) in enumerate(rows):
            tan = (rows[min(i + 1, M - 1)][0] - rows[max(i - 1, 0)][0]).normalized()
            sd = sd - tan * sd.dot(tan)
            sd = sd.normalized() if sd.length > 1e-6 else tan.orthogonal().normalized()
            bi = sd.cross(tan)
            if ridge:
                r *= ridge(i / (M - 1))
            w = None
            if bones:
                w = {bones[k]: 1.0}
                if bones[min(k + 1, len(bones) - 1)] != bones[k] and t > 0.5:
                    w = {bones[k]: 1.5 - t, bones[k + 1]: t - 0.5}
                elif k > 0 and bones[k - 1] != bones[k] and t < 0.5:
                    w = {bones[k]: 0.5 + t, bones[k - 1]: 0.5 - t}
            for m_ in range(n):
                a = math.tau * m_ / n + twist * i
                v.append(p + sd * (math.cos(a) * r * q[0]) + bi * (math.sin(a) * r * q[1])); vc.append(c); vw.append(w)
        for i in range(M - 1):
            for k in range(n):
                f.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
        if caps:
            for i, sgn in ((0, -1), (M - 1, 1)):
                p, r, c, q, k, t = rows[i]
                tan = (rows[1][0] - rows[0][0]).normalized() if i == 0 else (rows[-1][0] - rows[-2][0]).normalized()
                v.append(p + tan * (sgn * r * 0.55)); vc.append(c); vw.append(vw[i * n])
                a = len(v) - 1
                for k in range(n):
                    f.append((a, i * n + (k + 1) % n, i * n + k) if i == 0 else (a, i * n + k, i * n + (k + 1) % n))
        pc = self.mesh(v, f, vc, bone or (bones[0] if bones else None), mat, thr, w=vw if bones else None, fix=True, tint=tint)
        if alpha is not None:
            pc['va'] = [alpha] * len(v)
        return pc

    def claw(self, p, d, L, r, bone, col=None, curve=0.35, n=5, mat='gloss', up=(0, 0, 1)):
        """Curved claw, tusk or fang from p along d, bending toward -up."""
        p, d, u = V(p), V(d).normalized(), V(up)
        u = (u - d * u.dot(d)).normalized()
        col = col or TOOTH
        base = mix(dark(col, 0.62), C('#8a6a3a'), 0.25)
        return self.ctube([p - d * (r * 0.5), p + d * (L * 0.5) - u * (L * curve * 0.2), p + d * L * 0.95 - u * (L * curve)], [r, r * 0.72, r * 0.06], [base, col, light(col, 0.4)],
                          bone, n=n, sub=2, mat=mat, caps=False)

    def orb(self, c, r, d, bone, iris='#ffb81f', white=None, pupil=0.42, iris_r=0.8, slit=0.0, glow=False, lid=None, lid_open=38, lid_tilt=0,
            low=-52, lidbone=None, n=10, shine=True, white_mat='gloss', lid_mat='fur', rim=None, hood=False):
        """A living eye looking along d: white (or dark) ball, iris darker above than below, pupil (slit = how much
        it narrows), a highlight and two lids. glow lights the iris (so it is seen in the dark). lid=colour,
        lid_open = where the upper lid stops (deg above d), lid_tilt = inner corner down (+ on either side).
        hood = an eye on a stalk: skin that stays put round the back, or a lid rolled shut leaves the white bare behind."""
        c, d = V(c), V(d).normalized()
        iris = C(iris) if isinstance(iris, str) else iris
        white = white or C('#f3ead6')
        s = d.cross(Vector((0, 0, 1))).normalized(); u = s.cross(d)
        if lidbone in self.bones:        # the lid rolls about the middle of its eye, wherever the bone was put
            self.bones[lidbone] = (Vector((0.0, c.y, c.z)), self.bones[lidbone][1])
        old, self.tint = self.tint, 0.0

        def ring(th, sl=0.0):
            out = []
            for k in range(n):
                a = math.tau * k / n
                q = th * math.sqrt(1 / ((math.cos(a) / (1 - sl)) ** 2 + math.sin(a) ** 2)) if sl else th
                out.append(c + d * (r * math.cos(q)) + (s * math.cos(a) + u * math.sin(a)) * (r * math.sin(q)))
            return out
        tp = iris_r * pupil; ti = iris_r
        # ball behind the iris
        v = ring(ti) + ring(1.15) + ring(1.75); vc = [mix(white, (0.25, 0.12, 0.1), 0.45)] * n + [white] * n + [dark(white, 0.55)] * n
        f = [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(2) for k in range(n)]
        f = [q if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - c) > 0 else tuple(reversed(q)) for q in f]
        self.mesh(v, f, vc, bone, white_mat, 180)
        # iris
        v = ring(tp, slit) + ring(ti)
        shade = [lerp(1.35, 0.62, 0.5 + 0.5 * math.sin(math.tau * k / n)) for k in range(n)]
        lit = [tuple(min(1.0, x * shade[k]) for x in light(iris, 0.12)) for k in range(n)] + [tuple(x * 0.62 * shade[k] for x in iris) for k in range(n)]
        f = [(k, n + k, n + (k + 1) % n, (k + 1) % n) for k in range(n)]
        f = [q if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - c) > 0 else tuple(reversed(q)) for q in f]
        self.mesh(v, f, [iris] * (2 * n) if glow else lit, bone, 'lamp' if glow is True else glow or 'gloss', 180)
        # pupil
        v = ring(tp, slit) + [c + d * r * 1.0]
        f = [(k, (k + 1) % n, n) for k in range(n)]
        f = [q if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(d) > 0 else tuple(reversed(q)) for q in f]
        self.mesh(v, f, C('#0c0a10'), bone, 'gloss', 180)
        if shine:
            q = c + (d * 0.93 + u * 0.3 + Vector((0.16, 0, 0))).normalized() * r * 1.01
            self.ball(q, r * 0.17, (1, 1, 1), bone, mat='gloss', sub=1)
        if lid is not None:
            lb = lidbone or bone
            sg = 1 if d.x >= 0 else -1                       # + tilt = inner corner lower, on both sides

            def shell(R, a0, a1fn, col0, col1, nb=6, na=3, on=None, half=82):
                v, vc, f = [], [], []
                for i in range(na + 1):
                    for j in range(nb + 1):
                        be = math.radians(half * (2 * j / nb - 1))
                        a = math.radians(lerp(a0, a1fn(math.sin(be)), i / na))
                        v.append(c + (s * math.sin(be) + (d * math.cos(a) + u * math.sin(a)) * math.cos(be)) * (r * R)); vc.append(mix(col0, col1, (i / na) ** 2))
                base = na * (nb + 1)                          # turn the edge in to touch the ball
                for j in range(nb + 1):
                    v.append(c + (v[base + j] - c) * (0.96 / R)); vc.append(dark(col1, 0.7))
                for i in range(na + 1):
                    for j in range(nb):
                        q = (i * (nb + 1) + j, i * (nb + 1) + j + 1, (i + 1) * (nb + 1) + j + 1, (i + 1) * (nb + 1) + j)
                        nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]])
                        if i < na:
                            ok = nn.dot(v[q[0]] - c) > 0
                        else:
                            ok = nn.dot(d) > 0
                        f.append(q if ok else tuple(reversed(q)))
                self.mesh(v, f, vc, on or lb, lid_mat, 60, tint=1.0 if old is None else old)
            sx = 1 if s.x > 0 else -1                        # is +s the model's left?
            tilt = lambda sb: lid_open + lid_tilt * sb * sx * sg
            shell(1.2, 184, tilt, lid, dark(lid, 0.6), na=4)
            if low is not None:
                shell(1.14, -140, lambda sb: low, lid, dark(rim or lid, 0.7), na=2)
            if hood:                                         # from under the lower lid round the back to under the upper one
                shell(1.06, 360 + (low if low is not None else -60) - 4, lambda sb: tilt(sb) + 5, lid, dark(lid, 0.85), nb=8, na=9, on=bone, half=88)
        self.tint = old

    def plank(self, c, size, col, bone, rot=None, bevel=0.008, cuts=2, rough=0.003, mat='timber', ends=0.72, grain=None, tint=None, warp=0.0):
        """A worn board: bevelled, its long edges wavering, dark end grain, UVs along the grain (1 UV = 1 m)."""
        c = V(c); R = _rotm(rot); sz = V(size)
        g = grain if grain is not None else max(range(3), key=lambda i: sz[i])
        o = [i for i in range(3) if i != g]
        L, a, b = sz[g] / 2, sz[o[0]] / 2, sz[o[1]] / 2
        bv = min(bevel, a * 0.6, b * 0.6)
        ring = [(-a + bv, -b), (a - bv, -b), (a, -b + bv), (a, b - bv), (a - bv, b), (-a + bv, b), (-a, b - bv), (-a, -b + bv)]
        rnd = self.rnd
        u0, v0 = rnd.random() * 4, rnd.random() * 4
        ts = [-L, -L + bv] + [lerp(-L + bv, L - bv, (i + 1) / (cuts + 1)) for i in range(cuts)] + [L - bv, L]
        v, vc, uvv, f, uv = [], [], [], [], []
        per = [0.0]
        for i in range(8):
            q0, q1 = ring[i], ring[(i + 1) % 8]
            per.append(per[-1] + math.hypot(q1[0] - q0[0], q1[1] - q0[1]))
        for i, t in enumerate(ts):
            end = i in (0, len(ts) - 1)
            jx, jy = (rnd.random() - 0.5) * 2 * rough, (rnd.random() - 0.5) * 2 * rough
            sh = 1.0 if not end else 1 - bv / max(a, b)
            wp = warp * (1 - (t / L) ** 2)
            k0 = (ends if end or i in (1, len(ts) - 2) else 1.0) * (1 + 0.14 * (rnd.random() - 0.5))
            for (x, y) in ring:
                p = [0, 0, 0]; p[g] = t; p[o[0]] = x * sh + jx + (rnd.random() - 0.5) * rough; p[o[1]] = y * sh + jy + (rnd.random() - 0.5) * rough + wp
                v.append(c + R @ Vector(p)); vc.append(tuple(min(1.0, q * k0) for q in col))
        n = 8
        for i in range(len(ts) - 1):
            for k in range(n):
                k1 = (k + 1) % n
                f.append((i * n + k, i * n + k1, (i + 1) * n + k1, (i + 1) * n + k))
                uv.append([(u0 + ts[i], v0 + per[k]), (u0 + ts[i], v0 + per[k + 1]), (u0 + ts[i + 1], v0 + per[k + 1]), (u0 + ts[i + 1], v0 + per[k])])
        for i, rev in ((0, True), (len(ts) - 1, False)):
            q = [i * n + k for k in range(n)]
            w_ = [(u0 + ring[k][0] * 0.2, v0 + ring[k][1]) for k in range(n)]
            f.append(tuple(reversed(q)) if rev else tuple(q)); uv.append(list(reversed(w_)) if rev else w_)
        # orientation: flip everything if the volume is negative
        ctr = sum(v, Vector()) / len(v)
        q = f[0]
        if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - ctr) < 0:
            f = [tuple(reversed(q)) for q in f]; uv = [list(reversed(q)) for q in uv]
        return self.mesh(v, f, vc, bone, mat, 50, uv=uv, tint=tint)

    def sheet(self, pts, faces, cols, bone=None, mat='canvas', thick=0.0, w=None, thr=60, va=None, tint=None):
        """Thin cloth: the faces given, plus their backs (offset by thick). Both sides show."""
        v = [V(p) for p in pts]; n = len(v)
        nn = [Vector() for _ in v]
        for q in faces:
            fn = (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]])
            for i in q:
                nn[i] += fn
        nn = [x.normalized() if x.length > 1e-12 else Vector((0, 0, 1)) for x in nn]
        vc = [tuple(c) for c in cols] if isinstance(cols[0], (tuple, list)) else [tuple(cols)] * n
        th = max(thick, 0.004)
        vv = [v[i] + nn[i] * th * 0.5 for i in range(n)] + [v[i] - nn[i] * th * 0.5 for i in range(n)]
        ff = [tuple(q) for q in faces] + [tuple(n + i for i in reversed(q)) for q in faces]
        return self.mesh(vv, ff, vc + [dark(c, 0.72) for c in vc], bone, mat, thr, w=w * 2 if w else None, va=va * 2 if va else None, tint=tint)

    # ---------------------------------------------------------------- rig
    def leg(self, nm, hip, knee, ankle, parent='body', pole=None):
        """Three bones nm, nm2, nm3 with IK between the hip and the ankle (see the module docstring)."""
        self.bone(nm, hip, parent); self.bone(nm + '2', knee, nm); self.bone(nm + '3', ankle, nm + '2')
        self.legs_[nm] = dict(pole=V(pole) if pole else None)
        return nm, nm + '2', nm + '3'

    def spring(self, bone, tip, f=3.0, damp=0.35, limit=50, gain=1.0):
        """bone swings after its parent: f = its natural frequency (Hz), damp 0..1, tip = point it carries (rest pose)."""
        self.springs_.append(dict(bone=bone, tip=V(tip), f=f, damp=damp, limit=limit, gain=gain))

    def ride(self, pose, **on):
        """Bones that hang off the root but go where another bone goes (its position and turn, not its squash)."""
        W = self.world(pose, list(on.values()))
        for b, c in on.items():
            hd = self.bones[b][0]
            q = pose.get(b) or P()
            p = W[c] @ (hd - self.bones[c][0])
            e = self._rot3(W[c]).to_euler('XYZ')
            pose[b] = [p.x - hd.x + q[0], p.y - hd.y + q[1], p.z - hd.z + q[2], math.degrees(e.x) + q[3], math.degrees(e.y) + q[4], math.degrees(e.z) + q[5], q[6], q[7], q[8]]
        return pose

    def world(self, pose, only=None):
        W = {}

        def go(b):
            if b in W:
                return W[b]
            hd, par = self.bones[b]
            q = pose.get(b)
            L = Matrix.Translation(hd if par is None else hd - self.bones[par][0])
            if q:
                L = Matrix.Translation((hd if par is None else hd - self.bones[par][0]) + Vector(q[0:3])) @ (
                    Euler((math.radians(q[3]), math.radians(q[4]), math.radians(q[5])), 'XYZ').to_matrix() @ Matrix.Diagonal(Vector(q[6:9]))).to_4x4()
            W[b] = L if par is None else go(par) @ L
            return W[b]
        for b in (only or self.bones):
            go(b)
        return W

    @staticmethod
    def _rot3(M):
        r = M.to_3x3(); r.normalize()
        return r

    def _solve_leg(self, nm, pose, key):
        B = self.bones
        hip, par = B[nm]; knee = B[nm + '2'][0]; ank = B[nm + '3'][0]
        k = key or P()
        wt = max(0.0, min(1.0, k[6]))
        if wt <= 0:
            return
        W = self.world(pose, [par])
        q = pose.get(nm) or P()
        H = W[par] @ (hip - B[par][0] + Vector(q[0:3])); Rp = self._rot3(W[par])
        tgt = ank + Vector(k[0:3])
        l1, l2 = (knee - hip).length, (ank - knee).length
        rest = (ank - hip); e0 = rest.normalized()
        pole = self.legs_[nm]['pole'] or ((knee - hip) - e0 * (knee - hip).dot(e0))
        if pole.length < 1e-5:
            pole = Vector((0, -1, 0))
        p0 = (pole - e0 * pole.dot(e0)).normalized()
        v = tgt - H; d = max(abs(l1 - l2) * 1.03 + 1e-4, min(v.length, (l1 + l2) * 0.9985))
        e1 = v.normalized() if v.length > 1e-6 else Rp @ e0
        pw = Rp @ p0; p1 = pw - e1 * pw.dot(e1)
        p1 = p1.normalized() if p1.length > 1e-5 else e1.orthogonal().normalized()

        def frame(a, nrm):
            a = a.normalized(); c = a.cross(nrm).normalized()
            return Matrix((a, nrm, c)).transposed()
        n0 = e0.cross(p0).normalized(); n1 = e1.cross(p1).normalized()
        ca = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
        K = H + e1 * (l1 * ca) + p1 * (l1 * math.sqrt(max(0.0, 1 - ca * ca)))
        A = H + e1 * d
        # the rest knee may lie on the other side of the line than the pole says only if the pole was given: same frame either way
        Ru = frame(K - H, n1) @ frame(knee - hip, n0).transposed()
        Rl = frame(A - K, n1) @ frame(ank - knee, n0).transposed()
        yaw = Matrix.Identity(3)
        Rf = _rotm((k[3], k[4], k[5])) @ yaw
        loc = (Rp.transposed() @ Ru, Ru.transposed() @ Rl, Rl.transposed() @ Rf)
        for b, R in zip((nm, nm + '2', nm + '3'), loc):
            fk = pose.get(b) or P()
            Q = R.to_quaternion()
            if wt < 1:
                Q = Euler([math.radians(x) for x in fk[3:6]], 'XYZ').to_quaternion().slerp(Q, wt)
            e = Q.to_euler('XYZ')
            pose[b] = [fk[0], fk[1], fk[2], math.degrees(e.x), math.degrees(e.y), math.degrees(e.z), fk[6], fk[7], fk[8]]

    def _bake_clip(self, name):
        dur, fn, loop = self.clips[name]
        nfr = _clip_frames(dur)
        poses = []
        for i in range(nfr):
            t = i / (nfr - 1)
            p = merge(fn(t), *[f(t) for f in self.layers.get(name, [])], *[f(t) for f in self.layers.get('*', [])])
            feet = {k[1:]: p.pop(k) for k in [k for k in p if k.startswith('#')]}
            for nm in self.legs_:
                self._solve_leg(nm, p, feet.get(nm))
            poses.append(p)
        if self.springs_:
            dt = dur / (nfr - 1); N = 6; h = dt / N
            st = {}
            order = []
            seq = list(range(nfr))
            runs = ([0] * 8 + seq) if not loop else (list(range(nfr - 1)) * 5 + seq)
            start = len(runs) - nfr
            prev = {}
            for r, i in enumerate(runs):
                p = {k: list(v) for k, v in poses[i].items()}
                for s in self.springs_:
                    b = s['bone']; hd, par = self.bones[b]
                    W = self.world(p, [b, par] if par else [b])
                    H = W[b].translation; T = W[b] @ (s['tip'] - hd)
                    if b not in st:
                        st[b] = [T.copy(), Vector((0, 0, 0))]; prev[b] = T.copy()
                    x, v = st[b]
                    om = math.tau * s['f']
                    for j in range(N):
                        tg = prev[b].lerp(T, (j + 1) / N)
                        v += ((tg - x) * (om * om) - v * (2 * s['damp'] * om)) * h
                        x += v * h
                    st[b] = [x, v]; prev[b] = T.copy()
                    a, c = (T - H), (x - H)
                    if a.length > 1e-6 and c.length > 1e-6:
                        q = a.rotation_difference(c)
                        ang = min(math.radians(s['limit']), q.angle * s['gain']) if q.angle > 1e-6 else 0.0
                        if ang > 1e-5:
                            q = Quaternion(q.axis, ang)
                            Rp = self._rot3(W[par]) if par else Matrix.Identity(3)
                            cur = p.get(b) or P()
                            L = Euler([math.radians(z) for z in cur[3:6]], 'XYZ').to_matrix()
                            L2 = Rp.transposed() @ q.to_matrix() @ Rp @ L
                            e = L2.to_euler('XYZ')
                            p[b] = [cur[0], cur[1], cur[2], math.degrees(e.x), math.degrees(e.y), math.degrees(e.z), cur[6], cur[7], cur[8]]
                if r >= start:
                    order.append(p)
            if loop:
                order[-1] = {k: list(v) for k, v in order[0].items()}
            poses = order
        return poses

    def pose_at(self, name, t):
        if name not in self._bake:
            self._bake[name] = self._bake_clip(name)
        b = self._bake[name]
        return {k: list(v) for k, v in b[int(round(t * (len(b) - 1)))].items()}

    def scale_all(self, s):
        for pc in self.pieces:
            pc['v'] = [v * s for v in pc['v']]
        for b, (h, par) in list(self.bones.items()):
            self.bones[b] = (h * s, par)
        self.paints = [(p[0] * s, p[1] * s) + tuple(p[2:]) for p in self.paints]


# ---------------------------------------------------------------------- gaits

def step(t, ph, duty, S, H, arm=(0.06, 0.06), heel=26, reach=16, side=0.0):
    """One foot of a walk or run: planted and carried straight back for `duty` of the cycle, then swung forward.
    S = stride on the ground (m), H = lift, arm = (y, z) of the ankle seen from the toes it pivots on.
    Returns the '#leg' entry."""
    def at(y, z, a):
        c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
        return P(loc=(side, y + arm[0] * c - arm[1] * q - arm[0], z + arm[0] * q + arm[1] * c - arm[1]), rot=(a, 0, 0))
    u = (t + ph) % 1.0
    if u < duty:
        s = u / duty
        return at(lerp(-S / 2, S / 2, s), 0.0, heel * smooth01((s - 0.7) / 0.3))
    s = (u - duty) / (1 - duty)
    a = heel * 1.6 * (1 - smooth01(s / 0.6)) - reach * smooth01((s - 0.45) / 0.35) * (1 - smooth01((s - 0.86) / 0.14)) - heel * 0.6 * (1 - smooth01(s / 0.25))
    return at(lerp(S / 2, -S / 2, s - 0.1 * math.sin(math.tau * s)), H * math.sin(math.pi * s) ** 0.9, a)


def gait(t, legs, duty, S, H, **k):
    return {'#' + nm: step(t, ph, duty, S, H, **k) for nm, ph in legs}


def spin(axis, deg):
    """Euler degrees for P(rot=...) of a turn round any axis."""
    e = Matrix.Rotation(math.radians(deg), 3, V(axis).normalized()).to_euler('XYZ')
    return tuple(math.degrees(x) for x in e)


def lids(t, *at, w=0.03, deg=70, bone='lids'):
    """Blink: the lids bone rolls forward over the eyes at each time in `at`."""
    return {bone: P(rot=(deg * max([bump(t, a - w, a, a + w) for a in at] or [0]), 0, 0))}


# ---------------------------------------------------------------------- building

def _matname(m, mat, col):
    if mat in PAINTED:
        return mat
    if mat in GLOW_PEAK:
        return mat + "_%02x%02x%02x" % tuple(int(min(1, x) ** (1 / 2.2) * 255) for x in col)
    if mat in SURF:
        return SURF[mat][0]
    return 'aotd_' + mat


def _matdef(m, mat, col):
    d = dict(name=_matname(m, mat, col), pbrMetallicRoughness=dict(metallicFactor=0.0, roughnessFactor=0.6))
    if mat in GLOW_PEAK:
        e = glow_rgb(col, mat); pk = max(max(e), 1e-4)
        d['emissiveFactor'] = [x / pk for x in e]
        d['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': pk}}
        return d
    r, me = (SURF[mat][1], SURF[mat][2]) if mat in SURF else MATS[mat]
    d['pbrMetallicRoughness'] = dict(metallicFactor=me, roughnessFactor=r)
    if mat in ('jelly', 'film'):
        d['alphaMode'] = 'BLEND'
    if mat == 'film':
        d['doubleSided'] = True
    return d


def _fuse_a(m, grp, pieces, target):
    """monlib._fuse, with the material and the tint of every face kept, hue-shifted paint noise and smoother weights."""
    verts, polys, owner = [], [], []
    for pi, pc in enumerate(pieces):
        o = len(verts); verts += pc['v']
        for f in pc['f']:
            polys.append([i + o for i in f]); owner.append(pi)
    me = bpy.data.meshes.new("src"); me.from_pydata([tuple(v) for v in verts], [], polys); me.update()
    ob = bpy.data.objects.new("src", me); bpy.context.scene.collection.objects.link(ob)
    A = np.array([tuple(v) for v in verts]); diag = float(np.linalg.norm(A.max(0) - A.min(0)))
    vox = m.voxels.get(grp) or m.voxel or max(0.007, diag / 130)
    md = ob.modifiers.new("r", "REMESH"); md.mode = 'VOXEL'; md.voxel_size = vox; md.adaptivity = 0
    if m.smooth:
        sm = ob.modifiers.new("s", "SMOOTH"); sm.factor = 0.7; sm.iterations = m.smooth * 3
    dg = bpy.context.evaluated_depsgraph_get()
    hi = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    n0 = len(hi.polygons) * 2
    hi_v = [v.co.copy() for v in hi.vertices]; hi_n = [v.normal.copy() for v in hi.vertices]; hi_p = [list(p.vertices) for p in hi.polygons]
    hi_bvh = BVHTree.FromPolygons([tuple(v) for v in hi_v], hi_p)
    bpy.data.meshes.remove(hi)
    dc = ob.modifiers.new("d", "DECIMATE"); dc.ratio = min(1.0, target / max(1, n0))
    ob.modifiers.new("t", "TRIANGULATE")
    dg = bpy.context.evaluated_depsgraph_get()
    res = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], polys)
    V_ = [v.co.copy() for v in res.vertices]; F_ = [list(p.vertices) for p in res.polygons]
    cols, wts, nrms, tnt = [], [], [], []
    for v in V_:
        loc, nrm, idx, dist = bvh.find_nearest(v)
        pc = pieces[owner[idx]] if idx is not None else pieces[0]
        cols.append(list(pc['col'])); tnt.append(m._tint_of(pc['col'], pc.get('tint'), pc['mat'], True)); wts.append({pc['bone']: 1.0})
        loc, nrm, idx, dist = hi_bvh.find_nearest(v)
        acc = Vector((0, 0, 0))
        if idx is not None:
            for vi in hi_p[idx]:
                acc += hi_n[vi] / ((hi_v[vi] - loc).length + 1e-5)
        nrms.append(acc.normalized() if acc.length > 1e-9 else Vector((0, 0, 1)))
    fm = []
    for f in F_:
        c = (V_[f[0]] + V_[f[1]] + V_[f[2]]) / 3
        idx = bvh.find_nearest(c)[2]
        fm.append(pieces[owner[idx]]['mat'] if idx is not None else pieces[0]['mat'])
    nb = [set() for _ in V_]
    for f in F_:
        for i in range(3):
            nb[f[i]].add(f[(i + 1) % 3]); nb[f[(i + 1) % 3]].add(f[i])
    for (c, r, col, strength, hard, ptint) in m.paints:
        pt = m._tint_of(col, ptint, 'matte', True)
        for i, v in enumerate(V_):
            d = math.sqrt(((v.x - c.x) / r.x) ** 2 + ((v.y - c.y) / r.y) ** 2 + ((v.z - c.z) / r.z) ** 2)
            if d < 1:
                k = strength * (1.0 if d < hard else 1 - ease((d - hard) / (1 - hard)))
                cols[i] = [cols[i][j] + (col[j] - cols[i][j]) * k for j in range(3)]
                tnt[i] += (pt - tnt[i]) * min(1.0, k)
    for fn in m.tones:
        cols = [list(fn(V_[i], nrms[i], tuple(c))) for i, c in enumerate(cols)]
    c2 = []
    for i, c in enumerate(cols):
        acc = [x * 3 for x in c]; n = 3
        for j in nb[i]:
            for q in range(3):
                acc[q] += cols[j][q]
            n += 1
        c2.append([a / n for a in acc])
    cols = c2
    tnt = [(tnt[i] * 2 + sum(tnt[j] for j in nb[i])) / (2 + len(nb[i])) for i in range(len(tnt))]
    sc = 3.0 / max(0.3, diag)
    for i, v in enumerate(V_):
        k = 1 + m.noise * noise.noise(v * sc * 2.2) + m.noise * 0.7 * noise.noise(v * sc * 7.0)
        h = m.hue_noise * noise.noise(v * sc * 3.1 + Vector((9, 3, 1)))
        cols[i] = [min(1.0, max(0.0, cols[i][0] * k * (1 + h))), min(1.0, max(0.0, cols[i][1] * k)), min(1.0, max(0.0, cols[i][2] * k * (1 - h)))]
    for _ in range(m.wsmooth):
        w2 = []
        for i, w in enumerate(wts):
            acc = {b: x * 2 for b, x in w.items()}; n = 2
            for j in nb[i]:
                for b, x in wts[j].items():
                    acc[b] = acc.get(b, 0) + x
                n += 1
            w2.append({b: x / n for b, x in acc.items()})
        wts = w2
    wts = [_top4(w) for w in wts]
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(res)
    return V_, F_, cols, wts, nrms, tnt, fm


def _top4(w):
    top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    tot = sum(x for _, x in top) or 1.0
    top = [(b, x) for b, x in top if x / tot > 0.02]; tot = sum(x for _, x in top)
    return {b: x / tot for b, x in top}


def build_a(m, out_dir):
    _reset()
    groups = {}
    for p in m.pieces:
        if p['fuse']:
            groups.setdefault(p['fuse'], []).append(p)
    ftri = lambda ps: sum(sum(len(f) - 2 for f in p['f']) for p in ps)
    dtris = ftri([p for p in m.pieces if not p['fuse']])
    left = max(400, int(m.tris * 0.96) - dtris - sum(m.fuse_tris.values()) - int(getattr(m, 'coat_tris', 0)))
    free = [g for g in groups if g not in m.fuse_tris]
    size = {}
    for g in free:
        A = np.array([tuple(v) for p in groups[g] for v in p['v']]); size[g] = float(np.linalg.norm(A.max(0) - A.min(0))) ** 2
    tot = sum(size.values()) or 1

    weld = []                                                     # pairs of vertices that share a normal: a crisp stripe on a round thing (piece['weld'])
    X = dict(v=[], c=[], w=[], t=[], a=[], g=[], n=[])            # per vertex: colour, weights, tint, alpha, glow, fixed normal
    faces, fmat, fthr, fuv, fnb = [], [], [], [], []
    skins = {}
    for g, ps in groups.items():
        V_, F_, C_, W_, N_, T_, FM = _fuse_a(m, g, ps, m.fuse_tris.get(g) or max(200, int(left * size[g] / tot)))
        if getattr(m, 'recut', None):                             # a model's own last word on a finished skin (mon_stock.py: crisp patches, a collar that fits)
            V_, F_, C_, W_, N_, T_, FM = m.recut(g, V_, F_, C_, W_, N_, T_, FM)
        skins[g] = (V_, F_, C_, W_, N_, T_, FM)
        o = len(X['v'])
        gk = GLOW_BASE.get(ps[0]['mat'])
        X['v'] += V_; X['c'] += [[x * gk for x in c] for c in C_] if gk else C_; X['w'] += W_; X['t'] += T_
        al = getattr(m, 'alpha', {}).get(g)
        X['a'] += [al(V_[i], N_[i]) for i in range(len(V_))] if al else [1.0] * len(V_)
        X['g'] += [bool(gk)] * len(V_); X['n'] += N_
        for f, k in zip(F_, FM):
            faces.append([i + o for i in f]); fmat.append((k, ps[0]['col'] if k in GLOW_PEAK else None)); fthr.append(180); fuv.append(None); fnb.append(None)
    for g, (shrink, mat, fn_) in getattr(m, 'inner', {}).items():      # the far wall of a see-through body: its skin, turned inside out
        V_, F_, C_, W_, N_, T_, FM = skins[g]
        iv = [V_[i] - N_[i] * shrink for i in range(len(V_))]
        if getattr(m, 'inner_floor', None):                                     # keep its floor off the real one when the body squashes flat
            z0, r0, fb = m.inner_floor; low = [v.z < z0 and v.x * v.x + v.y * v.y < r0 * r0 for v in iv]
            W_ = [{fb: 1.0} if q else w for q, w in zip(low, W_)]; iv = [Vector((v.x, v.y, z0)) if q else v for q, v in zip(low, iv)]
        m.pieces.append(dict(v=iv, f=[list(reversed(q)) for q in F_], col=tuple(C_[0]), vc=[fn_(V_[i], N_[i], tuple(C_[i])) for i in range(len(V_))],
                             bone='body', mat=mat, fuse=None, thr=180, tint=None, vt=T_, w=W_, nb=None))
    for c in m.coats:
        if c['group'] in skins:
            k = m._grow(c, *skins[c['group']])
            print("MON coat %s %s: %d shards" % (m.name, c['prof'], k))
    wear = []
    for pc in [p for p in m.pieces if not p['fuse']]:
        o = len(X['v']); n = len(pc['v'])
        glow = pc['mat'] in GLOW_PEAK; gk = GLOW_BASE.get(pc['mat'], 1.0); weld += [(o + a, o + b) for a, b in pc.get('weld') or ()]
        X['v'] += pc['v']
        X['c'] += [[x * gk for x in c] for c in (pc.get('vc') or [pc['col']] * n)]
        X['t'] += pc.get('vt') or [m._tint_of(pc['col'], pc.get('tint'), pc['mat'], False)] * n
        w = pc.get('w') or [None] * n
        X['w'] += [_top4(x) if x else {pc['bone']: 1.0} for x in w]
        X['a'] += pc.get('va') or [1.0] * n; X['g'] += [glow] * n; X['n'] += [None] * n
        uvs = pc.get('uv') or [None] * len(pc['f'])
        nb = pc.get('nb')
        if not glow and pc['mat'] not in ('fur', 'feather', 'gloss', 'jelly') and pc['thr'] < 100:
            wear.append((o, n, pc))
        for f, u in zip(pc['f'], uvs):
            faces.append([i + o for i in f]); fmat.append((pc['mat'], pc['col'] if glow else None)); fthr.append(pc['thr']); fuv.append(u); fnb.append(nb)
    verts = X['v']

    # normals
    fn, fa = [], []
    link = [[] for _ in verts]
    for i, f in enumerate(faces):
        nn = Vector((0, 0, 0)); p0 = verts[f[0]]
        for k in range(1, len(f) - 1):
            nn += (verts[f[k]] - p0).cross(verts[f[k + 1]] - p0)
        fa.append(nn.length * 0.5); fn.append(nn.normalized() if nn.length > 1e-14 else Vector((0, 0, 1)))
        for v in f:
            link[v].append(i)
    for a, b in weld:
        link[a] = link[b] = link[a] + link[b]
    loopn = []
    vacc = [Vector((0, 0, 0)) for _ in verts]
    for i, f in enumerate(faces):
        cthr = math.cos(math.radians(fthr[i])) if fthr[i] < 179 else -2
        row = []
        for v in f:
            if X['n'][v] is not None:
                row.append(X['n'][v]); continue
            acc = Vector((0, 0, 0))
            for j in link[v]:
                if fn[i].dot(fn[j]) >= cthr:
                    acc += fn[j] * fa[j]
            a = acc.normalized() if acc.length > 1e-12 else fn[i]
            if fnb[i]:
                u, k = fnb[i]
                a = a.lerp(V(u), k).normalized()
            row.append(a); vacc[v] += a
        loopn.append(row)
    vnorm = [X['n'][i] if X['n'][i] is not None else (vacc[i].normalized() if vacc[i].length > 1e-9 else Vector((0, 0, 1))) for i in range(len(verts))]

    # worn edges: a vertex that stands out from its neighbours is lighter, one that sits in is darker
    for o, n, pc in wear:
        nbh = [set() for _ in range(n)]
        for f in pc['f']:
            for k in range(len(f)):
                a, b = f[k], f[(k + 1) % len(f)]; nbh[a].add(b); nbh[b].add(a)
        for i in range(n):
            if not nbh[i]:
                continue
            v = pc['v'][i]; av = sum((pc['v'][j] for j in nbh[i]), Vector()) / len(nbh[i])
            sp = sum((pc['v'][j] - v).length for j in nbh[i]) / len(nbh[i]) or 1
            k = max(-1.0, min(1.0, (v - av).dot(vnorm[o + i]) / sp * 1.6))
            X['c'][o + i] = [min(1.0, x * (1 + m.wear * k)) if k < 0 else min(1.0, x + (min(1.0, x * 1.5 + 0.05) - x) * m.wear * k * 1.6) for x in X['c'][o + i]]

    # occlusion (cool), top light (warm), dirt at the ground
    solid = [i for i, f in enumerate(faces) if fmat[i][0] not in ('jelly', 'film')]
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], [faces[i] for i in solid])
    zs = [v.z for v in verts]; mnz, mxz = min(zs), max(zs); H = max(0.2, mxz - mnz); R = 0.28 * H
    dirs = []
    for i in range(18):
        z = (i + 0.5) / 18; a = i * 2.39996; r = math.sqrt(1 - z * z); dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    for i, v in enumerate(verts):
        if X['g'][i]:
            continue
        n = vnorm[i]; q = Vector((0, 0, 1)).rotation_difference(n); o = v + n * (0.009 * H); hit = 0.0
        for d in dirs:
            loc, nn, idx, dist = bvh.ray_cast(o, q @ d, R)
            if loc is not None:
                hit += 1 - dist / R
        a = 1 - (1 - m.ao) * min(1.0, hit / len(dirs) * 1.7)
        af = getattr(m, 'ao_free', None)              # {bone: least light}: a folded wing is dark only while it is folded
        if af:
            a = max(a, sum(w * af.get(b, 0.0) for b, w in X['w'][i].items()))
        up = n.z * 0.5 + 0.5
        gd = 0.8 + 0.2 * min(1.0, (v.z - mnz) / (0.4 * H)) if mnz < 0.05 else 1.0
        k = (0.78 + 0.27 * up) * gd
        c = X['c'][i]
        X['c'][i] = [min(1.0, c[0] * a ** 1.12 * k * (0.97 + 0.05 * up)), min(1.0, c[1] * a ** 1.08 * k), min(1.0, c[2] * a ** 0.92 * k * (1.06 - 0.09 * up))]

    # A pale tint multiplies bright paint past 1, and the game stores colours in 16 bits, so it would wrap round to blue
    # and purple: where the paint is bright, keep more of its own colour instead.
    for i, c in enumerate(X['c']):
        k = min(1.6, (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 0.3); hi = max(c)
        if k > 1 and not X['g'][i]:
            X['t'][i] = min(X['t'][i], max(0.0, (0.995 - hi) / max(1e-3, k - hi)) / 0.74)

    tris = sum(len(f) - 2 for f in faces)
    stats = dict(name=m.name, tris=tris, bones=len(m.bones), mats=len(set(_matname(m, k, c or (0, 0, 0)) for k, c in fmat)), h=round(mxz, 2),
                 w=round(max(v.x for v in verts) - min(v.x for v in verts), 2), d=round(max(v.y for v in verts) - min(v.y for v in verts), 2))
    if out_dir:
        m._lift = _ground(m, verts, X['w'])
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, m.name + ".glb")
        _write(m, path, X, faces, fmat, fuv, loopn)
        stats['kb'] = os.path.getsize(path) // 1024
    return stats


# ---------------------------------------------------------------------- the GLB writer

def _write(m, path, X, faces, fmat, fuv, loopn, fps=30):
    binb = bytearray(); views, accs, share = [], [], []

    def acc(arr, ctype, typ, norm=False, target=None, mm=False, stride=None):
        while len(binb) % 4:
            binb.append(0)
        raw = arr.tobytes(); bv = dict(buffer=0, byteOffset=len(binb), byteLength=len(raw))
        if target:
            bv['target'] = target
        if stride:
            bv['byteStride'] = stride
        binb.extend(raw)
        if share and share[0] is not None:           # animation tracks lie one after the other in one view
            i, o = share[0]; views[i]['byteLength'] = len(binb) - o; a = dict(bufferView=i, byteOffset=bv['byteOffset'] - o, componentType=ctype, count=len(arr), type=typ)
        else:
            views.append(bv); a = dict(bufferView=len(views) - 1, componentType=ctype, count=len(arr), type=typ)
            if share:
                share[0] = (len(views) - 1, bv['byteOffset'])
        if norm:
            a['normalized'] = True
        if mm:
            q = arr.reshape(len(arr), -1); a['min'] = [float(x) for x in q.min(0)]; a['max'] = [float(x) for x in q.max(0)]
        accs.append(a)
        return len(accs) - 1

    names = list(m.bones); bi = {b: i for i, b in enumerate(names)}
    groups, order = {}, []
    for i, (k, c) in enumerate(fmat):
        nm = _matname(m, k, c or (0, 0, 0))
        if nm not in groups:
            groups[nm] = []; order.append((nm, k, c))
        groups[nm].append(i)
    prims, mats = [], []
    nv = 0; slim = getattr(m, 'slim', False)              # byte normals and paint, slow clips at 20 keys a second
    for nm, k, c in order:
        uvs = k in SURF and SURF[k][3]
        ids, rows, idx = {}, [], []
        for i in groups[nm]:
            f = faces[i]; ln = loopn[i]; uv = fuv[i]
            if slim and uvs and uv:                     # the picture repeats: bring each face home to -1..1
                a_, b_ = min(q[0] for q in uv), min(1 - q[1] for q in uv); uv = [(q[0] - math.floor(a_) - 1, q[1] + math.floor(b_) + 1) for q in uv]
            loc = []
            for j, v in enumerate(f):
                q = ln[j]
                key = (v, int(round(q.x * 180)), int(round(q.y * 180)), int(round(q.z * 180)), (round(uv[j][0], 4), round(uv[j][1], 4)) if uvs and uv else 0)
                if key not in ids:
                    ids[key] = len(rows); rows.append((v, q, uv[j] if uvs and uv else (0, 0)))
                loc.append(ids[key])
            if len(loc) == 4:                       # the shorter diagonal
                a, b = (X['v'][f[0]] - X['v'][f[2]]).length, (X['v'][f[1]] - X['v'][f[3]]).length
                idx += [loc[0], loc[1], loc[2], loc[0], loc[2], loc[3]] if a <= b else [loc[0], loc[1], loc[3], loc[1], loc[2], loc[3]]
            else:
                for j in range(1, len(loc) - 1):
                    idx += [loc[0], loc[j], loc[j + 1]]
        n = len(rows); nv += n
        pos = np.zeros((n, 3), np.float32); nb = 127 if slim else 32767; nor = np.zeros((n, 4), np.int8 if slim else np.int16); col = np.zeros((n, 4), np.uint16); tin = np.zeros(n, np.float32)
        jo = np.zeros((n, 4), np.uint8); c8 = slim and k != 'smoke'; we = np.zeros((n, 4), np.uint8); tex = np.zeros((n, 2), np.float32)
        for r, (v, q, uv) in enumerate(rows):
            p = X['v'][v]; pos[r] = (p.x, p.z, -p.y)
            l = q.length or 1.0
            nor[r, :3] = (round(q.x / l * nb), round(q.z / l * nb), round(-q.y / l * nb))
            cc = X['c'][v]; col[r] = [int(round(max(0.0, min(1.0, x)) * 65535)) for x in (cc[0], cc[1], cc[2], X['a'][v])]
            tin[r] = max(0.0, min(1.0, X["t"][v]))
            w = sorted(X['w'][v].items(), key=lambda kv: -kv[1])[:4]; tot = sum(x for _, x in w)
            b8 = [int(round(x / tot * 255)) for _, x in w]; b8[0] += 255 - sum(b8)
            for s, (bn, _) in enumerate(w):
                jo[r, s] = bi[bn]; we[r, s] = b8[s]
            tex[r] = (uv[0], 1 - uv[1])
        at = dict(POSITION=acc(pos, 5126, 'VEC3', target=34962, mm=True), NORMAL=acc(nor, 5120 if slim else 5122, 'VEC3', True, 34962, stride=4 if slim else 8), COLOR_0=acc(np.round(col / 257).astype(np.uint8), 5121, 'VEC4', True, 34962) if c8 else acc(col, 5123, 'VEC4', True, 34962),
                  JOINTS_0=acc(jo, 5121, 'VEC4', False, 34962), WEIGHTS_0=acc(we, 5121, 'VEC4', True, 34962), _TINT=acc(tin, 5126, "SCALAR", target=34962))
        if uvs:
            at['TEXCOORD_0'] = acc(tex, 5126, 'VEC2', target=34962) if not slim or np.abs(tex).max() > 1 else acc(np.round(tex * 32767).astype(np.int16), 5122, 'VEC2', True, 34962)
        ia = np.array(idx, np.uint16 if n < 65536 else np.uint32)
        prims.append(dict(attributes=at, indices=acc(ia, 5123 if n < 65536 else 5125, 'SCALAR', target=34963), material=len(mats)))
        mats.append(_matdef(m, k, c or (0, 0, 0)))

    S = math.sqrt(0.5); ROOTQ = Quaternion((S, -S, 0, 0))
    nodes = [dict(name=m.name + '_rig'), dict(name=m.name, mesh=0, skin=0)]
    nid = {b: i + 2 for i, b in enumerate(names)}
    ibm = np.zeros((len(names), 16), np.float32)
    B2Y = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    for b in names:
        hd, par = m.bones[b]
        n = dict(name=b)
        t = (hd.x, hd.z, -hd.y) if par is None else tuple(hd - m.bones[par][0])
        n['translation'] = [float(x) for x in t]
        if par is None:
            n['rotation'] = [-S, 0.0, 0.0, S]
        ch = [nid[c] for c in names if m.bones[c][1] == b]
        if ch:
            n['children'] = ch
        nodes.append(n)
        ibm[bi[b]] = np.array((Matrix.Translation(-hd) @ B2Y.inverted()).transposed(), np.float32).ravel()
    roots = [nid[b] for b in names if m.bones[b][1] is None]
    nodes[0]['children'] = [1] + roots
    js = dict(asset=dict(version='2.0', generator='aotd monlib_a'), scene=0, scenes=[dict(nodes=[0])], nodes=nodes,
              meshes=[dict(name=m.name, primitives=prims)], materials=mats,
              skins=[dict(joints=[nid[b] for b in names], inverseBindMatrices=acc(ibm, 5126, 'MAT4'), skeleton=roots[0])],
              extensionsUsed=['KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired=['KHR_mesh_quantization'])
    anims = []
    if slim:
        share.append(None)
    for cname, (dur, fn, loop) in m.clips.items():
        twin = next((a for a in anims if m.clips[a['name']] is m.clips[cname]), None)          # m.clips['move'] = m.clips['swim']: a second name for the same keys
        if twin:
            anims.append(dict(twin, name=cname)); continue
        nfr = _clip_frames(dur, m.rates[cname] if cname in getattr(m, 'rates', {}) else fps if not slim or dur <= 0.8 or cname == 'death' else 12 if cname == 'idle' else 20); lf = getattr(m, '_lift', {}).get(cname)
        tacc = acc(np.array([[dur * i / (nfr - 1)] for i in range(nfr)], np.float32), 5126, 'SCALAR', mm=True)
        poses = [m.pose_at(cname, i / (nfr - 1)) for i in range(nfr)]
        for i, p in enumerate(poses):
            x = i * (len(lf) - 1) / (nfr - 1) if lf else 0; a_, b_ = (lf[int(x)], lf[min(len(lf) - 1, int(x) + 1)]) if lf else ({}, {}); z_ = (0, 0, 0)          # the floor fix is worked out at 30 a second
            for b, d in ((q, [u + (w - u) * (x - int(x)) for u, w in zip(a_.get(q, z_), b_.get(q, z_))]) for q in {**a_, **b_}):
                r = list(p.get(b) or P()); r[0] += d[0]; r[1] += d[1]; r[2] += d[2]; p[b] = r
        sam, chn = [], []
        for b in sorted(set(b for p in poses for b in p)):
            assert b in m.bones, "clip %s of %s poses unknown bone %r" % (cname, m.name, b)
            root = m.bones[b][1] is None; rest = nodes[nid[b]]['translation']
            T, Q, Sc = [], [], []; prev = None
            for p in poses:
                v = p.get(b) or P()
                T.append((rest[0] + v[0], rest[1] + v[2], rest[2] - v[1]) if root else (rest[0] + v[0], rest[1] + v[1], rest[2] + v[2]))
                q = Euler((math.radians(v[3]), math.radians(v[4]), math.radians(v[5])), 'XYZ').to_quaternion()
                if root:
                    q = ROOTQ @ q
                g = [q.x, q.y, q.z, q.w]
                if prev and sum(a * c for a, c in zip(prev, g)) < 0:
                    g = [-a for a in g]
                prev = g; Q.append(g); Sc.append((v[6], v[7], v[8]))
            T = np.array(T, np.float32); Q = np.array(Q, np.float64); Sc = np.array(Sc, np.float32)
            rq = np.array([-S, 0, 0, S] if root else [0, 0, 0, 1])
            for arr, path_, dead in ((T, 'translation', np.abs(T - np.array(rest)).max() < 2e-5), (Q, 'rotation', np.abs(Q - rq).max() < 1e-5), (Sc, 'scale', np.abs(Sc - 1).max() < 1e-5)):
                if dead:
                    continue
                out = acc(np.round(arr * 32767).astype(np.int16), 5122, 'VEC4', True) if path_ == 'rotation' else acc(arr, 5126, 'VEC3')
                sam.append(dict(input=tacc, output=out) if slim else dict(input=tacc, output=out, interpolation='LINEAR')); chn.append(dict(sampler=len(sam) - 1, target=dict(node=nid[b], path=path_)))
        if chn:
            anims.append(dict(name=cname, samplers=sam, channels=chn))
    js['animations'] = anims
    while len(binb) % 4:
        binb.append(0)
    js.update(bufferViews=views, accessors=accs, buffers=[dict(byteLength=len(binb))])
    jb = json.dumps(js, separators=(',', ':')).encode('utf8')
    jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(binb)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb))
    print("MON verts %s: %d, animation frames %d" % (m.name, nv, sum(_clip_frames(c[0], fps) for c in m.clips.values())))


# ---------------------------------------------------------------------- registry

_build0 = monlib.build


def _build(m, out_dir=OUT, keep_scene=False):
    return build_a(m, out_dir) if isinstance(m, ModelA) else _build0(m, out_dir, keep_scene)


monlib.build = _build


def beast(name, tris=7000, size=1.0):
    """@model for ModelA models."""
    def wrap(fn):
        def go(m):
            m.__class__ = ModelA; m._init_a(); fn(m)
        REG[name] = (go, tris, size)
        return fn
    return wrap
