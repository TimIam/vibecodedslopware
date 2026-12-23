"""Sculpting tools for the kid and the yeti. Import with  cd = __import__('char-d')   (coordinates as in rig.py: game space).

Shapes are signed distance functions f(P (n,3)) -> (n,), blended smoothly, turned into a dense mesh, thinned to a triangle
budget, pushed back onto the true surface and given the true surface's normals: low triangle counts, no facets, no parts
poking through each other at shoulders or hips. sculpt() does all of that. Face is a head with real lids, lips and a mouth
you can look into. tufts() lays shaggy locks of fur on any sculpt.
"""
import math, bpy
import numpy as np
import rig, base_body as bb
from rig import smooth, srgb, extra_bone
from base_body import rgb, lerp, curve, wobble, TAU, _su as su, _ss as ss, _ell as ell, _cap as cap

def smax(a, b, k): return -su(-a, -b, k)
def ball(p, c, r): return np.linalg.norm(p - np.asarray(c, float), axis=-1) - r
def bump(x, c, w): return np.exp(-((x - c) / w) ** 2)
def path(p, pts, rad):
    """Distance to a chain of round cones through pts with radii rad."""
    return np.minimum.reduce([cap(p, pts[i], pts[i + 1], rad[i], rad[i + 1]) for i in range(len(pts) - 1)])
def pathdist(p, pts, n=18):
    """(distance to a smooth curve through pts, 0..1 along it)"""
    pts = np.asarray(pts, float); t = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n); C = np.stack([curve(list(zip(t, pts[:, i])), T) for i in range(3)], 1)
    best = np.full(len(p), 9.); at = np.zeros(len(p))
    for i in range(n - 1):
        d = C[i + 1] - C[i]; k = np.clip(((p - C[i]) @ d) / max(d @ d, 1e-12), 0, 1); q = np.linalg.norm(p - C[i] - k[:, None] * d, axis=1); m = q < best; best[m] = q[m]; at[m] = ((i + k) / (n - 1))[m]
    return best, at

def grad(f, P, h=.0012):
    g = np.stack([f(P + e) - f(P - e) for e in np.eye(3) * h], -1) / (2 * h); return g
def normals(f, P, h=.0025):
    g = grad(f, P, h); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def settle(f, P, n=4):
    """Pull points onto the surface f = 0."""
    for _ in range(n): g = grad(f, P); P = P - g * (np.clip(f(P), -.006, .006) / np.maximum((g * g).sum(1), .05))[:, None]
    return P

def set_normals(ob, N):
    me = ob.data; a = me.attributes.get('custom_normal')                   # stored as plain vectors: Blender's packed form turns to zero on sharp folds
    if a: me.attributes.remove(a)
    a = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', rig.to_blender(N).astype(np.float32).ravel()); me.update(); return ob

def sculpt(name, f, lo, hi, step, tris, mat, color=(1, 1, 1), focus=None, cut=None, uvk=1., nh=.0025, sym=False):
    """Mesh of f < 0 inside the box lo..hi. tris: triangles to keep. focus(P) -> 0..1: where detail matters most.
    cut(P) -> bool: throw away these places (hidden under other things) before thinning. color(P) as usual."""
    import openvdb as vdb
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / step).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    A = np.empty(n, np.float32); YZ = np.stack(np.meshgrid(ax[1], ax[2], indexing='ij'), -1).reshape(-1, 2)
    for i in range(0, n[0], 6):                                          # a few slices at a time keeps memory small
        xs = ax[0][i:i + 6]; Q = np.concatenate([np.column_stack([np.full(len(YZ), x), YZ]) for x in xs]); A[i:i + 6] = f(Q).reshape(len(xs), n[1], n[2])
    g = vdb.FloatGrid(9.); g.copyFromArray(A); pts, quads = g.convertToQuads(0.); P = pts.astype(float) * step + lo
    if cut is not None:
        keep = ~cut(P)[quads].all(1); quads = quads[keep]; use = np.unique(quads); idx = np.full(len(P), -1); idx[use] = np.arange(len(use)); P = P[use]; quads = idx[quads]
    a, b, c = P[quads[:, 0]], P[quads[:, 1]], P[quads[:, 2]]; fn = np.cross(b - a, c - a); gn = grad(f, (a + c) / 2)
    if (fn * gn).sum() < 0: quads = quads[:, ::-1]
    T = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]); ob = rig.mesh(name, P, T, mat)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(T)); m.use_collapse_triangulate = True
    if sym: m.use_symmetry = True; m.symmetry_axis = 'X'
    if focus is not None:
        g = ob.vertex_groups.new(name='focus'); w = np.clip(focus(P), 0, 1)
        for lv in range(11):
            ids = np.nonzero(np.round(w * 10) == lv)[0]
            if len(ids): g.add([int(i) for i in ids], lv / 10, 'REPLACE')
        m.vertex_group = 'focus'; m.vertex_group_factor = 1.; m.invert_vertex_group = True
    rig.apply_modifiers(ob); ob.vertex_groups.clear()
    edge = set()
    if cut is not None:                                                  # open edges must stay where they are
        cnt = {}
        for p in ob.data.polygons:
            for e in p.edge_keys: cnt[e] = cnt.get(e, 0) + 1
        for e, k in cnt.items():
            if k == 1: edge.update(e)
    P = rig.verts_of(ob); Q = settle(f, P); far = np.linalg.norm(Q - P, axis=1) > step * 3; Q[far] = P[far]
    if edge: e = list(edge); Q[e] = P[e]
    ob.data.vertices.foreach_set('co', rig.to_blender(Q).ravel()); ob.data.update()
    set_normals(ob, normals(f, Q, nh)); rig.paint(ob, color(Q) if callable(color) else rgb(color)); rig.box_uv(ob)
    if uvk != 1:
        l = ob.data.uv_layers[0]; u = np.empty(len(l.data) * 2, np.float32); l.data.foreach_get('uv', u); l.data.foreach_set('uv', u * uvk)
    return ob

def merge(name, obs):
    """Join small finished parts that share weights and material into one."""
    c = bpy.context
    for o in bpy.data.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    c.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; return obs[0]

def cast(f, o, d, start=.6, steps=80):
    """March from o + d*start back towards o until the surface. o, d (n,3)."""
    t = np.full(len(d), start, float)
    for _ in range(steps): t = t - np.clip(f(o + d * t[:, None]) * .7, -.01, .04)
    return o + d * t[:, None]

def uv_scale(ob, k):
    l = ob.data.uv_layers[0]; u = np.empty(len(l.data) * 2, np.float32); l.data.foreach_get('uv', u); l.data.foreach_set('uv', u * k); return ob

def boot(side, mat, color, sole, top=.19, long=1., wide=1., tris=240, toe=1., gap=.112, sole_h=.036, fur=None, flare=0., lace=None):
    """One fat, round snow boot, its sole and (fur=colour) a fleece collar."""
    x0 = gap * side; k_ = np.array([1 / wide, 1, 1 / long])
    def f(p):
        x, y, z = (p[:, 0] - x0) / wide, p[:, 1], p[:, 2]; q = np.stack([x, y, z / long], 1); d = ell(q, (0, .060, .090), (.080, .080 * toe, .112)); d = su(d, ell(q, (0, .055, -.012), (.074, .07, .070)), .06)
        sh = np.hypot(x, z + .004 - .014 * smooth(.2, .05, y)) - .074 - (.008 + flare) * smooth(.08, top, y) - .0035 * np.sin(y * 78 + 1.5 * np.sin(np.arctan2(z, x) * 2)); d = su(d, np.maximum(sh, np.maximum(.05 - y, y - top)), .040); return smax(d, .004 - y, .006)
    col = lambda Q: rgb(color) * (.66 + .34 * smooth(.03, .13, Q[:, 1]))[:, None]; bone = 'boot.L' if side > 0 else 'boot.R'
    out = [rig.skin(sculpt('boot', f, (x0 - .13, -.012, -.12), (x0 + .13, top + .01, .245), .0055, tris, mat, col, cut=lambda P: (P[:, 1] < sole_h - .010) | (P[:, 1] > top - .006)), bone)]
    n = 13; th = np.arange(n) / n * TAU; X, Z = .080 * wide * np.cos(th), np.sin(th); L = np.where(Z > 0, .148, .108) * long; ang = 1 - .10 * np.exp(-((Z * L + .040 - .035) / .035) ** 2); Z = .052 * long + Z * L; g = []
    for y, a in ((0., .98), (.006, 1.06), (sole_h - .004, 1.07), (sole_h + .002, .82)): g.append(np.stack([x0 + X * a * ang, np.full(n, y), .052 * long + (Z - .052 * long) * a], 1))
    out.append(rig.skin(bb.loft('sole', np.array(g), mat, lambda P: rgb(sole) * (.75 + .25 * smooth(0, .03, P[:, 1]))[:, None], cap=(True, False)), bone))
    if fur: out += [uv_scale(o, 1.8) for o in bb.fur_ring('bootfur', (x0, top - .004, -.004), (.080 + flare) * wide, .080 + flare, .021, 'srf_fur', fur, 13, 0., 'shin.L' if side > 0 else 'shin.R', .16, 5)]
    return out

def mitten(k, mat='team2_knit', color=(1, 1, 1), size=1., cuff=1., tris=290, cuff_in=.640):
    """A fat mitten with thumb and rolled cuff in one piece, curled so that a snowball sits in the palm."""
    def f(p):
        x, y, z = (p[:, 0] * k - .672) / size, (p[:, 1] - 1.33) / size, p[:, 2] / size; yy = y + .040 * np.clip(x / .176, 0, 1.2) ** 2.2
        d = ell(np.stack([x, yy, z], 1), (.092, .0, -.002), (.086, .040, .056)); d = su(d, ell(np.stack([x, yy, z], 1), (.035, 0, 0), (.055, .036, .044)), .03)
        th = path(np.stack([x, y, z], 1), np.array([(.045, -.006, .030), (.072, -.014, .062), (.100, -.022, .082)]), [.021, .023, .019]); d = su(d, th, .014)
        d = ss(d, ell(np.stack([x, y, z], 1), (.095, -.070, .010), (.050, .046, .046)), .016); return d * size
    def c(p): x = p[:, 0] * k; r = np.hypot(p[:, 1] - 1.33, p[:, 2]); a = np.arctan2(p[:, 1] - 1.33, p[:, 2]); m = cuff_in + .032; return np.hypot((x - m) / .036, (r - .046 * cuff) / .026) * .026 - .026
    g = lambda p: su(f(p), c(p), .010)
    return [rig.skin(sculpt('mitten', g, (min(k * .60, k * .93), 1.21, -.10), (max(k * .60, k * .93), 1.43, .125), .0045, tris, mat, lambda Q: rgb(color) * (.82 + .18 * smooth(-.004, .006, c(Q)))[:, None], cut=lambda P: np.hypot(P[:, 1] - 1.33, P[:, 2]) < .024 * cuff * (P[:, 0] * k < .70)), 'hand.L' if k > 0 else 'hand.R')]

# ------------------------------------------------------------------ fur
def tufts(name, f, roots, flow, length, width, lift, mat='team_fur', color=(1, 1, 1), how='auto', seed=1, tone=.10, jitter=.25, under=.016):
    """Shaggy locks: one curved wedge of 9 triangles per root point on the sculpt f. flow (n,3) or (3,): the way it is combed.
    Each lock is as rigid as its root, and takes its light from the body under it, so only the outline looks spiky."""
    rng = np.random.default_rng(seed); n = len(roots); roots = np.asarray(roots, float); N = normals(f, roots, .012); F = np.broadcast_to(np.asarray(flow, float), (n, 3)); F = F + rng.normal(0, jitter * .5, (n, 3))
    F = F - N * (F * N).sum(1, keepdims=True); F /= np.maximum(np.linalg.norm(F, axis=1, keepdims=True), 1e-6); S = np.cross(N, F)
    L = np.broadcast_to(length, n) * rng.uniform(1 - jitter, 1 + jitter, n); W = np.broadcast_to(width, n) * rng.uniform(.85, 1.15, n) / 2; U = np.broadcast_to(lift, n) * rng.uniform(.7, 1.3, n); bend = rng.normal(0, .10, n)
    L, W, U, bend = (v[:, None] for v in (L, W, U, bend)); c = lambda a, s, u: roots + F * L * a + S * (W * s + L * bend * a * a) + N * u
    def on(q, u):                                                        # follow the body's curve, then lift
        d = f(q); return q - N * np.clip(d, -.05, .05)[:, None] + N * u
    a0 = [on(c(0, -1, 0), -under), on(c(0, 1, 0), -under), on(c(.0, 0, 0), -under * .35)]
    a1 = [on(c(.42, -.92, 0), U * .22), on(c(.42, .92, 0), U * .22), on(c(.40, 0, 0), U * .52 + .30 * W)]
    tip = on(c(1, 0, 0), U)
    V = np.stack(a0 + a1 + [tip], 1).reshape(-1, 3); k = np.arange(n)[:, None] * 7
    tri = np.array([(0, 3, 5), (0, 5, 2), (2, 5, 4), (2, 4, 1), (3, 6, 5), (5, 6, 4), (3, 4, 6), (0, 1, 4), (0, 4, 3)]); T = (k[:, None] + tri[None]).reshape(-1, 3)
    NN = np.stack([N - S * .55, N + S * .55, N, N - S * .8 + F * .1, N + S * .8 + F * .1, N + F * .25, N + F * .7], 1).reshape(-1, 3); NN /= np.linalg.norm(NN, axis=1, keepdims=True)
    e1, e2 = V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]
    if (np.cross(e1, e2) * NN[T[:, 1]])[np.arange(len(T)) % 9 < 6].sum() < 0: T = T[:, ::-1]
    base = np.repeat(np.array([color(r[None])[0] if callable(color) else rgb(color) for r in roots]), 7, 0); t = np.tile([.82, .82, .90, .92, .92, 1.0, 1.12], n) * np.repeat(rng.uniform(1 - tone, 1 + tone, n), 7)
    ob = rig.mesh(name, V, T, mat, np.clip(base * t[:, None], 0, 1)); set_normals(ob, NN); rig.box_uv(ob)
    R = np.repeat(roots, 7, 0); W_ = rig.weights(R, how) if isinstance(how, str) else how(R); rig.set_weights(ob, W_); ob['ao'] = .4; return ob

def ringroots(f, axis, dirs, start=.5):
    """Roots on f seen from axis points along dirs."""
    a = np.broadcast_to(np.asarray(axis, float), np.shape(dirs)); return cast(f, a, np.asarray(dirs, float), start)

# ------------------------------------------------------------------ the face
class Face(bb.Head):
    """bb.Head with modelled lids and lips. Extra knobs: open (metres the mouth opens), mw (mouth half width), curl (corners up),
    lid_up / lid_lo (how high and low the eye opens, share of the eye radius), slant (outer corner up), fold (lid thickness)."""
    def __init__(s, open=.022, mw=.040, curl=.014, lid_up=.80, lid_lo=.62, slant=.0, eye_y=.004, eye_z=0., eye_w=1.06, skew=0., puffy=0., mouth_up=0., **k):
        super().__init__(**k); s.open, s.mw, s.curl, s.lid_up, s.lid_lo, s.slant, s.eye_w, s.skew, s.puffy = open, mw, curl, lid_up, lid_lo, slant, eye_w, skew, puffy
        s.eye_c = np.array([.0560 * s.eye_gap * s.width, eye_y, .0985 * s.depth - (s.eye - 1) * .030 + eye_z]); s.mouth_y += mouth_up
        s.mouth_top = lambda x: s.mouth_y + s.curl * (np.abs(x) / s.mw) ** 2 + s.skew * x
        s.mouth_low = lambda x: s.mouth_top(x) - s.open * np.sqrt(np.clip(1 - (np.abs(x) / s.mw) ** 2.2, 0, 1)) * (1 + .0 * x)
    def base(s, q):
        """Skull, cheeks, jaw, brow: what hats and hair sit on. q has x >= 0."""
        W, Hh, D = s.width, s.height, s.depth
        d = ell(q, (0, .036 * Hh, -.016), (.139 * W, .137 * Hh, .152 * D))
        d = su(d, ell(q, (0, -.050 * Hh, .022), (.112 * W * (.5 + .5 * s.jaw), .115 * Hh, .114 * D)), .05)
        d = su(d, cap(q, (.082 * W * s.jaw, -.060 * Hh, .015), (.020 * W * s.jaw, -.134 * Hh, .084 * D), .034, .029), .05)
        d = su(d, ball(q, (0, -.137 * Hh, .092 * D + .014 * (s.chin - 1)), .0275 * (.6 + .4 * s.chin)), .035)
        ck = .052 * (.55 + .45 * s.cheeks); return su(d, ball(q, (.066 * W, -.048 * Hh, .080 * D), ck), .035)
    def sdf(s, p):
        W, D = s.width, s.depth; q = p.copy(); q[..., 0] = np.sqrt(q[..., 0] ** 2 + .004 ** 2) - .0014; x, y, z = q[..., 0], q[..., 1], q[..., 2]; d = s.base(q)
        d = su(d, cap(q, (.022, .050, .124 * D + .006 * s.brow), (.082 * W, .046, .096 * D + .004 * s.brow), .010 + .008 * s.brow, .008 + .006 * s.brow), .034)
        e, r = s.eye_c, s.eye_r
        d = ss(d, ell(q, (e[0], e[1], e[2] + .018), (r * 1.15, r * .95, r * .95)), .022)                                  # a shallow socket for the lids to sit in
        n, L = s.nose, s.nose_len; tip = np.array([0, -.044 * L + s.nose_up, .141 * D + .019 * n])
        d = su(d, cap(q, (0, .020, .122 * D), tip + np.array([0, .004, -.012]), .008 * n, .0150 * n), .026)
        d = su(d, ball(q, tip, .0205 * n), .013); d = su(d, ball(q, tip + np.array([.0165 * n, -.004, -.015]), .0120 * n), .008)
        d = ss(d, cap(q, tip + np.array([.0085 * n, -.024 * n, -.004]), tip + np.array([.0085 * n, -.006 * n, -.008]), .0045 * n, .003 * n), .006)
        if s.age: d = ss(d, cap(q, (.034 * W, -.046, .146 * D), (.060 * W, -.098, .122 * D), .004, .004), .016 * s.age + 1e-4)
        # lids: skin over the eyeball with an almond cut in it
        u = (x - e[0]) / (r * s.eye_w); yy = y - e[1] - s.slant * (x - e[0]); al = np.sqrt(np.clip(1 - np.abs(u) ** 2.3, 0, 1)); up = r * s.lid_up * al; lw = -r * s.lid_lo * al
        d = su(d, ball(q, e, r * 1.19), .011 + .01 * s.puffy)
        alm = np.maximum(yy - up, lw - yy) * .8 + np.maximum(np.abs(u) - .985, 0) * r; d = smax(d, -np.maximum(alm, e[2] - z), .0045); d = np.maximum(d, r * 1.084 - np.linalg.norm(q - e, axis=-1))
        # lips and mouth
        X = p[..., 0]; t = s.mouth_top(X); l = s.mouth_low(X); ax = np.abs(X); m = np.maximum(y - t, l - y); m = np.where(ax > s.mw, np.hypot(ax - s.mw, y - s.mouth_top(np.sign(X) * s.mw)), m); near = z > .04
        full = .0062 * s.lips * np.sqrt(np.clip(1.10 - (ax / (s.mw * 1.05)) ** 2, .02, 1)) + .0005; lip = np.hypot(m - .003, d) - full; d = np.where(near, su(d, lip, .008), d)
        d = ss(d, ball(np.stack([ax, y, z], -1), (s.mw + .007, s.mouth_top(s.mw) + .001, .118 * D), .004), .014)            # dimples at the corners
        if s.open > .002: d = np.where(near, smax(d, -np.maximum(m, -d - .034), .0035), d)
        return d
    def tint(s, P):
        p = P - s.C; b = rgb(s.skin); x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; W = s.width; g = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2)) * smooth(.02, .08, z)
        red = b * np.array([1.08, .52, .47]); deep = b * np.array([.80, .50, .42]); lip = b * np.array([.95, .42, .40]); tipy = -.044 * s.nose_len + s.nose_up
        k = np.clip(.90 * g((.082 * W, -.046), (.034, .028)) + .85 * np.exp(-((x / .026) ** 2 + ((y - tipy) / .024) ** 2)) * smooth(.11, .14, z) + .6 * smooth(.128 * W, .15 * W, x) * smooth(.04, .0, z), 0, 1) * s.blush
        c = b * np.ones((len(P), 3)); c = c + (red - c) * k[:, None]
        e = s.eye_c; q = np.hypot((x - e[0]) / (s.eye_r * 1.35), (y - e[1]) / (s.eye_r * 1.15)); c = c + (deep - c) * (.5 * smooth(1.35, .85, q) * smooth(.05, .09, z))[:, None]
        X = p[:, 0]; t, l = s.mouth_top(X), s.mouth_low(X); m = np.maximum(y - t, l - y); m = np.where(np.abs(X) > s.mw, 9, m); c = c + (lip - c) * (.8 * smooth(.0095, .004, m) * smooth(.08, .10, z) * min(1, s.lips))[:, None]
        if s.open > .002:
            q = p.copy(); q[:, 0] = np.abs(q[:, 0]); inn = smooth(-.002, -.007, m) * smooth(.08, .10, z) + smooth(.002, -.004, m) * smooth(-.004, -.010, s.base(q)); c = c + (np.array([.075, .010, .010]) - c) * np.clip(inn, 0, 1)[:, None] * (z > .06)[:, None]
        return c * (1 - .28 * smooth(-.10, -.17, y) * smooth(.12, .02, z))[:, None]
    def world(s, P): return s.sdf(P - s.C)

def head(H, tris=1700, cut=None, step=.0034, ao=.8):
    """The skin of the head. cut(P relative to the head centre) -> hidden places to leave out."""
    e, C = H.eye_c, H.C
    def focus(P):
        p = P - C; x = np.abs(p[:, 0]); f = np.exp(-(((x - e[0]) / .040) ** 2 + ((p[:, 1] - e[1]) / .036) ** 2)) * .95; f = np.maximum(f, np.exp(-((p[:, 0] / (H.mw + .012)) ** 4 + ((p[:, 1] - H.mouth_y + H.open * .4) / (.020 + H.open * .6)) ** 4)) * .95); f = np.maximum(f, .75 * np.exp(-((x / .035) ** 2 + ((p[:, 1] + .03) / .035) ** 2)))
        return np.where(p[:, 2] > .05, f, .0)
    r = np.array([.20 * max(1, H.width), .21 * H.height, .205 * H.depth]); o = sculpt('face', H.world, C - r - [0, .015, 0], C + r, step, tris, 'srf_skin', H.tint, focus, (lambda P: cut(P - C)) if cut else None, uvk=2.6, nh=.0016)
    o['ao'] = ao; return [rig.skin(o, 'head')]

def eyes(H, iris='#4a7ba6', look=(0., 0.), lash='#1a0f0b', lash_w=.0030, blink_color=None, white=(.84, .83, .80), S=16, size=1., hair='srf_hair'):
    """Eyeballs, blinking lids that rest inside the sculpted ones, and a dark lash line. About 600 tris."""
    out = []; r = H.eye_r; ir = rgb(iris); sk = rgb(blink_color or H.skin) * np.array([.92, .72, .66])
    for sd, k in (('L', 1), ('R', -1)):
        c = H.C + H.eye_c * np.array([k, 1, 1]); extra_bone('eye.' + sd, 'head', c); extra_bone('lid.' + sd, 'head', c)
        a = np.array([0, .275 * size, .305 * size, .50 * size, .60 * size, .64 * size, 1.0, 1.45]); th = np.arange(S) / S * TAU; yaw = look[0] - k * .02; pit = look[1]
        cr = np.array([ir * .015, ir * .015, ir * .50, ir * 1.25, ir * .55, ir * .16, white, np.array(white) * .72])
        d = np.stack([np.sin(a)[:, None] * np.cos(th), np.sin(a)[:, None] * np.sin(th), np.cos(a)[:, None] * np.ones(S)], -1); R = d * (r * (1 + .03 * (1 - smooth(.3, .66, a))))[:, None, None]
        cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pit), math.sin(pit); M = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]])
        col = np.repeat(cr, S, 0); q = np.tile(np.sin(th), 2); col[2 * S:4 * S] *= (1 - .55 * q)[:, None]                       # light pools low in the iris
        o = bb.loft('eye', (R @ M.T) + c, 'srf_plastic', col); o['ao'] = .45; out.append(rig.skin(o, 'eye.' + sd))
        for (hx, hy), hr in (((-.24, .27), .115), ((.20, -.20), .045)):                                                     # window light: a big spark and a small one
            hc = np.array([hx, hy, 1.]); hc /= np.linalg.norm(hc); u = np.cross((0, 1, 0), hc); u /= np.linalg.norm(u); w = np.cross(hc, u); hh = np.arange(7) / 7 * TAU
            ring = [hc + q_ * (np.cos(hh)[:, None] * u + np.sin(hh)[:, None] * w) for q_ in (hr, .001)]; g = np.stack([v / np.linalg.norm(v, axis=1, keepdims=True) for v in ring]) * r * 1.032; o = bb.loft('glint', g + c, 'srf_plastic', (1., 1., 1.)); o['ao'] = 0.; out.append(rig.skin(o, 'eye.' + sd))
        # the lid that blinks: a slice of a ball just outside the eyeball, tucked under the sculpted lid until it rolls down
        lam = np.linspace(-1.35, 1.35, 9); e0 = math.asin(min(.98, H.lid_up * .92)); E = (e0 * np.cos(lam * .9) ** .6)[None] * (1 - np.linspace(0, 1, 5))[:, None] + 2.2 * np.linspace(0, 1, 5)[:, None]
        g = np.stack([np.broadcast_to(np.sin(lam), E.shape), np.cos(lam) * np.sin(E), np.cos(lam) * np.cos(E)], -1) * r * 1.068; C_ = np.repeat(np.array([sk * .30, sk * .9, sk, sk, sk]), 9, 0); o = bb.loft('lid', g + c, 'srf_skin', C_, closed=False)
        P = rig.verts_of(o) - c; nn = P / np.linalg.norm(P, axis=1, keepdims=True); f0 = o.data.polygons[4]; f0n = rig.to_game(np.array(f0.normal))
        if f0n @ (rig.to_game(np.array(f0.center)) - c) < 0: o.data.flip_normals()
        set_normals(o, nn); o['ao'] = .2; out.append(rig.skin(o, 'lid.' + sd))
        # lashes: a dark line on the rim of the upper lid, heavier and flicked at the outside
        u = np.linspace(-.97, 1.05, 10); al = np.sqrt(np.clip(1 - np.abs(u) ** 2.3, 0, 1)); x = H.eye_c[0] + u * r * H.eye_w; y = H.eye_c[1] + r * H.lid_up * al + H.slant * (x - H.eye_c[0]) - .0004; y[-1] = y[-2] + .001
        zz = H.eye_c[2] + np.sqrt(np.maximum((r * 1.185) ** 2 - (x - H.eye_c[0]) ** 2 - (y - H.eye_c[1]) ** 2, (r * .42) ** 2)); f = H.front(x, y + .0015, .0); zz = np.maximum(zz, f - .001) - .0005
        w = lash_w * np.array([.35, .7, .9, 1, 1, 1.05, 1.15, 1.25, 1.1, .3]); P = np.stack([x * k, y, zz], 1) + H.C; o = bb.tube('lash', P if k > 0 else P[::-1], w if k > 0 else w[::-1], (w if k > 0 else w[::-1]) * .8, 4, hair, rgb(lash), cap=(False, False)); o['ao'] = 0.; out.append(rig.skin(o, 'head'))
    return out

def brows(H, color, thick=1., y=.055, arch=.55, angle=0., length=1., raise_=(0., 0.), n=7, mat='srf_hair'):
    """Fat sculpted brows on bones brow.L/R. raise_: extra height left and right, for a cocked eyebrow."""
    out = []; c = rgb(color)
    for i, (sd, k) in enumerate((('L', 1), ('R', -1))):
        x0, x1 = .018 * H.width, .018 * H.width + .070 * length * H.width; t = np.linspace(0, 1, n); x = lerp(x0, x1, t); yy = y + raise_[i] + arch * .022 * np.sin(math.pi * (t * .82 + .10)) + angle * .020 * (t - .5) * 2; z = H.front(x, yy, .0) + .0015
        extra_bone('brow.' + sd, 'head', H.C + np.array([k * (x0 + x1) / 2, y, .12 * H.depth])); w = .0078 * thick * (1 - .70 * t ** 2.4) * np.minimum(1, .5 + t * 3.5); w[-1] *= .3
        P = np.stack([x * k, yy, z], 1) + H.C; P, w = (P, w) if k > 0 else (P[::-1], w[::-1]); o = bb.tube('brow', P, w, w * .62, 6, mat, lambda Q: c * (.85 + .3 * smooth(-.01, .01, Q[:, 1] - H.C[1] - y))[:, None], (0, 0, 1), cap=(True, True)); o['ao'] = .3; out.append(rig.skin(o, 'brow.' + sd))
    return out

def teeth(H, plan, w=.0092, h=.0105, back=.009, color='#f4efe2', top=True, grow=()):
    """plan: string such as '##.###' (a dot is a gap), centred. grow: {index: factor}. About 22 tris a tooth."""
    out = []; n = len(plan); grow = dict(grow); c = rgb(color)
    for i, ch in enumerate(plan):
        if ch == '.': continue
        x = (i - (n - 1) / 2) * w * 1.03; g = grow.get(i, 1.); u = np.linspace(-1, 1, 4) * w * .5; v = np.array([0, .35, .8, 1.]) if top else -np.array([0, .35, .8, 1.]); X = x + u[None] * np.array([1, 1, .96, .74])[:, None]
        edge = H.mouth_top(x) + .002 if top else H.mouth_low(x) - .002; Y = edge - v[:, None] * h * g * (1 - .08 * np.abs(np.linspace(-1, 1, 4))[None]); zf = H.front(np.array([x * .97]), np.array([H.mouth_top(x) + .010]))[0]; Z = zf - back - .16 * X ** 2 / .04 + .0016 * (1 - np.linspace(-1, 1, 4)[None] ** 2) - np.array([0, 0, .0004, .003])[:, None]
        G = np.stack([X, Y, Z], -1); G = G if top else G[:, ::-1]; G = G[:, ::-1]; o = bb.loft('tooth', G + H.C, 'srf_plastic', c, closed=False)
        if rig.to_game(np.array(o.data.polygons[4].normal))[2] < 0: o.data.flip_normals()
        o['ao'] = .5; out.append(rig.skin(o, 'head'))
    return out

def tongue(H, color='#c4504f', w=.62):
    z = H.front(np.array([0.]), np.array([H.mouth_top(0) + .010]))[0]; o = bb.blob('tongue', H.C + [0, H.mouth_low(0.) + .0035, z - .024], (H.mw * w, .0075, .018), 'srf_skin', lambda P: rgb(color) * (.55 + .45 * smooth(-.02, .012, P[:, 2] - H.C[2] - z + .02))[:, None], 9, 5); o['ao'] = .5; return [rig.skin(o, 'head')]

def ears(H, size=1., y=-.012, z=-.012, out=.0):
    parts = []
    for k in (1, -1):
        x0 = H.cast(np.array([[k * 1., .0, z / .16]]) / math.hypot(1, z / .16))[0]; at = H.C + np.array([x0[0] + k * (.006 + out), y, z])
        def fn(d, k=k): return 1 - .42 * np.exp(-((d[:, 0] * k - .9) ** 2 * 1.2 + (d[:, 1] - .1) ** 2 * 2 + (d[:, 2] - .30) ** 2 * 3) * 3)
        parts.append(rig.skin(bb.blob('ear', at, np.array([.017, .036, .024]) * size, 'srf_skin', lambda P: rgb(H.skin) * (np.array([1.04, .60, .54])), 9, 7, fn), 'head'))
    return parts

def locks(items, color, mat='srf_hair', how='head', segs=6, n=6, flat=.55, tip=None):
    """items: [(points, radius)]: chunky pointed locks of hair, about 60 tris each at the defaults."""
    rng = np.random.default_rng(5); out = []
    for pts, r in items:
        k = rng.uniform(.86, 1.2); o = bb.clump('lock', pts, r, mat, rgb(color) * k, flat, segs, (0, 0, 1), n, rgb(tip) * k if tip is not None else None); o['ao'] = .6; out.append(rig.skin(o, how))
    return out

def ribbon(name, pts, w, t, mat, color, how, up=(0, 0, 1), n=12, segs=8, power=3.):
    pts = np.asarray(pts, float); u = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n); P = np.stack([curve(list(zip(u, pts[:, i])), T) for i in range(3)], 1); return [rig.skin(bb.tube(name, P, w, t, segs, mat, color if callable(color) else rgb(color), up, power), how)]

def zipper(f, y0, y1, z0=.6, w=.011, tape='#3a3f4a', teeth_='#e9d9a8', n=30, how='torso', mat='srf_plastic', x=0., pull=1., ob=None):
    """A chunky zip laid down the front of the sculpt f, with a puller at the top. ~ n*8 tris."""
    y = np.linspace(y0, y1, n); o = np.stack([np.full(n, x), y, np.zeros(n)], 1); P = cast(f, o, np.tile([0, 0, 1.], (n, 1)), z0); N = normals(f, P, .01); P[:, 2] = P[:, 2] if ob is None else np.maximum(P[:, 2], bb.on_surface(ob, P[:, 0], y)) + .003; P[1:-1, 2] = np.maximum(P[1:-1, 2], (P[:-2, 2] + P[2:, 2]) / 2 - .004); tp, tc = rgb(tape), rgb(teeth_); g = []
    for a, b in ((-1.25, -.007), (-1.1, .0025), (-.55, .0032), (-.35, .0068), (.35, .0068), (.55, .0032), (1.1, .0025), (1.25, -.007)): g.append(P + np.array([a * w, 0, 0]) + N * b)
    g = np.array(g); col = np.concatenate([np.repeat([tp], n, 0)] * 3 + [np.where((np.arange(n) % 2 == 0)[:, None], tc, tc * .42)] * 2 + [np.repeat([tp], n, 0)] * 3); ob = bb.loft('zip', g, mat, col, closed=False); m = ob.data.polygons[len(ob.data.polygons) // 2]
    if rig.to_game(np.array(m.normal))[2] < 0: ob.data.flip_normals()
    ob['ao'] = .5; out = [rig.skin(ob, how)]
    if pull:
        p, nn = P[-1] if y1 > y0 else P[0], N[-1]; s = p + nn * .012; b = bb.blob('slider', s, np.array([.012, .016, .009]) * pull, mat, tc, 8, 5); out.append(rig.skin(b, how))
        out += [rig.skin(bb.tube('pull', s + np.array([[0, -.004, .006], [.003, -.022, .012], [.005, -.046, .012], [.005, -.060, .008]]) * pull, np.array([.005, .0075, .0085, .005]) * pull, .003 * pull, 6, mat, tc, (0, 0, 1), 3.), how)]
    return out
