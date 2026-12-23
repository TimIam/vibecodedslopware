"""lumberjack and skipro.   blender --background --factory-startup --python tools/art/char-b.py -- lumberjack skipro

Both wear clothes cut from one connected body grid (torso, sleeves and legs share their vertices), so nothing opens at a shoulder
or a hip. Checks, stripes and chevrons are whole faces of that grid: they stay crisp without a texture and follow every fold.
Game space throughout, see rig.py."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import numpy as np, bpy, rig, base_body as bb
from mathutils import Vector
from rig import smooth, extra_bone, skin
from base_body import rgb, curve, lerp, TAU

# ------------------------------------------------------------------ one mesh, many colours and materials
class Geo:
    """Faces with their own colour and material over shared, smooth-shaded points. Weights come from `B`, where the point sat before
    it was pushed outwards, so a vest and the shirt under it always move together."""
    def __init__(s): s.V, s.B, s.F, s.M, s.C, s.U, s.A = [], [], [], [], [], [], []
    def pts(s, P, B=None):
        P = np.asarray(P, float).reshape(-1, 3); k = len(s.V); s.V += list(P); s.B += list(P if B is None else np.asarray(B, float).reshape(-1, 3)); return np.arange(k, k + len(P))
    def face(s, ids, mat, col, axis=None, uv=None):
        """axis: a point inside the part, to know which side is out."""
        ids = [int(i) for i in ids]; P = np.array([s.V[i] for i in ids]); n = sum(np.cross(P[i] - P[0], P[i + 1] - P[0]) for i in range(1, len(P) - 1))
        if axis is not None and n @ (P.mean(0) - axis) < 0: ids.reverse(); uv = uv[::-1] if uv is not None else None
        s.F.append(ids); s.M.append(mat); s.C.append(tuple(np.round(col, 4))); s.U.append(uv)
    def build(s, name, weigh, shade=None):
        V = np.array(s.V); N = np.zeros_like(V)
        for f in s.F:
            P = V[f]; k = len(f)
            for i in range(k):                                         # angle-weighted, so long and short faces count fairly
                a, b = P[(i + 1) % k] - P[i], P[i - 1] - P[i]; c = np.cross(a, b); l = np.linalg.norm(c)
                if l > 1e-12: N[f[i]] += c / l * math.atan2(l, a @ b)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        sh = np.ones((len(V), 3)) if shade is None else np.asarray(shade(V, N)) * np.ones((len(V), 3)); key, P, C, O, F, uv = {}, [], [], [], [], []
        for f, c, u in zip(s.F, s.C, s.U):
            g = []
            for j, i in enumerate(f):
                k = key.get((i, c))
                if k is None: k = key[(i, c)] = len(P); P.append(V[i]); C.append(np.clip(np.array(c) * sh[i], 0, 1)); O.append(i)
                g.append(k); uv.append(u[j] if u is not None else (V[i][0] + V[i][2], V[i][1]))
            F.append(g)
        o = rig.mesh(name, P, F, s.M[0], np.array(C), uv); me = o.data; names = list(dict.fromkeys(s.M))
        for m in names[1:]: me.materials.append(rig.material(m))
        me.polygons.foreach_set('material_index', [names.index(m) for m in s.M]); nb = rig.to_blender(N[O]); me.normals_split_custom_set([tuple(nb[l.vertex_index]) for l in me.loops]); me.update()
        return rig.set_weights(o, weigh(np.array(s.B)[O]))

def wbody(P, hem=1.):
    """Weights of the whole body as one soft field: no seam between what the torso, a sleeve and a leg think."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x); W = {}
    def put(b, w): W[b] = W.get(b, 0) + w
    arm = smooth(.120, .285, ax) * smooth(1.07, 1.23, y); fo = smooth(.45 - .080, .45 + .080, ax); ha = smooth(.655, .705, ax)
    leg = (1 - arm) * smooth(.90, .70, y) * hem; half = .003 + .050 * smooth(.70, .80, y); L = np.clip(smooth(-1, 1, x / half), 0, 1); sh = smooth(.45 + .090, .45 - .090, y); ft = smooth(.165, .085, y)
    t = 1 - arm - leg; sp = smooth(.90, 1.06, y); ch = smooth(1.07, 1.25, y); ne = smooth(1.365, 1.435, y) * .55 * smooth(.16, .08, ax)
    put('hips', t * (1 - sp)); put('spine', t * sp * (1 - ch)); put('chest', t * sp * ch * (1 - ne)); put('neck', t * sp * ch * ne)
    for s, m, l in (('L', x > 0, L), ('R', x <= 0, 1 - L)):
        put('upperarm.' + s, m * arm * (1 - fo)); put('forearm.' + s, m * arm * fo * (1 - ha)); put('hand.' + s, m * arm * fo * ha)
        put('thigh.' + s, leg * l * (1 - sh)); put('shin.' + s, leg * l * sh * (1 - ft)); put('foot.' + s, leg * l * sh * ft)
    return W

# ------------------------------------------------------------------ the body grid
N = 24                                                                  # columns round the torso; 0 = front centre, 6 = left side
class Body:
    """T: torso rows x 24. A['L'/'R']: sleeve rings x 16, the first is the armhole. G['L'/'R']: leg rings x 16, the first is the hip.
    rows: heights, bottom up; the four quads above rows[hole] are the armhole. rx, rz: half width and depth by height."""
    def __init__(s, rows, hole, rx, rz, arm, armr, leg, legr, legc=lambda y: .104, front=lambda y: 0 * y, back=lambda y: 0 * y, chev=None, p=2.35, drop=.014, crotch=.775, K=3, legz=lambda y: 0 * y, zoff=-.004):
        s.rows, s.hole = np.array(rows, float), hole; th = np.arange(N) / N * TAU; s.th = th; c, n = np.cos(th), np.sin(th); k = (np.abs(c) ** p + np.abs(n) ** p) ** (-1 / p); s.T = np.zeros((len(rows), N, 3))
        for r, y in enumerate(rows):
            Y = np.full(N, y) + (chev(r, th) if chev else 0); s.T[r] = np.stack([curve(rx, Y) * k * n, Y, curve(rz, Y) * k * c + np.where(c > 0, front(Y) * c, back(Y) * c) + zoff], 1)
        s.A, s.G, s.armx = {}, {}, {}
        for sd, kx in (('L', 1), ('R', -1)):
            ids = [(hole, j) for j in range(4, 8)] + [(hole + i, 8) for i in range(4)] + [(hole + 4, j) for j in range(8, 4, -1)] + [(hole + i, 4) for i in range(4, 0, -1)]
            s.__dict__['hole' + sd] = [(r, j if kx > 0 else (N - j) % N) for r, j in ids]; H = np.array([s.T[r, j] for r, j in s.__dict__['hole' + sd]]) * (kx, 1, 1)
            an = -math.pi / 4 - np.arange(16) / 16 * TAU; R = [H]                          # from front-bottom, under, back, top, front
            X = np.array(arm); xe = X[K - 1]; s.armx[sd] = np.r_[H[:, 0].mean(), X]
            for i, x in enumerate(arm):
                r = curve(armr, x); f = min(1, (i + 1) / K); cy = 1.33 - drop * smooth(.50, .22, x); ring = np.stack([np.full(16, x), cy + r * np.sin(an), .97 * r * np.cos(an)], 1)
                if f < 1: g = smooth(0, 1, f); q = lerp(H, ring, g); q[:, 0] = lerp(H[:, 0], np.full(16, xe), f); ring = q
                R.append(ring)
            s.A[sd] = np.array(R) * (kx, 1, 1)
            zf, zb = s.T[0, 0, 2], s.T[0, 12, 2]; H = np.concatenate([s.T[0, [(j * kx) % N for j in range(13)]], [[0, crotch + .004, zb * .5], [0, crotch - .006, 0], [0, crotch + .004, zf * .5]]]) * np.array([[kx, 1, 1]]); a = np.arange(16) / 16 * TAU - math.pi / 4; R = [H]
            for i, y in enumerate(leg):
                r = curve(legr, y); cx = legc(y); f = min(1, (i + 1) / K); ring = np.stack([cx + r * np.sin(a), np.full(16, y), legz(y) + r * np.cos(a)], 1)
                ring[:, 0] = np.maximum(ring[:, 0], .009)
                if f < 1: g = smooth(0, 1, f); q = lerp(H, ring, g); q[:, 1] = lerp(H[:, 1], np.full(16, leg[K - 1]), f); q[:, 0] = np.maximum(q[:, 0], .006); ring = q
                R.append(ring)
            s.G[sd] = np.array(R) * (kx, 1, 1)
        s.leg, s.arm = np.array(leg), np.array(arm)
    def at(s, V): return np.r_[s.depth, np.zeros(len(V) - len(s.depth))]     # how far each point was pushed out: creases are darker
    def ids(s, g, off=None):
        s.depth = np.zeros(0)
        """Put the points into a Geo; off(part, P, normal, row, col) -> metres outwards. Shared points are moved once."""
        def nrm(G, ax):                                                 # normals of a ring grid
            u = np.roll(G, -1, 1) - np.roll(G, 1, 1); v = np.gradient(G, axis=0); n = np.cross(u, v); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); return n * np.where((n * (G - ax)).sum(2) < 0, -1, 1)[..., None]
        def put(part, G, ax):
            n = nrm(G, ax); r, c = np.indices(G.shape[:2]); d = 0 if off is None else off(part, G, n, r, c)
            s.depth = np.r_[s.depth, np.zeros(len(g.V) - len(s.depth)), np.broadcast_to(d, G.shape[:2]).ravel()]; return g.pts(G + n * (np.broadcast_to(d, G.shape[:2])[..., None]), G).reshape(G.shape[:2])
        ax = s.T.mean(1, keepdims=True) * (0, 1, 0); T = put('torso', s.T, ax); out = {'T': T}
        for sd, kx in (('L', 1), ('R', -1)):
            A = s.A[sd]; a = np.zeros(A.shape[:2], int); a[1:] = put('arm.' + sd, A, np.stack([A[..., 0], np.full(A.shape[:2], 1.32), 0 * A[..., 0]], -1))[1:]; a[0] = [T[r, j] for r, j in s.__dict__['hole' + sd]]; out['A' + sd] = a
            G = s.G[sd]; b = np.zeros(G.shape[:2], int); w = put('leg.' + sd, G, np.stack([np.full(G.shape[:2], .104 * kx), G[..., 1], 0 * G[..., 0]], -1)); b[1:] = w[1:]; b[0, :13] = [T[0, (j * kx) % N] for j in range(13)]; b[0, 13:] = w[0, 13:] if sd == 'L' else out['GL'][0, [13, 14, 15]]; out['G' + sd] = b
        return out

def grid_faces(g, I, paint, axis, rows=None, cols=None, wrap=True, skip=None):
    """paint(r, c) -> (material, colour) or None for no face. axis(r) -> a point inside. UVs run round and along, in metres."""
    R, S = I.shape; V = g.V; cols = range(S if wrap else S - 1) if cols is None else cols; u = np.r_[0, np.cumsum([np.linalg.norm(V[I[R // 2, (c + 1) % S]] - V[I[R // 2, c]]) for c in range(S)])]; v = np.r_[0, np.cumsum([np.linalg.norm(V[I[r + 1, 0]] - V[I[r, 0]]) for r in range(R - 1)])]
    for r in (range(R - 1) if rows is None else rows):
        for c in cols:
            if skip and skip(r, c): continue
            q = paint(r, c)
            if q: g.face([I[r, c], I[r, (c + 1) % S], I[r + 1, (c + 1) % S], I[r + 1, c]], q[0], q[1], np.asarray(axis(r), float), [(u[c], v[r]), (u[c + 1], v[r]), (u[c + 1], v[r + 1]), (u[c], v[r + 1])])

def cap(g, ring, mat, col, inward):
    """Close an end with a fan towards a new centre point. inward: a point behind it."""
    P = np.array([g.V[i] for i in ring]); c = g.pts(P.mean(0), np.array([g.B[i] for i in ring]).mean(0))[0]
    for i in range(len(ring)): g.face([ring[i], ring[(i + 1) % len(ring)], c], mat, col, np.asarray(inward, float), [(0, 0), (.02, 0), (.01, .02)])

def in_hole(body, r, c): return body.hole <= r < body.hole + 4 and (4 <= c < 8 or 16 <= c < 20)

def soft(P, seed=0.): return bb.wobble(P[:, 0] * 9, P[:, 1] * 11, P[:, 2] * 9, seed=seed)

def roll(name, path, r, mat, col, weigh, base=None, segs=6, closed=False, lump=0., up=(0, 1, 0), squash=1., taper=False, seed=0., rib=0):
    """Piping, fur trim, hems and seams: a thin tube through many points, lumpy if wanted. base: where its weights are read."""
    P = np.asarray(path, float); n = len(P); T = (np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else np.gradient(P, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    U = np.zeros((n, 3)); u = np.cross(up, T[0]); u /= max(np.linalg.norm(u), 1e-9)
    for i in range(n):
        if closed: u = P[i] - P.mean(0)                                  # a loop looks away from its middle, so its ends meet
        u = u - T[i] * (u @ T[i]); u /= max(np.linalg.norm(u), 1e-9); U[i] = u
    W = np.cross(T, U); a = np.arange(segs) / segs * TAU; rr = np.broadcast_to(r, n).astype(float).copy()
    if taper: t = np.linspace(0, 1, n); rr = rr * np.clip(np.sin(math.pi * np.clip(t, .03, .97)) ** .5, .15, 1)
    rad = rr[:, None] * (1 + lump * np.sin(np.arange(n)[:, None] * 2.4 + a * 2 + seed)) * (1 + rib * (np.arange(n)[:, None] % 2 - .5)); G = P[:, None] + U[:, None] * (rad * np.cos(a))[..., None] + W[:, None] * (rad * np.sin(a) * squash)[..., None]
    if closed: G = np.concatenate([G, G[:1]])
    g = Geo(); B = P if base is None else np.asarray(base, float); B = np.concatenate([B, B[:1]]) if closed else B; I = g.pts(G, np.repeat(B[:, None], segs, 1)).reshape(G.shape[:2])
    if closed: I[-1] = I[0]
    C = np.concatenate([P, P[:1]]) if closed else P
    grid_faces(g, I, lambda r_, c: (mat, rgb(col) if not callable(col) else col(r_ / n)), lambda r_: (C[r_] + C[r_ + 1]) / 2)
    if not closed: cap(g, I[0], mat, rgb(col) if not callable(col) else col(0), P[1]); cap(g, I[-1], mat, rgb(col) if not callable(col) else col(1), P[-2])
    return g.build(name, weigh if callable(weigh) else lambda B_: rig.weights(B_, weigh))

def slab(name, c, half, mat, col, how, rot=(0, 0, 0), bevel=.25, dome=0.):
    """A small cushion-edged block (buckles, badges, clasps): 44 tris."""
    hx, hy, hz = half; b = min(hx, hy) * bevel; g = Geo(); ring = lambda x, y, z: [(x - b, -y, z), (x, -y + b, z), (x, y - b, z), (x - b, y, z), (-x + b, y, z), (-x, y - b, z), (-x, -y + b, z), (-x + b, -y, z)]
    from mathutils import Euler; M = np.array(Euler(rot).to_matrix()); P = np.array(ring(hx, hy, -hz) + ring(hx, hy, hz * .35) + ring(hx - b * .8, hy - b * .8, hz)) @ M.T + c; I = g.pts(P).reshape(3, 8); c = np.asarray(c, float)
    grid_faces(g, I, lambda r, k: (mat, rgb(col)), lambda r: c); top = g.pts(c + M @ np.array([0, 0, hz + dome]))[0]
    for k in range(8): g.face([I[2, k], I[2, (k + 1) % 8], top], mat, rgb(col), c, [(0, 0), (.02, 0), (.01, .02)])
    return g.build(name, lambda B: rig.weights(B, how))

# ------------------------------------------------------------------ hands
def gloves(mat, col, size=1., cuff=None, cuff_mat='srf_knit', back=None, tips=None, seam=None, fat=1., cuff_r=(.050, .058, .062, .060), cuff_x=(.690, .668, .645, .622), roll_r=.0):
    """Work and racing gloves with four fingers and a thumb, half curled round where a snowball sits (hand-local .085, -.060, .010). ~480 tris a hand."""
    out = []; bc = rgb(col); kc = rgb(back) if back else bc; tc = rgb(tips) if tips else bc
    for sd, k in (('L', 1), ('R', -1)):
        g = Geo(); m = np.array([k, 1, 1]); a = np.arange(10) / 10 * TAU
        t = [(.668, .036, .030, 1.330, .000), (.690, .038, .031, 1.330, .001), (.712, .046, .031, 1.329, .003), (.738, .051, .029, 1.327, .001), (.760, .050, .025, 1.323, .000), (.772, .044, .018, 1.319, .000)]
        R = np.array([np.stack([np.full(10, .672 + (x - .672) * size), cy + h * size * fat * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .85, cz + w * size * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .8], 1) for x, w, h, cy, cz in t]); I = g.pts(R * m).reshape(6, 10)
        grid_faces(g, I, lambda r, c: (mat, kc if r in (2, 3) and 1 <= c <= 3 else bc), lambda r: R[r:r + 2].reshape(-1, 3).mean(0) * m); cap(g, I[-1], mat, bc, R[3].mean(0) * m)
        for f, (z, l, w, dz) in enumerate(((.0365, .92, .0148, .010), (.0125, 1.04, .0155, .003), (-.0120, 1., .0150, -.003), (-.0350, .82, .0135, -.009))):
            q = np.array([(-.012, .001), (.012, .003), (.034, -.006), (.052, -.024), (.060, -.042)]) * l * size; p = np.stack([.672 + (.760 - .672) * size + q[:, 0], 1.324 + q[:, 1], z * size + dz * np.linspace(0, 1, 5) * size], 1)
            rr = np.array([.92, 1.06, .98, 1.03, .90]) * w * size * fat; b = np.arange(6) / 6 * TAU; T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); Z = np.array([0, 0, 1.]); Q = p[:, None] + (np.cos(b)[:, None] * Z)[None] * rr[:, None, None] + np.sin(b)[None, :, None] * np.cross(Z, T)[:, None] * rr[:, None, None]
            J = g.pts(Q * m).reshape(5, 6); grid_faces(g, J, lambda r, c: (mat, tc if r >= 3 else bc), lambda r: p[r:r + 2].mean(0) * m)
            e = g.pts((p[-1] + T[-1] * w * .75 * size) * m)[0]
            for c in range(6): g.face([J[-1, c], J[-1, (c + 1) % 6], e], mat, tc, p[-1] * m, [(0, 0), (.02, 0), (.01, .02)])
        p = np.array([(.700, 1.326, .020), (.716, 1.320, .046), (.735, 1.311, .063), (.754, 1.299, .072), (.768, 1.287, .074)]); p[:, 0] = .672 + (p[:, 0] - .672) * size; p[:, 2] *= size; rr = np.array([.021, .0215, .0185, .0185, .0155]) * size * fat; b = np.arange(7) / 7 * TAU; T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.cross((0, 1, 0), T); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(T, u)
        Q = p[:, None] + (np.cos(b)[None, :, None] * u[:, None] + np.sin(b)[None, :, None] * w[:, None]) * rr[:, None, None]; J = g.pts(Q * m).reshape(5, 7); grid_faces(g, J, lambda r, c: (mat, tc if r >= 3 else bc), lambda r: p[r:r + 2].mean(0) * m); e = g.pts((p[-1] + T[-1] * .012 * size) * m)[0]
        for c in range(7): g.face([J[-1, c], J[-1, (c + 1) % 7], e], mat, tc, p[-1] * m, [(0, 0), (.02, 0), (.01, .02)])
        out.append(g.build('glove.' + sd, lambda B, sd=sd: rig.weights(B, 'hand.' + sd), lambda V, n: (.86 + .14 * smooth(-1, .3, n[:, 1]) + .05 * soft(V * 3))[:, None]))
        if cuff:
            g = Geo(); a = np.arange(12) / 12 * TAU; cr = np.array(cuff_r); cx = np.array(cuff_x); X = np.r_[cx, cx[-1] + .004]; r_ = np.r_[cr, cr[-1] * .84]; R = np.array([np.stack([np.full(12, x), 1.33 + r * np.sin(a), r * np.cos(a)], 1) for x, r in zip(X, r_)]); I = g.pts(R * m).reshape(R.shape[:2]); cc = rgb(cuff); sc = rgb(seam) if seam else cc
            grid_faces(g, I, lambda r, c: (cuff_mat, sc if r == len(cx) - 2 else cc * (.6 if r == len(cx) - 1 else 1)), lambda r: np.array([(X[r] + X[r + 1]) / 2 + (.03 if r == len(cx) - 1 else 0), 1.33, 0]) * m); 
            def follow(B, sd=sd): w = .22 + .78 * smooth(cx[-1] + .012, cx[0] - .012, np.abs(B[:, 0])); return {'hand.' + sd: w, 'forearm.' + sd: 1 - w}      # the wide end stays round the sleeve when the wrist bends
            out.append(g.build('gcuff.' + sd, follow))
    return out

# ------------------------------------------------------------------ hair by the lock
def lock(name, pts, r, col, tip=None, how='head', flat=.55, up=(0, 0, 1), n=6, segs=6, mat='srf_hair', root=.25, fat=.42, tipfrom=.45):
    """A lock of hair: slim where it leaves the skin, fullest at `fat` of its length, a point at the end; darker root, `tip` colour last."""
    pts = np.asarray(pts, float); u = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n); path = np.stack([curve(list(zip(u, pts[:, i])), T) for i in range(3)], 1); w = r * curve([(0, root), (fat, 1), (.8, .62), (1, .06)], T); c, k = rgb(col), rgb(tip or col)
    def paint(P): s = np.linalg.norm(P - path[0], axis=1) / max(np.linalg.norm(path[-1] - path[0]), 1e-6); return c * (.72 + .28 * smooth(0, .4, s))[:, None] + (k - c) * smooth(tipfrom, 1, s)[:, None]
    o = bb.tube(name, path, w, w * flat, segs, mat, paint, up, cap=(False, False)); return skin(o, how) if isinstance(how, str) else rig.set_weights(o, how(rig.verts_of(o)))

def edge_points(H, ph, y):
    """Points of the face at azimuth ph and height y (both arrays, relative to the head centre)."""
    lo, hi = np.zeros(len(ph)), np.full(len(ph), math.pi * .98); f = lambda la: H.cast(np.stack([np.sin(la) * np.sin(ph), np.cos(la), np.sin(la) * np.cos(ph)], -1), 0.)
    for _ in range(20): mid = (lo + hi) / 2; up = f(mid)[:, 1] > y; lo = np.where(up, mid, lo); hi = np.where(up, hi, mid)
    return f(lo)

def eyes(H, *a, **k):
    """bb.eyes without the back of the eyeballs, which no lid ever uncovers."""
    out = bb.eyes(H, *a, **k)
    for o in out:
        if o.name.startswith('eye') and not o.name.startswith('eyerim'): zc = H.C[2] + H.eye_c[2]; cut(o, lambda c: c[:, 2] < zc + H.eye_r * .38)
    return out

def recolour(objs, frm, to):
    """Move parts from one material to another: a character can only afford about eight."""
    for o in objs:
        for i, m in enumerate(o.data.materials):
            if m.name == frm: o.data.materials[i] = rig.material(to)
    return objs

def repaint_boots(objs, pick):
    """Boots with hard colour edges: pick(centre) -> (material, colour) for each face; bb.boots alone smears a toe cap over a whole quad."""
    out = []
    for o in objs:
        if not o.name.startswith('boot.'): out.append(o); continue
        V = rig.verts_of(o); g = Geo(); g.pts(V); sd = 'boot.' + ('L' if V[:, 0].mean() > 0 else 'R')
        for f in o.data.polygons: ids = list(f.vertices); m, c = pick(V[ids].mean(0)); g.face(ids, m, c)
        bpy.data.objects.remove(o); out.append(g.build(sd, lambda B, sd=sd: rig.weights(B, sd), lambda V, n: (.74 + .26 * smooth(.03, .12, V[:, 1]))[:, None]))
    return out

def cut(ob, dead):
    """Remove faces nobody can see. dead(centres in game space) -> bool array."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data); fs = list(bm.faces); k = dead(rig.to_game(np.array([f.calc_center_median() for f in fs]))); bmesh.ops.delete(bm, geom=[f for f, d in zip(fs, k) if d], context='FACES'); bm.to_mesh(ob.data); bm.free(); return ob


# ================================================================== LUMBERJACK
def lumberjack():
    rig.reset(); rng = np.random.default_rng(7)
    BEARD, DARK, LIGHT, FROST = '#693a20', '#3a2015', '#8f5630', '#f2f8fc'
    class Face(bb.Head):
        def sdf(s, p):
            d = super().sdf(p); q = p.copy(); q[..., 0] = np.abs(q[..., 0])
            d = bb._su(d, bb._ell(q, (.072, -.030, .094), (.034, .026, .026)), .022)                                # apple cheeks, pushed up by the grin
            d = bb._ss(d, bb._cap(q, (.030, -.022, .150), (.052, -.052, .146), .003, .003), .010); return d         # fold from nose to beard
        def tint(s, P):
            c = super().tint(P); p = P - s.C; r = rgb(s.skin) * (1.0, .42, .36); k = .62 * np.exp(-(p[:, 0] / .034) ** 2 - ((p[:, 1] + .036) / .024) ** 2) * smooth(.125, .15, p[:, 2]) + .45 * np.exp(-((np.abs(p[:, 0]) - .078) / .026) ** 2 - ((p[:, 1] + .034) / .020) ** 2) * smooth(.04, .08, p[:, 2]); c = c + (r - c) * np.clip(k, 0, 1)[:, None]; u = (smooth(-.026, -.040, p[:, 1]) * smooth(.075, .055, p[:, 2]))[:, None]; return c + (rgb(BEARD) * .8 - c) * u      # under the ear the beard grows on into the hair
    H = Face(skin='#e9a884', width=1.13, height=1.03, depth=1.05, jaw=1.12, chin=.9, cheeks=1.35, nose=1.62, nose_len=.78, nose_up=.004, brow=1.5, eye=1.0, eye_gap=1.0, blush=1.3, smile=1., lips=.7, ears=1.05)
    P = [cut(o, lambda c: ((c[:, 1] < 1.47) & (c[:, 2] < .135)) | ((c[:, 1] < 1.44) & (c[:, 2] > .02)) | ((c[:, 2] < -.07) & (c[:, 1] < 1.60)) | (c[:, 1] < 1.425)) if o.name.startswith('face') else o for o in bb.head(H, 28, 21, back=1.655, neck=False)]
    P.append(skin(bb.tube('neck', [(0, y, -.012) for y in (1.34, 1.42, 1.50)], [.070, .068, .078], None, 9, 'srf_skin', rgb(BEARD) * .7, (0, 0, 1), cap=(False, False)), 'neck'))
    P += bb.hair(H, BEARD, front=.10, side=-.050, back=-.158, thick=.020, fringe=0, under_hat=.40, cols=18, rows=5, seed=2)
    P += eyes(H, '#4d86a8', lid=.27, lower=.34, slant=-.09) + bb.mouth(H, 'grin', 1.12)
    for sd, k in (('L', 1), ('R', -1)):                                  # brows like two caterpillars: three locks each
        extra_bone('brow.' + sd, 'head', H.C + np.array([k * .058, .052, .13]))
        for j, (x0, x1, y0, y1, r) in enumerate(((.014, .076, .055, .067, .0175), (.050, .112, .066, .044, .0150))):
            xs = np.linspace(x0, x1, 3); ys = np.array([y0, (y0 + y1) / 2 + .004, y1]); z = H.front(xs, ys, .006); P.append(lock('brow', np.stack([xs * k, ys, z], 1) + H.C, r, BEARD, LIGHT if j == 1 else None, 'brow.' + sd, .7, n=5, segs=4, root=.7, fat=.35))

    # ---- the beard: one big swelling shape that hugs the jaw, with grooves, then loose locks to break its edge
    C = 35; ph = np.linspace(-2.25, 2.25, C); ap = np.abs(ph); yt = curve([(0, -.112), (.22, -.106), (.42, -.074), (.75, -.050), (1.2, -.024), (1.50, .026), (1.72, -.022), (2.25, -.030)], ap); E = edge_points(H, ph, yt); rho = np.hypot(E[:, 0], E[:, 2]); az = np.arctan2(E[:, 0], E[:, 2])
    lobe = .5 + .5 * np.cos(ph * 9.4 + .9 * np.sin(ph * 1.7)); yb = curve([(0, -.375), (.35, -.352), (.8, -.262), (1.2, -.165), (1.72, -.125), (2.25, -.105)], ap) + .055 * (1 - lobe) * smooth(1.9, 1.2, ap); rm = curve([(0, .200), (.5, .188), (1.0, .166), (1.72, .134), (2.25, .122)], ap); K = np.linspace(0, 1, 6); t = np.array([0, .06, .15, .26, .38, .49, .60, .71, .82, 1.]); G = np.zeros((len(t), C, 3))
    for c in range(C):
        rr = curve(list(zip(K, [rho[c] - .005, rho[c] + .018, rm[c], rm[c] * .93, rm[c] * .62, .045])), t); yy = curve(list(zip(K, [-yt[c], -yt[c] + .004, -lerp(yt[c], yb[c], .34), -lerp(yt[c], yb[c], .72), -yb[c], -yb[c] - .012])), t) * -1
        g_ = np.sin(ph[c] * 9.5 + .9 * np.sin(t * 5 + ph[c] * 2)); rr = rr + (.0065 * g_ + .024 * (lobe[c] - .55) * smooth(.22, .65, t)) * smooth(.08, .3, t) * smooth(1.02, .8, t); G[:, c] = np.stack([np.sin(az[c]) * rr, yy, np.cos(az[c]) * rr], 1)
    extra_bone('jig_beard', 'head', H.C + np.array([0, -.150, .120]), 1.7)
    def wbeard(B): q = B - H.C; w = smooth(-.13, -.27, q[:, 1]) * smooth(.02, .10, q[:, 2]) * .85; return {'head': 1 - w, 'jig_beard': w}
    def beard_col(V, n):
        q = V - H.C; b = rgb(BEARD); a = np.arctan2(q[:, 0], q[:, 2]); g_ = .5 + .5 * np.sin(a * 9.5 + .9 * np.sin(np.clip(-q[:, 1] * 6, 0, 2) * 2.5 + a * 2)); c = rgb(DARK) + (rgb(LIGHT) - rgb(DARK)) * (.15 + .75 * g_)[:, None]
        f = np.clip(smooth(-.20, -.32, q[:, 1]) * (.35 + .65 * g_) + .75 * smooth(.30, .75, bb.wobble(q[:, 0] * 40, q[:, 1] * 30, seed=3)) * g_ * smooth(-.10, -.16, q[:, 1]), 0, .92); return c + (rgb(FROST) - c) * f[:, None]
    g = Geo(); I = g.pts(G + H.C).reshape(len(t), C); grid_faces(g, I, lambda r, c: ('srf_hair', (1, 1, 1)), lambda r: H.C + (0, -.10, .0), wrap=False); P.append(g.build('beard', wbeard, beard_col))
    for k in (1, -1):                                                    # moustache: hides the upper lip, tips turned up and frozen
        for (x, y), r, tip in ((((-.004, .036, .070, .096), (-.074, -.080, -.098, -.084)), .0215, FROST), (((.008, .042, .080, .112), (-.070, -.073, -.080, -.058)), .0165, LIGHT)):
            x, y = np.array(x), np.array(y); z = H.front(x, y, .010) + (.000, .008, .010, .010); P.append(lock('moustache', np.stack([x * k, y, z], 1) + H.C, r, BEARD, tip, 'head', .72, n=6, segs=5, root=.45, fat=.38, tipfrom=.55))
    for x, l in ((-.080, .036), (.078, .028)):              # icicles; nobody has told him
        z = float(H.front(abs(x), -.096, .022)); P.append(skin(bb.tube('icicle', H.C + np.array([(x, -.094, z), (x, -.094 - l * .5, z + .002), (x, -.094 - l, z + .002)]), [.0052, .0036, .0004], None, 5, 'srf_plastic', (.72, .88, 1.), (0, 0, 1), cap=(False, False)), 'head'))
    P += bb.beanie(H, 'team2_knit', '#ffffff', 'team2_knit', '#ffffff', brim=.083, tall=.044, pom=None, back_drop=.050)
    P.pop(); hat = P[-1]
    def soften(o):                                                       # a worn crown, not a gnome's
        for v in o.data.vertices: r = math.hypot(v.co.x, v.co.y + .02); v.co.z -= .022 * math.exp(-(r / .042) ** 2)
    soften(hat); n_ = 22; a = np.arange(n_) / n_ * TAU; e_ = edge_points(H, a, .083 - .050 * (1 - np.cos(a)) / 2 - .012 * np.abs(np.sin(a))); P.append(roll('cuff', e_ + H.C + np.stack([np.sin(a), 0 * a, np.cos(a)], 1) * .016 + (0, .006, 0), .0155, 'team2_knit', (1, 1, 1), 'head', None, 5, True, squash=1.95, rib=.10)); rig.paint(hat, lambda V: np.ones((len(V), 3)) * (.80 + .20 * smooth(.09, .16, V[:, 1] - H.C[1]))[:, None])

    # ---- clothes: plaid shirt with rolled sleeves, thermal under it, open vest, braces, canvas trousers
    rx = [(.78, .178), (.84, .198), (.92, .212), (1.02, .218), (1.12, .226), (1.20, .232), (1.27, .228), (1.32, .210), (1.36, .176), (1.395, .124), (1.43, .094)]
    rz = [(.78, .148), (.84, .160), (.92, .164), (1.02, .164), (1.12, .166), (1.20, .163), (1.27, .152), (1.32, .136), (1.36, .116), (1.395, .094), (1.43, .084)]
    belly = lambda y: .052 * np.exp(-((y - .985) / .120) ** 2) + .010 * np.exp(-((y - 1.22) / .07) ** 2)
    rows = [.80, .845, .890, .935, .980, 1.025, 1.070, 1.115, 1.160, 1.200, 1.238, 1.278, 1.318, 1.356, 1.392, 1.425]; hole = 10
    arm = [.248, .276, .304, .332, .360, .388, .414, .438, .462, .486, .510, .534]; armr = [(.2, .098), (.29, .097), (.37, .089), (.45, .080), (.55, .076)]
    leg = [.748, .700, .635, .570, .515, .465, .415, .362, .312, .262]; legr = [(.25, .098), (.29, .104), (.36, .100), (.45, .100), (.58, .108), (.70, .112), (.78, .115)]
    B = Body(rows, hole, rx, rz, arm, armr, leg, legr, front=belly, drop=.018)
    def off(part, G, n, r, c):
        x, y, z = np.abs(G[..., 0]), G[..., 1], G[..., 2]; sd = np.sign(G[..., 0] + 1e-9)
        if part[:3] == 'arm':                                            # cushions between creases: tight at the elbow, loose above it
            a = np.arctan2(y - 1.33, z); e = np.exp(-((x - .45) / .075) ** 2); u = x / .056 + .55 * np.sin(a + .6 * sd) + .3 * sd; return (.004 + .008 * e) * np.cos(u * TAU / 1) * smooth(.20, .27, x) + .004 * np.sin(a * 2 + x * 21 + sd)
        if part[:3] == 'leg':
            a = np.arctan2(G[..., 0] * sd - .104, z); e = np.exp(-((y - .455) / .07) ** 2) * (.45 + .55 * (z < 0)) + 1.1 * smooth(.40, .30, y); u = y / .098 + .5 * np.sin(a * 1 + sd) + .2 * sd; return (.003 + .0085 * e) * np.cos(u * TAU) * smooth(.80, .70, y) + .005 * np.sin(a * 2 + y * 13 + sd * 1.3) * smooth(.80, .70, y)
        return .004 * np.sin(G[..., 0] * 30 + y * 44) * smooth(1.40, 1.3, y) - .012 * smooth(-.03, -.08, z) * smooth(.98, 1.05, y) * smooth(1.42, 1.38, y)     # tucked in under the vest
    A, D, K_ = (1., 1., 1.), (.40, .37, .36), (.085, .075, .075)            # buffalo check: team colour, half, nearly black
    chk = lambda a, b: K_ if a and b else A if not (a or b) else D
    g = Geo(); I = B.ids(g, off); ax = lambda r: (0, B.rows[r], 0); belt = 1; trouser = rgb('#5d4733')
    open_ = lambda r, c: c < 4 or c >= 20 or r >= 8 and (2 <= c < 10 or 14 <= c < 22)                                    # what the vest leaves in sight
    grid_faces(g, I['T'], lambda r, c: None if r in (1, 2) and not open_(r, c) else ('srf_cloth', trouser) if r < 3 else ('team', chk((c // 2) % 2 == 0, (r // 2) % 2 == 1)) if open_(r, c) or r >= 14 else None, ax, skip=lambda r, c: in_hole(B, r, c))
    for sd, kx in (('L', 1), ('R', -1)):
        grid_faces(g, I['A' + sd], lambda r, c: ('team', chk((c // 2) % 2 == 0, (r // 2) % 2 == 0)), lambda r: (kx * (B.armx[sd][r] + .02), 1.32, 0))
        knee = lambda r, c: rgb('#8a6a48') if 4 <= r <= 6 and c in (0, 1, 2, 3) else trouser
        grid_faces(g, I['G' + sd], lambda r, c: ('srf_cloth', knee(r, c)), lambda r: (kx * .104, B.leg[max(0, min(r, len(leg) - 1))], 0))
    def shade(V, n): return ((1 + .05 * soft(V, 2)) * (.78 + .22 * smooth(.2, .7, V[:, 1])) * (.90 + .16 * smooth(-.009, .008, B.at(V))))[:, None] * np.array([1., .985, .97])
    cap(g, I['T'][-1], 'team', K_, (0, 1.3, 0)); P.append(g.build('shirt', wbody, shade))
    # rolled cuff and the waffle-knit sleeve below it
    for sd, k in (('L', 1), ('R', -1)):
        a = np.arange(16) / 16 * TAU; g = Geo(); prof = [(.508, .082), (.514, .096), (.538, .101), (.560, .094), (.556, .070)]; R = np.array([np.stack([np.full(16, x + .004 * np.sin(a * 2 + k)), 1.33 + r * np.sin(a), r * np.cos(a) * .98], 1) for x, r in prof]) * (k, 1, 1); I = g.pts(R).reshape(len(prof), 16)
        grid_faces(g, I, lambda r, c: ('team', chk((c // 2) % 2 == 1, r >= 2)), lambda r: np.array([(.538 if r else .530) * k, 1.33, 0])); P.append(g.build('rolled.' + sd, wbody))
        xs = np.array([.548, .590, .640, .690]); r = np.array([.068, .066, .060, .050]); a = np.arange(12) / 12 * TAU; g = Geo(); R = np.array([np.stack([np.full(12, x), 1.33 + q * np.sin(a), q * np.cos(a)], 1) for x, q in zip(xs, r)]) * (k, 1, 1); I = g.pts(R).reshape(4, 12)
        grid_faces(g, I, lambda r, c: ('srf_cloth', rgb('#e4d8bf')), lambda r: (.6 * k, 1.33, 0)); P.append(g.build('thermal.' + sd, wbody))

    # vest: its own panel grid, front edges at an angle, armholes rounded, thick shearling at every edge
    M = 22; vr = [.835, .880, .930, .980, 1.030, 1.080, 1.130, 1.180, 1.225, 1.270, 1.315, 1.355, 1.390, 1.415]; half = lambda y: curve([(.83, .60), (.98, .66), (1.15, .56), (1.30, .50), (1.40, .62)], y); V0 = np.zeros((len(vr), M + 1, 3))
    def surf(y, th): c_, s_ = np.cos(th), np.sin(th); k = (np.abs(c_) ** 2.35 + np.abs(s_) ** 2.35) ** (-1 / 2.35); return np.stack([curve(rx, y) * k * s_, y, curve(rz, y) * k * c_ + np.where(c_ > 0, belly(y) * c_, 0) - .004], -1)
    def nrm(y, th): e = .004; n = np.cross(surf(y + e, th) - surf(y - e, th), surf(y, th + e) - surf(y, th - e)); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n * np.sign((n * (surf(y, th) - np.stack([0 * y, y, 0 * y], -1))).sum(-1, keepdims=True) + 1e-9)
    TH = np.array([np.linspace(half(y), TAU - half(y), M + 1) for y in vr]); YY = np.repeat(np.array(vr)[:, None], M + 1, 1)
    # armhole: points inside an ellipse go, the ring round them is drawn onto it
    hy, hz_, ry_, rz_ = 1.292, -.004, .092, .098; V0 = surf(YY, TH); q = np.where(np.abs(V0[..., 0]) > .09, np.hypot((YY - hy) / ry_, (V0[..., 2] - hz_) / rz_), 9.); hot = q < .98
    ok = ~(hot[:-1, :-1] | hot[1:, :-1] | hot[:-1, 1:] | hot[1:, 1:]); near = np.zeros_like(hot); near[:-1, :-1] |= ~ok; near[1:, :-1] |= ~ok; near[:-1, 1:] |= ~ok; near[1:, 1:] |= ~ok; near &= ~hot
    for r, c in zip(*np.nonzero(near)):
        ty, tz = hy + (YY[r, c] - hy) / q[r, c], hz_ + (V0[r, c, 2] - hz_) / q[r, c]; YY[r, c] = ty; b_ = np.linspace(TH[r, c] - .7, TH[r, c] + .7, 281); S_ = surf(np.full(281, ty), b_); TH[r, c] = b_[np.argmin(np.abs(S_[:, 2] - tz))]
    V0 = surf(YY, TH); quilt = np.abs(np.sin((YY - .835) / .0975 * math.pi)) ** .6; VO = V0 + nrm(YY, TH) * (.020 + .014 * quilt)[..., None]
    g = Geo(); I = g.pts(VO, V0).reshape(VO.shape[:2]); vest = (.97, .86, .84)
    grid_faces(g, I, lambda r, c: ('team', vest) if ok[r, c] else None, lambda r: (0, vr[r], 0), wrap=False)
    P.append(g.build('vest', wbody, lambda V, n: ((1 + .05 * soft(V, 5)) * (.58 + .42 * np.abs(np.sin((V[:, 1] - .835) / .0975 * math.pi)) ** .6))[:, None])); vo = P[-1]; FUR = '#efe4cd'
    for k in (1, -1):
        a = np.arange(13) / 13 * TAU; y, tz = hy + ry_ * 1.02 * np.sin(a), hz_ + rz_ * 1.02 * np.cos(a); b_ = np.linspace(.35, math.pi - .35, 500); th = np.array([b_[np.argmin(np.abs(surf(np.full(500, v), b_)[:, 2] - w))] for v, w in zip(y, tz)]) * k; base = surf(y, th); P.append(roll('armfur', base + nrm(y, th) * .027, .0225, 'srf_fur', FUR, wbody, base, 5, True, .16, seed=k))
    path = np.concatenate([VO[::-1, 0], VO[0, 2:-2:2], VO[:, -1]]); base = np.concatenate([V0[::-1, 0], V0[0, 2:-2:2], V0[:, -1]]); P.append(roll('vestfur', path, .0185, 'srf_fur', FUR, wbody, base, 4, False, .16))
    tree = [(-.052, .985), (.052, .985), (.018, 1.045), (.040, 1.045), (.012, 1.095), (.028, 1.095), (0, 1.150), (-.028, 1.095), (-.012, 1.095), (-.040, 1.045), (-.018, 1.045)]; g = Geo()   # a pine sewn on the back
    X, Y = np.array(tree).T; Z = bb.on_surface(vo, X, Y, False, .006); I = g.pts(np.stack([X, Y, Z], 1)); W = lambda f: g.face([I[i] for i in f], 'team2_knit', (1, 1, 1), (0, 1.05, 0), [(X[i], Y[i]) for i in f]); [W(f) for f in ((0, 1, 2, 10), (9, 10, 2, 3), (9, 3, 4, 8), (7, 8, 4, 5), (7, 5, 6))]
    X = np.array([-.009, .009, .009, -.009]); Y = np.array([.955, .955, .985, .985]); g.face(g.pts(np.stack([X, Y, bb.on_surface(vo, X, Y, False, .006)], 1)), 'team2_knit', (1, 1, 1), (0, 1.05, 0), [(0, 0), (.02, 0), (.02, .03), (0, .03)]); P.append(g.build('tree', wbody))
    for x in (.150, -.150): P += bb.patch(vo, 'vpocket', x, .985, .034, .036, 'team', (.72, .62, .60), .010, nx=3, ny=3); P[-1] = rig.set_weights(P[-1], wbody(rig.verts_of(P[-1])))
    a = np.linspace(.45, TAU - .45, 15); col = np.stack([.122 * np.sin(a), 1.412 - .026 * np.cos(a), .104 * np.cos(a) - .002], 1); P.append(roll('collar', col, .038 + .008 * np.abs(np.cos(a / 2)), 'srf_fur', FUR, 'neck', col + (0, -.055, 0), 6, False, .14, taper=True))
    sh = [o for o in P if o.name == 'shirt'][0]
    for k in (1, -1):                                                    # braces run down the shirt to brass clips, and cross at the back under the vest
        y = np.array([1.375, 1.30, 1.20, 1.10, 1.02, .955]); x = np.array([.082, .086, .086, .080, .076, .074]) * k; z = bb.on_surface(sh, x, y, off=.007); P += bb.strap('brace', np.stack([x, y, z], 1), .017, .0045, 'srf_leather', '#5b3218', 'torso', (0, 0, 1), 6, 4)
        P[-1] = rig.set_weights(P[-1], wbody(rig.verts_of(P[-1]))); P.append(slab('clip', (x[-1], .945, z[-1] + .004), (.017, .017, .006), 'srf_plastic', '#d9a441', 'spine'))
        P[-1] = rig.set_weights(P[-1], wbody(rig.verts_of(P[-1])))
    a = np.linspace(-1.0, 1.0, 9); k = (np.abs(np.cos(a)) ** 2.35 + np.abs(np.sin(a)) ** 2.35) ** (-1 / 2.35); y = .925 - .012 * np.cos(a); b_ = np.stack([(curve(rx, y) + .008) * k * np.sin(a), y, (curve(rz, y) + .008) * k * np.cos(a) + np.where(np.cos(a) > 0, belly(y) * np.cos(a), 0) - .004], 1); P.append(roll('belt', b_, .010, 'srf_leather', '#3a2415', wbody, None, 4, False, squash=2.0))
    z = float(b_[4, 2]); P.append(slab('buckle', (0, .913, z + .012), (.030, .023, .006), 'srf_plastic', '#d9a441', 'hips', rot=(0, 0, 0))); P[-1] = rig.set_weights(P[-1], wbody(rig.verts_of(P[-1])))
    P += repaint_boots(recolour(bb.boots('srf_leather', '#a9692f', '#33241a', .262, 1.04, 1.0, 1.10, trim=None, segs=12), 'srf_rubber', 'srf_leather'), lambda c: ('srf_leather', rgb('#7d4a22' if c[2] > .115 or (c[2] < -.03 and c[1] < .13) else '#a9692f')))
    for k in (1, -1):                                                    # fat socks turned down over the boots, and bootlaces
        a = np.arange(12) / 12 * TAU; c = np.stack([.112 * k + .100 * np.sin(a), 0 * a + .268, .004 + .104 * np.cos(a)], 1); P.append(roll('sock', c, .023, 'team2_knit', (1, 1, 1), 'boot', None, 5, True, .06, squash=1.35, seed=k))
        bt = [o for o in P if o.name == ('boot.L' if k > 0 else 'boot.R')][0]
        for j, y in enumerate((.140, .172, .204)):
            x = np.array([-.034, 0, .034]); yy = y + .013 * np.array([-1, 0, 1]) * (1 if j % 2 else -1); z = bb.on_surface(bt, x + .112 * k, yy, off=.004); P.append(roll('lace', np.stack([x + .112 * k, yy, z], 1), .0062, 'srf_leather', '#f0e4c8', 'boot', None, 3))
    P += gloves('srf_leather', '#c98d45', 1.06, cuff='#7d4a22', cuff_mat='srf_leather', tips='#a8702f', fat=1.10, seam='#e8dcc4', cuff_r=(.050, .062, .069, .073), cuff_x=(.700, .684, .662, .640))
    rig.export('lumberjack', P)


# ================================================================== SKI PRO
def skipro():
    rig.reset(); TEAM2_ = 'team2_plastic'; WHITE, NAVY = rgb('#f1efe8'), rgb('#1d2745'); HAIR, HTIP = '#dcbf84', '#f3dca6'; GOLD = '#f0b93a'
    class Face(bb.Head):
        def sdf(s, p):
            d = super().sdf(p); q = p.copy(); h = s.height; q[..., 0] = np.sqrt(q[..., 0] ** 2 + 1e-5)
            d = bb._su(d, bb._ell(q, (.024, -.146 * h, .102), (.027, .026, .027)), .016)                            # a chin for posters, with a dimple
            d = bb._ss(d, bb._cap(q, (0, -.138 * h, .134), (0, -.162 * h, .128), .0028, .0028), .009)
            d = bb._su(d, bb._cap(q, (.070, -.022, .092), (.100, .006, .050), .017, .011), .020); d = bb._ss(d, bb._ell(q, (.114, -.066, .070), (.024, .024, .040)), .034)                     # cheekbones
            return bb._ss(d, bb._cap(q, (.032, -.046, .140), (.057, -.098 * h, .118), .0025, .0025), .009)           # grin lines
        def edge(s, x, y): x, y = np.abs(x), y - .004; return ((x / .098) ** 3 + np.abs(y / (.043 - .014 * np.exp(-(x / .020) ** 2) * (y < 0))) ** 3) ** (1 / 3)
        def tint(s, P):
            c = super().tint(P); p = P - s.C; k = smooth(1.05, .95, s.edge(p[:, 0], p[:, 1])) * smooth(-.02, .02, p[:, 2])        # twenty winters of sun, and one pair of goggles
            x = np.abs(p[:, 0]); pale = rgb('#f6cfb2') * (1 - .20 * np.exp(-((x - s.eye_c[0]) / .045) ** 2 - ((p[:, 1] - .004) / .030) ** 2))[:, None]; return c + (pale - c) * k[:, None]
    H = Face(skin='#c07a48', width=.97, height=1.10, depth=1.0, jaw=1.00, chin=1.45, cheeks=.40, nose=1.10, nose_len=1.18, nose_up=.004, brow=1.3, eye=.98, blush=.35, smile=1.3, lips=1., age=.25)
    P = bb.head(H, 32, 23, back=1.655); fc = P[0]; q = rig.verts_of(fc) - H.C; e = np.maximum(H.edge(q[:, 0], q[:, 1]), 1e-6); m = (q[:, 2] > .035) & (e > .82) & (e < 1.22); to = np.where(e < 1, .955, 1.045) / e      # face points move onto the goggle line, so it is sharp
    q[m, 0] *= to[m]; q[m, 1] = .004 + (q[m, 1] - .004) * to[m]; q[m, 2] = H.front(q[m, 0], q[m, 1]); W_ = rig.to_blender(q + H.C); fc.data.vertices.foreach_set('co', W_.ravel()); fc.data.update(); rig.paint(fc, H.tint); cut(fc, lambda c: ((c[:, 2] < -.080) & (c[:, 1] > 1.485)) | ((c[:, 1] < 1.435) & (c[:, 2] < .03)))
    P += eyes(H, '#3f8f9c', lid=.60, lower=.40, slant=.05, lid_color='#e9bd9c')
    for sd, k in (('L', 1), ('R', -1)):                                  # one brow up: he has seen himself in your goggles
        up = .012 if k > 0 else 0; x = np.array([.016, .054, .100]); y = np.array([.036 + up * .5, .054 + up, .040 + up * .6]); extra_bone('brow.' + sd, 'head', H.C + np.array([k * .056, .052, .12])); P.append(lock('brow', np.stack([x * k, y, H.front(x, y, .008)], 1) + H.C, .0125, '#7a5c30', None, 'brow.' + sd, .7, n=6, segs=5, root=.75, fat=.3))
    X = .050; my = H.mouth_y - .002; line = lambda t: (lerp(-X, X * 1.10, t), my + .020 * ((2 * t - 1) ** 2 - .45) + .006 * (2 * t - 1)); op = lambda t: .0165 * (1 - abs(2 * t - 1) ** 2.6) + .0010    # the smile that sold a million lift passes
    P += bb.decal('mouth', H, lambda t: (line(t)[0], line(t)[1] - op(t) * .45), op, 'srf_skin', (.16, .03, .025), 13, .0015)
    P += bb.decal('teeth', H, lambda t: (line(t * .90 + .05)[0], line(t * .90 + .05)[1] - op(t * .90 + .05) * .28), lambda t: .0118 * (1 - .72 * abs(2 * t - 1) ** 2.6), 'srf_plastic', (1., .99, .95), 11, .0034)

    # ---- hair: blow-dried, sprayed, swept back over the band, long behind
    b = lambda p: curve([(0, .112), (.9, .084), (1.35, .010), (1.75, -.040), (2.3, -.120), (math.pi, -.135)], abs(p))
    P += bb.shell('hair', H, lambda v, p: .012 + .020 * math.sin(math.pi * min(1, v * 1.05)) * (1 + .5 * math.cos(p)) + .020 * math.exp(-((v - .50) / .24) ** 2) * max(0, math.cos(p)) ** .7 + .005 * math.sin(p * 11), b, 'srf_hair', lambda V: rgb(HAIR) * (.66 + .34 * np.sin(np.arctan2(V[:, 0], V[:, 2] + .02) * 11) ** 2)[:, None], 26, 7, lambda v, p: .016 * (1 - v) ** 1.2, inner=False)
    for x, w, h, e in ((-.088, .036, .188, .000), (-.050, .040, .218, .010), (-.004, .042, .234, .002), (.044, .040, .225, .012), (.084, .036, .194, .000)):       # the wave: from the hairline up, over and back into the rest
        P.append(lock('quiff', np.array([(x * .92, .118, .112 - abs(x) * .35), (x * 1.0 + .004, h - .012 + e * .5, .086 - abs(x) * .35), (x * 1.06 + .008, h + e, .000), (x * 1.04 + .008, .150, -.105)]) + H.C, w, HAIR, HTIP, 'head', .46, (0, .4, 1), 7, 5, root=.60, fat=.40, tipfrom=.25))
    for k in (1, -1):
        for (pts, w) in (([(.118, .030, .034), (.138, .012, -.030), (.134, -.030, -.100), (.120, -.085, -.150)], .028), ([(.112, .000, -.030), (.126, -.040, -.080), (.122, -.100, -.120), (.116, -.165, -.145)], .025)): P.append(lock('wing', np.array(pts) * (k * H.width, 1, 1) + H.C, w, HAIR, HTIP, 'head', .5, (k, 0, 0), 6, 5, root=.4, tipfrom=.55))
    extra_bone('jig_mullet', 'head', H.C + np.array([0, -.075, -.135]), 1.2)
    def wm(B): q = B - H.C; w = smooth(-.06, -.20, q[:, 1]) * .9; return {'head': 1 - w, 'jig_mullet': w}
    for x, l, w in ((-.088, -.225, .026), (-.045, -.262, .031), (0, -.275, .033), (.045, -.262, .031), (.088, -.225, .026)): P.append(lock('mullet', np.array([(x * .8, .005, -.142 + abs(x) * .25), (x, -.10, -.172 + abs(x) * .45), (x * 1.15, l * .80, -.158 + abs(x) * .4), (x * 1.35, l, -.188 + abs(x) * .3)]) + H.C, w, HAIR, HTIP, wm, .55, (0, 0, 1), 6, 5, root=.6, fat=.4, tipfrom=.4))
    a = np.arange(22) / 22 * TAU; hb = .086 - .050 * (1 - np.cos(a)) / 2; E = edge_points(H, a, hb); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); g = Geo(); lift = (.010 + .020 * smooth(.6, 1.4, np.minimum(a, TAU - a)))[:, None]     # headband
    R_ = np.array([E + d * (lift + o) + (0, y, 0) for y, o in ((-.021, -.006), (-.016, .005), (-.005, .008), (.007, .008), (.020, -.005))]); I = g.pts(R_ + H.C).reshape(5, 22); grid_faces(g, I, lambda r, c: ('srf_cloth', WHITE) if r == 2 else (TEAM2_, (1, 1, 1)), lambda r: H.C); P.append(g.build('band', lambda B: rig.weights(B, 'head')))
    G_ = bb.goggles(H, 'srf_plastic', '#f4f1ea', '#ffffff', up=.120, on_hat=True)[:2]; lens = G_[1]; lens.data.materials[0] = rig.material('srf_chrome')
    def mirror(V): t = np.clip((V[:, 1] - H.C[1] - .130 + V[:, 0] * .30) / .042 * .5 + .5, 0, 1); A_, B_, C_ = rgb('#2fd0e6'), rgb('#ff4fa0'), rgb('#ffb02e'); return np.where(t[:, None] < .5, A_ + (B_ - A_) * (t[:, None] * 2), B_ + (C_ - B_) * (t[:, None] * 2 - 1))
    fr = rig.verts_of(G_[0])[28 * 4:28 * 5] - H.C; M_ = np.stack([np.ones(28), fr[:, 1], fr[:, 0] ** 2], 1); co = np.linalg.lstsq(M_, fr[:, 2], rcond=None)[0]; mid = fr.mean(0); g = Geo(); th = np.arange(28)
    LR = [np.stack([mid[0] + (fr[:, 0] - mid[0]) * q, mid[1] + (fr[:, 1] - mid[1]) * q, 0 * th], 1) for q in (1.02, .72, .36)]
    for q, r_ in zip((1.02, .72, .36), LR): r_[:, 2] = co[0] + co[1] * r_[:, 1] + co[2] * r_[:, 0] ** 2 + .030 * (1 - q ** 2.4) if q < 1 else fr[:, 2]
    I = g.pts(np.array(LR) + H.C).reshape(3, 28); grid_faces(g, I, lambda r, c: ('srf_chrome', (1, 1, 1)), lambda r: H.C); e = g.pts(H.C + (mid[0], mid[1], co[0] + co[1] * mid[1] + .030))[0]
    for c in range(28): g.face([I[2, c], I[2, (c + 1) % 28], e], 'srf_chrome', (1, 1, 1), H.C, [(0, 0), (.02, 0), (.01, .02)])
    lens = g.build('lens', lambda B: rig.weights(B, 'head')); G_[1] = lens; rig.paint(lens, mirror); P += G_; a = np.linspace(.66, TAU - .66, 18); y = .128 - .040 * (1 - np.cos(a)) / 2; hr = [o for o in P if o.name == 'hair'][0]; E = edge_points(H, a, y) + H.C
    for i in range(18):                                                  # the strap lies on the hair, whatever the hair does
        d = np.array([math.sin(a[i]), 0, math.cos(a[i])]); o_ = np.array([0, E[i, 1], 0]); hit, loc, *_ = hr.ray_cast(Vector(rig.to_blender(o_ + d * .6)), Vector(rig.to_blender(-d))); E[i] = (rig.to_game(np.array(loc)) if hit else E[i]) + d * .011
    P.append(roll('gstrap', E, .0060, 'srf_cloth', NAVY, 'head', None, 3, False, squash=1.7))

    # ---- the suit
    rx = [(.78, .160), (.84, .172), (.90, .164), (.95, .156), (1.02, .164), (1.10, .188), (1.18, .208), (1.26, .212), (1.31, .196), (1.35, .162), (1.385, .114), (1.42, .080)]
    rz = [(.78, .124), (.84, .132), (.90, .120), (.95, .112), (1.02, .120), (1.10, .136), (1.18, .144), (1.26, .134), (1.31, .120), (1.35, .102), (1.385, .084), (1.42, .070)]
    rows = [.80, .845, .890, .930, .970, 1.015, 1.055, 1.095, 1.140, 1.185, 1.228, 1.272, 1.314, 1.350, 1.382, 1.412]; hole = 10; dip = [0, 0, 0, 0, .25, .55, .85, 1, 1, 1, .9, .7, .45, .2, 0, 0]
    chev = lambda r, th: -.085 * dip[r] * np.clip((np.abs(np.cos(th)) - .5) * 2, 0, 1) * np.where(np.cos(th) > 0, 1, .15)
    arm = [.236, .272, .306, .340, .374, .404, .430, .456, .482, .510, .550, .600, .640]; armr = [(.2, .084), (.28, .083), (.36, .073), (.45, .064), (.53, .063), (.64, .052)]
    leg = [.748, .700, .645, .590, .545, .510, .478, .446, .412, .372, .325]; legr = [(.32, .080), (.38, .087), (.45, .079), (.51, .083), (.62, .098), (.74, .104)]
    pect = lambda y: .016 * np.exp(-((y - 1.20) / .060) ** 2); seat = lambda y: .022 * np.exp(-((y - .84) / .055) ** 2)
    B = Body(rows, hole, rx, rz, arm, armr, leg, legr, legc=lambda y: .100, front=pect, back=seat, chev=chev, drop=.012)
    def off(part, G, n, r, c):
        x, y, z = np.abs(G[..., 0]), G[..., 1], G[..., 2]; sd = np.sign(G[..., 0] + 1e-9)
        if part[:3] == 'arm':
            a = np.arctan2(y - 1.32, z); pad = ((r >= 5) & (r <= 10) & (c >= 4) & (c <= 8)); e = np.exp(-((x - .45) / .07) ** 2) + .8 * smooth(.56, .62, x); rib = np.where(pad, .013 + .006 * np.cos(r * math.pi), 0); return np.where(pad, rib, (.002 + .0075 * e) * np.cos((x / .068 + .5 * np.sin(a) + .2 * sd) * TAU) * smooth(.21, .28, x))
        if part[:3] == 'leg':
            a = np.arctan2(G[..., 0] * sd - .10, z); pad = ((r >= 5) & (r <= 10) & (c <= 4)); e = np.exp(-((y - .46) / .06) ** 2) * (z < .02) + .7 * smooth(.40, .33, y); rib = .013 + .006 * np.cos(r * math.pi); return np.where(pad, rib, (.004 + .0095 * e) * np.cos((y / .092 + .5 * np.sin(a + sd)) * TAU) * smooth(.80, .70, y))
        return .0075 * np.cos((y / .088 + .45 * np.sin(G[..., 0] * 16 + 1)) * TAU) * np.exp(-((y - .975) / .07) ** 2)
    TEAM, TEAM2, CLOTH = 'team_plastic', 'team2_plastic', 'srf_plastic'; ONE = (1, 1, 1)
    def torso(r, c):
        if r == 7: return CLOTH, NAVY
        if r == 8: return CLOTH, WHITE
        if r == 9: return TEAM2, ONE
        if r >= 12 and c in (0, 23): return 'srf_skin', rgb(H.skin) * (.96, .84, .78)
        return TEAM, ONE
    def sleeve(r, c):
        if r >= 11: return CLOTH, NAVY if r == 12 else WHITE
        if 5 <= r <= 9 and 4 <= c <= 7: return 'srf_cloth', NAVY
        return (CLOTH, WHITE) if c in (9, 10) else (CLOTH, NAVY) if c in (8, 11) else (TEAM, ONE)
    def trouser(r, c):
        if 5 <= r <= 9 and c <= 3: return 'srf_cloth', NAVY
        return (CLOTH, WHITE) if c == 5 else (TEAM2, ONE) if c == 6 else (CLOTH, NAVY) if c == 4 else (TEAM, ONE)
    g = Geo(); I = B.ids(g, off); grid_faces(g, I['T'], torso, lambda r: (0, B.rows[r], 0), skip=lambda r, c: in_hole(B, r, c))
    for sd, kx in (('L', 1), ('R', -1)):
        grid_faces(g, I['A' + sd], sleeve, lambda r: (kx * (B.armx[sd][r] + .02), 1.32, 0)); grid_faces(g, I['G' + sd], trouser, lambda r: (kx * .100, B.leg[max(0, min(r, len(leg) - 1))], 0))
    cap(g, I['T'][-1], 'srf_skin', rgb(H.skin) * .55, (0, 1.3, 0)); P.append(g.build('suit', wbody, lambda V, n: ((1 + .035 * soft(V, 2)) * (.86 + .14 * smooth(.2, .7, V[:, 1])) * (.92 + .12 * smooth(-.006, .006, B.at(V))))[:, None])); suit = P[-1]
    # popped collar, open at the throat
    a = np.linspace(.50, TAU - .50, 17); f = np.cos(a / 2) ** 2; g = Geo(); prof = [(1.385, .100, .0), (1.420, .092, .006), (1.462, .104, .014), (1.468, .097, .014), (1.420, .083, .004)]
    G = np.array([np.stack([(r + fl * 2.2 * f) * np.sin(a), y - .030 * f + (.012 * f if j in (2, 3) else 0), (r * .92 + fl * 1.8 * f) * np.cos(a) - .004], 1) for j, (y, r, fl) in enumerate(prof)]); I = g.pts(G).reshape(5, 17); grid_faces(g, I, lambda r, c: (TEAM2, ONE) if r == 2 else (TEAM, ONE) if r < 2 else (CLOTH, WHITE), lambda r: (0, 1.42, 0) if r < 3 else (0, 1.42, 0), wrap=False)
    for i in range(16 * 3, len(g.F)): g.F[i].reverse(); g.U[i] = g.U[i][::-1]                                         # the inside looks in
    P.append(g.build('collar', lambda B_: rig.weights(B_ - (0, .035, 0), 'neck')))
    zy = np.array([1.312, 1.262, 1.205, 1.10, 1.02, .945]); P.append(roll('zip', np.stack([0 * zy, zy, bb.on_surface(suit, 0 * zy, zy, off=.001)], 1), .0050, 'srf_plastic', WHITE, wbody, None, 3))
    a = np.arange(18) / 18 * TAU; k = (np.abs(np.cos(a)) ** 2.35 + np.abs(np.sin(a)) ** 2.35) ** (-1 / 2.35); y = np.full(18, .926); P.append(roll('belt', np.stack([(curve(rx, y) + .006) * k * np.sin(a), y, (curve(rz, y) + .006) * k * np.cos(a) - .004], 1), .0085, 'srf_plastic', WHITE, wbody, None, 4, True, squash=2.1)); P.append(slab('buckle', (0, .926, .132), (.026, .020, .007), 'srf_plastic', GOLD, 'spine')); P[-1] = rig.set_weights(P[-1], wbody(rig.verts_of(P[-1])))
    g = Geo()                                                                                                     # his number, naturally
    def sew(pts): X_, Y_ = np.array(pts).T; g.face(g.pts(np.stack([X_, Y_, bb.on_surface(suit, X_, Y_, False, .005)], 1)), 'srf_plastic', WHITE, (0, np.mean(Y_), 0), [(u, v) for u, v in pts])
    for y0, y1 in ((.975, 1.000), (1.000, 1.030), (1.030, 1.062)): sew([(-.014, y0), (.014, y0), (.014, y1), (-.014, y1)])
    sew([(-.034, .962), (.034, .962), (.034, .980), (-.034, .980)]); sew([(.014, 1.062), (-.014, 1.062), (.034, 1.034), (.034, 1.046)][:4]); P.append(g.build('one', wbody))

    # ---- medals: three, on every day, ribbons tangled for effect
    for i, (x, y, r, col, rib, out) in enumerate(((-.058, 1.196, .029, '#cfd6de', NAVY, .010), (.060, 1.186, .029, '#c47a42', WHITE, .010), (.002, 1.146, .037, GOLD, None, .020))):
        z = float(bb.on_surface(suit, x, y, off=out + .004)); bone = extra_bone(f'jig_medal{i + 1}', 'chest', (x, y + .075, z), .9, .75)
        for k in (1, -1):
            t = np.linspace(0, 1, 6); X_ = lerp(k * .083, x + k * .004, t ** .8); Y_ = lerp(1.392, y + r * .85, t); z0 = bb.on_surface(suit, X_, np.minimum(Y_, 1.36), off=.005 + out * .6); z0[0] = .040; z0[1] = max(z0[1], .070); z0[-1] = z; w = .011; T = np.gradient(np.stack([X_, Y_], 1), axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); nx, ny = -T[:, 1], T[:, 0]; g = Geo()
            Gd = np.stack([np.stack([X_ + nx * w * q, Y_ + ny * w * q, z0 + (.0015 if q == 0 else 0)], 1) for q in (-1, 0, 1)], 1); I = g.pts(Gd).reshape(6, 3); mc = lambda r_, c: (TEAM2, ONE) if rib is None and c == 0 else ('srf_cloth', WHITE) if rib is None else ('srf_cloth', rib if c == 0 else WHITE * (.9, .3, .3) if i == 1 else WHITE)
            grid_faces(g, I, mc, lambda r_: (X_[r_], Y_[r_], -.3), wrap=False); o = g.build('ribbon', lambda B_: rig.weights(B_, 'chest')); rig.skin_chain(o, [bone], (x, y - r, z), 'chest', .6); P.append(o)
        g = Geo(); a = np.arange(11) / 11 * TAU; prof = [(r, -.003), (r * .97, .006), (r * .78, .006), (r * .70, .0030)]; G = np.array([np.stack([x + q * np.cos(a), y + q * np.sin(a), np.full(11, z + h)], 1) for q, h in prof]); I = g.pts(G).reshape(4, 11); mc = rgb(col); c0 = np.array([x, y, z - .01])
        grid_faces(g, I, lambda r_, c: ('srf_plastic', mc * (.55 if r_ == 2 else 1)), lambda r_: c0); e = g.pts((x, y, z + .0085))[0]
        for c in range(11): g.face([I[3, c], I[3, (c + 1) % 11], e], 'srf_plastic', mc * (1.0 if c % 2 else .74), c0, [(0, 0), (.02, 0), (.01, .02)])
        P.append(g.build('medal', lambda B_, bone=bone: rig.weights(B_, bone)))

    # ---- boots like small tractors, and long racing gloves
    P += repaint_boots(recolour(bb.boots('srf_plastic', '#efece4', '#1d2745', .345, 1.10, 1.02, 1.14, trim=None, segs=13), 'srf_rubber', 'srf_cloth'), lambda c: (TEAM, ONE) if c[1] > .20 else (CLOTH, NAVY) if c[2] > .115 or (c[2] < -.03 and c[1] < .13) else (CLOTH, WHITE))
    for k in (1, -1):
        bt = [o for o in P if o.name == ('boot.L' if k > 0 else 'boot.R')][0]; cx = .112 * k
        a = np.arange(11) / 11 * TAU; P.append(roll('bootpad', np.stack([cx + .096 * np.sin(a), 0 * a + .347, .006 + .099 * np.cos(a)], 1), .015, 'srf_cloth', NAVY, 'boot', None, 4, True, squash=1.3))
        for y, m in ((.128, 1), (.185, 0), (.240, 1), (.302, 0)):
            h = np.array([-.92, -.30, .40, .95]) * .078; yy = y + .010 * np.linspace(-1, 1, 4); z = bb.on_surface(bt, cx + h * k, yy, off=.007); col = TEAM2 if y > .28 else 'srf_cloth'; P.append(roll('bstrap', np.stack([cx + h * k, yy, z], 1), .0068, col, ONE if y > .28 else NAVY, 'boot', None, 3, False, squash=2.0 if y > .28 else 1.5))
            if m: P.append(slab('clasp', (cx + h[2] * 1.25 * k, yy[2], z[2] + .003), (.017, .009, .006), 'srf_chrome', '#dfe3ea', 'boot', rot=(0, .55 * k, .10 * k)))
    P += gloves('srf_cloth', '#1d2745', 1.02, cuff='#ffffff', cuff_mat='team2_plastic', back='#f1efe8', tips='#2c3a63', fat=.98, seam='#ffffff', cuff_r=(.048, .058, .064, .069), cuff_x=(.700, .678, .650, .618))
    rig.export('skipro', P)


for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['lumberjack', 'skipro']): globals()[a]()
