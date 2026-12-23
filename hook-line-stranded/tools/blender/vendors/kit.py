"""Turns a Person into finished parts: skin meshing + paint, cloth (simulated in Blender), hair ribbons, props, AO, weights, export."""
from skin import *
import json, gzip, os, time
from mathutils.kdtree import KDTree
t00 = time.time()
def log(*a): print(f'[{time.time() - t00:6.1f}s]', *a, flush=True)
def kd(P):
    k = KDTree(len(P)); [k.insert(p, i) for i, p in enumerate(P)]; k.balance(); return k

class Part:
    def __init__(s, mat, P, Fc, C=None, N=None, uv=None, ex=None, bone=None, ao=True, name='', rib=None):
        s.rib = [rib] if rib else None
        s.mat, s.P, s.F = mat, np.asarray(P, float), tri(np.asarray(Fc)).astype(np.int64); n = len(s.P); s.name = name or mat
        s.C = np.broadcast_to(np.ones(3) if C is None else C, (n, 3)).astype(float).copy(); s.N = vnormals(s.P, s.F) if N is None else N
        s.uv = None if uv is None else np.asarray(uv, float); s.ex = np.zeros(n) if ex is None else np.broadcast_to(ex, (n,)).astype(float); s.bone = bone; s.W = None; s.aof = ao; s.ao = np.ones(n); s.ribbon = None

BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR']
PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10]
def weights(J, P, part):
    """smooth weights from distance to the bone capsules; legs fade from the hips to the planted feet"""
    n = len(P); W = np.zeros((n, 12))
    if part.bone: W[:, BONES.index(part.bone)] = 1; return W
    def seg(a, b, r):
        ab = b - a; t = np.clip((P - a) @ ab / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[:, None] * ab, axis=1) / r
    D = np.full((n, 12), 50.0)
    D[:, 1] = seg(v(0, .86, 0), v(0, 1.0, 0), .15); D[:, 2] = seg(v(0, 1.04, 0), v(0, 1.16, 0), .14); D[:, 3] = np.minimum(seg(v(0, 1.24, 0), v(0, 1.38, -.01), .145), np.minimum(seg(v(.05, 1.40, -.02), v(.14, 1.40, -.02), .07), seg(v(-.05, 1.40, -.02), v(-.14, 1.40, -.02), .07)))
    D[:, 4] = seg(v(0, 1.47, -.025), v(0, 1.54, -.02), .062); D[:, 5] = seg(v(0, 1.62, -.01), v(0, 1.70, -.01), .085)
    for i, sd in ((6, 'L'), (9, 'R')):
        s_, e, w = J['sh' + sd], J['el' + sd], J['wr' + sd]; hd = w + nrm(w - e) * .09
        D[:, i] = seg(s_ + (e - s_) * .12, e + (s_ - e) * .08, .055); D[:, i + 1] = seg(e + (w - e) * .08, w + (e - w) * .06, .042); D[:, i + 2] = seg(w + (hd - w) * .15, hd, .045)
    W = 1 / np.maximum(D, .25) ** 7; W /= W.sum(1, keepdims=True)
    jw = (sm(1.505, 1.535, P[:, 1] + .35 * (P[:, 2] - .04)) * (np.abs(P[:, 0]) < .11))[:, None]; W *= 1 - jw; W[:, 5:6] += jw   # the whole jaw turns with the skull, so beards stay on it
    leg = 1 - sm(.12, .90, P[:, 1]); low = P[:, 1] < .92
    arm = W[:, 6:].sum(1); f = np.where(low, leg * (1 - arm), 0); W = W * (1 - f)[:, None]; W[:, 0] += f
    return W

# ------------------------------------------------------------------ skin
REG = None; TS = .45
def skin_parts(per, tone, q=1.0, regions=('head', 'chest', 'armL', 'armR'), extra=None):
    out = []; s = per.skin; regions = REG or regions
    def go(name, lo, hi, h, target, keep=None, prot=None, tags=None):
        g = s.eval(lo, hi, h * q, tags); P, Q = g.mesh()
        if keep is not None: Q = Q[keep(P[Q].mean(1))]
        P, Q = compact(P, Q); n0 = len(Q); P, Fc = decimate(P, Q, int(target * TS), None if prot is None else prot(P), .85)
        for _ in range(2): G = g.grad(P); P = P - G * np.clip(g.sample(P), -.0006, .0006)[:, None]
        N = g.grad(P, h * q * .9); bad = (np.cross(P[Fc[:, 1]] - P[Fc[:, 0]], P[Fc[:, 2]] - P[Fc[:, 0]]) * N[Fc].sum(1)).sum(1) < 0; Fc = Fc.copy(); Fc[bad] = Fc[bad][:, ::-1]   # thin or open pieces can come back inside out
        C, R = paint_skin(per, P, N, tone); pt = Part('skin', P, Fc, C, N, ex=R, name='skin_' + name)
        if name == 'head': per.grid = g
        log('skin', name, n0, '->', len(Fc)); out.append(pt)
    if 'head' in regions:
        def prot(P):
            x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; w = .55 * sm(.02, .05, z) * sm(1.52, 1.54, y)
            w = np.maximum(w, np.exp(-(((x - .032) / .021) ** 2 + ((y - 1.64) / .014) ** 2)) * (z > .04)); w = np.maximum(w, np.exp(-((x / .032) ** 2 + ((y - 1.571) / .013) ** 2)) * (z > .05)); w = np.maximum(w, .8 * np.exp(-((x / .02) ** 2 + ((y - 1.602) / .014) ** 2)) * (z > .07))
            return np.maximum(w, .5 * (x > .071) * (y > 1.59) * (y < 1.68))
        go('head', (-.108, 1.425, -.125), (.108, 1.765, .135), .0009, 62000, prot=prot); per.maps = bake_face(per, tone); log('face maps')
    if 'chest' in regions: go('chest', (-.26, 1.10, -.16), (.26, 1.44, .22), .003, 13000, tags=('torso', 'neck', 'ua'))
    for sd, qd in (('L', 1), ('R', -1)):
        if 'arm' + sd not in regions: continue
        M = per.hand[sd]; Mi = np.linalg.inv(M); W, E, H = per.J['wr' + sd], per.J['el' + sd], xf(M, (0, -.10, .02))
        pts = np.array([W, E, per.J['sh' + sd] * .6 + E * .4]); go('fore' + sd, pts.min(0) - .07, pts.max(0) + .07, .0022, 5000, keep=lambda c: xf(Mi, c)[:, 1] > .004, tags=('ua' + sd, 'fa' + sd, 'hand' + sd))
        cs = np.array([xf(M, (a, b, c)) for a in (-.055, .09) for b in (.012, -.19) for c in (-.03, .085)]); go('hand' + sd, cs.min(0) - .004, cs.max(0) + .004, .0009, 13000, keep=lambda c: (xf(Mi, c)[:, 1] < .008) & (xf(Mi, c)[:, 1] > -.22), tags=('fa' + sd, 'hand' + sd))
    return out

# ------------------------------------------------------------------ cloth
def body_collider(per, h=.008, tags=('torso', 'ua', 'fa', 'thigh', 'shin'), extra=None):
    g = per.cloth.eval((-.62, .02, -.36), (.62, 1.56, .5), h, tags, margin=.02); P, Q = g.mesh(); return P, Q
def offset_mesh(per, off, tags, h=.0085, lo=(-.62, .02, -.36), hi=(.62, 1.56, .5), shape=None, blur=1):
    g = (shape or per.cloth).eval(lo, hi, h, tags, margin=.075); x, y, z = np.meshgrid(*[c.ravel() for c in g.coords()], indexing='ij')
    D = g.D
    for _ in range(blur):
        for a in range(3): D = (np.roll(D, 1, a) + 2 * D + np.roll(D, -1, a)) / 4
    g.D = D - (off(x, y, z) if callable(off) else F(off)); return g.mesh()
def edge_dist(P, Fc, cap=.07):
    e = np.sort(np.concatenate([Fc[:, [i, (i + 1) % Fc.shape[1]]] for i in range(Fc.shape[1])]), 1); u, c = np.unique(e, axis=0, return_counts=True); b = u[c == 1]
    if not len(b): return np.full(len(P), cap), b
    m = (P[b[:, 0]] + P[b[:, 1]]) / 2; k = kd(np.vstack([m, P[np.unique(b)]])); return np.array([min(cap, k.find(p)[2]) for p in P]), b
def biggest(P, Q, n=1):
    par = np.arange(len(P))
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for q in Q:
        r = f(q[0])
        for i in q[1:]: par[f(i)] = r
    r = np.array([f(q[0]) for q in Q]); u, c = np.unique(r, return_counts=True); return Q[np.isin(r, u[np.argsort(-c)[:n]])]
def drape(P, Q, colliders, pin=None, frames=45, shrink=-.04, mass=.25, bend=.6, tens=18, gravity=1.0, dist=.003, damp=6, selfc=False, pinstiff=None):
    """run Blender's cloth solver; negative shrink = more fabric than body, which is where the folds come from"""
    import hashlib, tempfile; key = hashlib.md5(b''.join(np.ascontiguousarray(q).tobytes() for q in (P, Q, *[c for col in colliders for c in col], np.zeros(1) if pin is None else pin(P))) + repr((frames, shrink, mass, bend, tens, gravity, dist, damp, selfc)).encode()).hexdigest(); cf = os.path.join(tempfile.gettempdir(), 'hls-drape', key + '.npy')
    if os.path.exists(cf): return np.load(cf)                                                       # same body, same cloth: reuse the last simulation
    sc = bpy.context.scene; sc.gravity = (0, -9.81 * gravity, 0); cs = []
    for cP, cQ in colliders:
        c = to_obj(cP, cQ, 'col'); c.modifiers.new('c', 'COLLISION'); c.collision.thickness_outer = dist; c.collision.cloth_friction = 12; cs.append(c)
    o = to_obj(P, Q, 'cloth'); g = o.vertex_groups.new(name='pin'); w = np.zeros(len(P)) if pin is None else pin(P)
    for l in range(1, 11):
        ix = np.nonzero(np.round(w * 10) == l)[0]
        if len(ix): g.add(ix.tolist(), l / 10, 'REPLACE')
    m = o.modifiers.new('cl', 'CLOTH'); st = m.settings; st.quality = 7; st.mass = mass; st.tension_stiffness = st.compression_stiffness = tens; st.shear_stiffness = tens * .4; st.bending_stiffness = bend; st.air_damping = damp
    st.tension_damping = st.compression_damping = 8; st.vertex_group_mass = 'pin'; st.pin_stiffness = 1; st.shrink_min = shrink; st.shrink_max = shrink
    m.collision_settings.distance_min = dist; m.collision_settings.collision_quality = 3; m.collision_settings.use_self_collision = selfc; m.collision_settings.self_distance_min = .003
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    R = from_obj(o, tris=False)[0]; R = np.where(np.isfinite(R), R, P); kill(o); [kill(c) for c in cs]; mv = np.linalg.norm(R - P, axis=1); os.makedirs(os.path.dirname(cf), exist_ok=True); np.save(cf, R); log('  drape', len(P), 'moved mean %.1f max %.1f mm' % (mv.mean() * 1e3, mv.max() * 1e3)); return R
def smooth_mesh(P, Q, it=1, lam=.5, keep=None):
    e = np.unique(np.sort(np.concatenate([Q[:, [i, (i + 1) % Q.shape[1]]] for i in range(Q.shape[1])]), 1), axis=0); n = np.bincount(e.ravel(), minlength=len(P))[:, None]
    for _ in range(it):
        A = np.zeros_like(P); np.add.at(A, e[:, 0], P[e[:, 1]]); np.add.at(A, e[:, 1], P[e[:, 0]]); d = (A / np.maximum(n, 1) - P) * lam; P = P + (d if keep is None else d * keep[:, None])
    return P
def clean_edge(P, Q, it=6):
    """straighten the stair-stepped border left by cutting quads"""
    _, b = edge_dist(P, Q, .01); ix = np.unique(b); P = P.copy()
    for _ in range(it):
        A = np.zeros_like(P); n = np.zeros(len(P)); np.add.at(A, b[:, 0], P[b[:, 1]]); np.add.at(A, b[:, 1], P[b[:, 0]]); np.add.at(n, b.ravel(), 1); P[ix] = P[ix] * .4 + .6 * A[ix] / np.maximum(n[ix], 1)[:, None]
    return P
def relax_uv(P, uv, Fc, it=300):
    """ease a cylinder projection toward true cloth lengths, so checks and prints do not smear over the shoulders"""
    e = np.unique(np.sort(np.concatenate([Fc[:, [0, 1]], Fc[:, [1, 2]], Fc[:, [2, 0]]]), 1), axis=0); a, b = e.T; L = np.linalg.norm(P[a] - P[b], axis=1); n = np.maximum(np.bincount(e.ravel(), minlength=len(uv)), 1)[:, None]; uv = uv.copy()
    for _ in range(it):
        d = uv[b] - uv[a]; l = np.linalg.norm(d, axis=1) + 1e-9; c = d * (.5 * (1 - L / l))[:, None]; A = np.zeros_like(uv)
        for k in (0, 1): A[:, k] = np.bincount(a, c[:, k], len(uv)) - np.bincount(b, c[:, k], len(uv))
        uv = uv + A / n * 1.4
    return uv
def cloth_uv(per, P, Fc, tags=None, relax=False):
    """cylindrical UV in metres round the nearest limb (torso, sleeve, leg); returns possibly split verts: index map + uv"""
    J = per.J; ax = [(v(0, .3, -.005), v(0, 1.5, -.005), .15, v(0, 0, 1))]
    for sd in 'LR':
        ax.append((J['sh' + sd], J['el' + sd], .062, None)); ax.append((J['el' + sd], J['wr' + sd], .05, None))
    ax += [(v(q * .085, .0, 0), v(q * .085, .86, 0), .085, v(0, 0, 1)) for q in (1, -1)]
    ce = P[Fc].mean(1); D = []
    for i, (a, b, r, _) in enumerate(ax):
        ab = b - a; t = np.clip((ce - a) @ ab / (ab @ ab), 0, 1); d = np.linalg.norm(ce - a - t[:, None] * ab, axis=1) - r
        if i >= 5: d = np.where(ce[:, 1] > .84, 9, d)
        if i == 0: d = np.where(ce[:, 1] < .84, d + .03, d)
        D.append(d)
    own = np.argmin(np.stack(D, 1), 1)
    if tags == 'torso': own[:] = 0
    key = {}; idx = []; uv = []; nF = np.empty_like(Fc)
    U = []; top_ = sm(1.35, 1.44, P[:, 1]) * np.clip(vnormals(P, Fc)[:, 1], 0, 1) * np.maximum(0, .19 - np.hypot(P[:, 0], P[:, 2])) if relax else 0
    for a, b, r, fr in ax:
        ab = nrm(b - a); f0 = v(0, 0, 1) if fr is None else fr; f0 = nrm(f0 - ab * (f0 @ ab)); s0 = np.cross(ab, f0); L = P - a; th = np.arctan2(L @ s0, L @ f0); U.append((th, L @ ab + a[1] + top_ if abs(ab[1]) > .99 else 1.40 - (L @ ab) - (0 if np.allclose(a, J['shL']) or np.allclose(a, J['shR']) else .29), r))
    for fi, f in enumerate(Fc):
        o = own[fi]; th, vv, r = U[o]; h = th[f]; wrap = h.max() - h.min() > math.pi
        for j, vi in enumerate(f):
            w = 1 if wrap and h[j] < 0 else 0; k = (vi, o, w); i = key.get(k)
            if i is None: i = key[k] = len(idx); idx.append(vi); uv.append(((h[j] + 2 * math.pi * w) * r + o * .37, vv[vi]))
            nF[fi, j] = i
    idx, uv = np.array(idx), np.array(uv); return idx, relax_uv(P[idx], uv, nF) if relax else uv, nF
def finish_cloth(per, P, Q, mat, color, thick=.003, target=14000, sub=1, fade=None, dirt=None, rimw=.035, wear=.5, uvtag=None, keepn=False):
    """subdivide, thicken (inner side only near openings), decimate, wear colour, uv"""
    o = to_obj(P, Q)
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = sub; m.render_levels = sub
    P2, Q2 = from_obj(o, tris=False) if sub or Q.shape[1] == 4 else from_obj(o); kill(o); ed, _ = edge_dist(P2, Q2)
    n = len(P2); N = vnormals(P2, Q2); hem = 1 + 1.1 * np.exp(-((ed - .006) / .006) ** 2)
    if thick:
        Pi = P2 - N * (thick * hem)[:, None]; Po = P2 + N * (thick * .25 * hem)[:, None]; near = ed[Q2].min(1) < rimw; qi = Q2[near][:, ::-1] + n; _, b = edge_dist(P2, Q2, .01)
        he = {tuple(sorted((int(f[i]), int(f[(i + 1) % 4])))): (int(f[i]), int(f[(i + 1) % 4])) for f in Q2[ed[Q2].min(1) < 1e-6] for i in range(4)}
        rim = np.array([(he[k][1], he[k][0], he[k][0] + n, he[k][1] + n) for k in (tuple(sorted((int(x), int(y)))) for x, y in b) if k in he]); P3 = np.vstack([Po, Pi]); Q3 = np.vstack([Q2, qi] + ([rim] if len(rim) else [])); e3 = np.concatenate([ed, ed])
    else: P3, Q3, e3 = P2, Q2, ed
    P3, Q3, e3 = compact(P3, Q3, e3); P4, F4 = decimate(P3, Q3, int(target * .58)); k = kd(P3); near = np.array([k.find(p)[1] for p in P4]); e4 = e3[near]
    N4 = vnormals(P4, F4); S_ = smooth_mesh(P4, F4, 6, .6); cav = np.sum((P4 - S_) * N4, 1)                          # >0 ridge, <0 valley
    C = np.tile(hexc(color) if isinstance(color, str) else color(P4), (1, 1)) if not isinstance(color, str) else np.tile(hexc(color), (len(P4), 1))
    C = C * (1 + np.clip(cav * 70, -.30, .22) * wear)[:, None] * (1 + fbm(P4, 9, 4, 3) * .22)[:, None]
    C = mix(C, C * .5 + .5 * np.array([.80, .77, .70]), np.clip(wear * .30 * np.exp(-(e4 / .003) ** 2) + wear * .18 * sm(.4, .95, N4[:, 1]), 0, 1))
    if dirt: C = mix(C, hexc(dirt[0]), np.clip(dirt[1] * (sm(.05, .35, fbm(P4, 7, 4, 8)) + .5 * np.exp(-(e4 / .012) ** 2)), 0, .8))
    ix, uv, F5 = cloth_uv(per, P4, F4, uvtag, mat in ('flannel', 'tropic', 'waves')); pt = Part(mat, P4[ix], F5, np.clip(C[ix], 0, 1), N4[ix], uv, ex=np.clip(e4[ix] / .064, 0, 1)); log('cloth', mat, len(F4)); return pt

# ------------------------------------------------------------------ sheets, straps, small stuff
def sheet(P, mat, color, thick=.003, closeu=False, uv=None, bone=None, sub=0, wear=.5, name='', ex=None):
    """grid P[nu,nv,3] -> thickened part"""
    nu, nv = P.shape[:2]; Q = gridfaces(nu, nv, closeu); V = P.reshape(-1, 3); N = vnormals(V, Q); n = len(V); ed, b = edge_dist(V, Q)
    A = V + N * thick * .5; B = V - N * thick * .5; he = {tuple(sorted((int(f[i]), int(f[(i + 1) % 4])))): (int(f[i]), int(f[(i + 1) % 4])) for f in Q for i in range(4)}
    rim = [(he[k][1], he[k][0], he[k][0] + n, he[k][1] + n) for k in (tuple(sorted((int(x), int(y)))) for x, y in b)]
    if uv is None:
        du = np.linalg.norm(np.diff(P, axis=0, append=P[:1] if closeu else P[-1:]), axis=2).mean(1); dv = np.linalg.norm(np.diff(P, axis=1, append=P[:, -1:]), axis=2).mean(0); uu = np.concatenate([[0], np.cumsum(du)[:-1]]); vv = np.concatenate([[0], np.cumsum(dv)[:-1]]); uv = np.stack(np.meshgrid(uu, vv, indexing='ij'), -1).reshape(-1, 2)
    V2 = np.vstack([A, B, A, B]); r = np.array(rim, dtype=int).reshape(-1, 4); r2 = np.where(r < n, r + 2 * n, r + 2 * n) if len(r) else r; Q2 = np.vstack([Q, Q[:, ::-1] + n] + ([r2] if len(r) else []))
    C = np.tile(hexc(color), (4 * n, 1)) if isinstance(color, str) else np.vstack([color] * 4); C = C * (1 + fbm(V2, 14, 4, 4) * .25 * wear)[:, None]; e = np.concatenate([ed] * 4); C = mix(C, C * .6 + .4 * np.array([.78, .74, .66]), wear * .35 * np.exp(-(e / .0015) ** 2))
    P3, F3, C3, uv3, e3 = compact(V2, tri(Q2), np.clip(C, 0, 1), np.vstack([uv] * 4), e); return Part(mat, P3, F3, C3, None, uv3, ex=np.clip(e3 / .064, 0, 1), bone=bone, name=name)
def tubep(pts, r, mat, color, seg=10, bone=None, close=False, caps=True, uvs=1.0, ex=0, name='', flat=1.0, up=None):
    pts = np.asarray(pts, float); n = len(pts); r = np.broadcast_to(np.asarray(r, float), (n,)); d = np.gradient(pts, axis=0) if not close else np.roll(pts, -1, 0) - np.roll(pts, 1, 0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    a = nrm(np.cross(d[0], (0, 1, 0.01) if abs(d[0][1]) < .9 else (1, 0, 0))) if up is None else nrm(np.cross(d[0], up)); A = []
    for i in range(n): a = nrm(a - d[i] * (a @ d[i])); A.append(a)
    A = np.array(A); B = np.cross(d, A); th = np.linspace(0, 2 * math.pi, seg, endpoint=False); ring = pts[:, None] + r[:, None, None] * (np.cos(th)[None, :, None] * A[:, None] + flat * np.sin(th)[None, :, None] * B[:, None])
    V = ring.reshape(-1, 3); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); m = n if close else n - 1; i, j = np.meshgrid(np.arange(m), np.arange(seg), indexing='ij'); i2, j2 = (i + 1) % n, (j + 1) % seg
    Q = np.stack([i * seg + j, i * seg + j2, i2 * seg + j2, i2 * seg + j], -1).reshape(-1, 4); Fc = tri(Q); uv = np.stack([np.tile(th * r.mean(), n), np.repeat(L, seg)], 1) * uvs
    if caps and not close: V = np.vstack([V, pts[0] - d[0] * r[0] * .5, pts[-1] + d[-1] * r[-1] * .5]); uv = np.vstack([uv, [0, 0], [0, L[-1]]]); k = n * seg; Fc = np.vstack([Fc, [(k, (jj + 1) % seg, jj) for jj in range(seg)], [(k + 1, (n - 1) * seg + jj, (n - 1) * seg + (jj + 1) % seg) for jj in range(seg)]])
    if np.sum(vnormals(V, Fc)[:seg * n] * (V[:seg * n] - np.repeat(pts, seg, 0))) < 0: Fc = Fc[:, ::-1]
    C = np.tile(hexc(color), (len(V), 1)) if isinstance(color, str) else color; return Part(mat, V, Fc, C, None, uv, ex=ex, bone=bone, name=name)
def lathe(prof, mat, color, M=np.eye(4), seg=48, bone=None, wob=None, uvr=None, ex=0, name=''):
    prof = np.asarray(prof, float); th = np.linspace(0, 2 * math.pi, seg + 1); P = np.stack([prof[:, None, 0] * np.sin(th), np.broadcast_to(prof[:, None, 1], (len(prof), seg + 1)), prof[:, None, 0] * np.cos(th)], -1)
    if wob: P = wob(P, th)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]); uv = np.stack(np.broadcast_arrays(th[None] * (uvr or prof[:, 0].max()), L[:, None]), -1); V = xf(M, P.reshape(-1, 3)); Fc = tri(gridfaces(len(prof), seg + 1)); pt = Part(mat, V, Fc, hexc(color) if isinstance(color, str) else color, None, uv.reshape(-1, 2), ex=ex, bone=bone, name=name)
    if np.sum(pt.N * ((V - M[:3, 3]) - np.outer((V - M[:3, 3]) @ nrm(M[:3, 1]), nrm(M[:3, 1])))) < 0: pt.F = pt.F[:, ::-1]; pt.N = -pt.N
    k = np.arange(len(prof)); a, b = k * (seg + 1), k * (seg + 1) + seg; n = pt.N[a] + pt.N[b]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; pt.N[a] = pt.N[b] = n; return pt
def sdfpart(shape, lo, hi, h, target, mat, color, bone=None, uv=None, name='', wear=.4, M=None, ex=0):
    g = shape.eval(lo, hi, h); P, Q = g.mesh(); P, Fc = decimate(P, Q, target); P = P - g.grad(P) * np.clip(g.sample(P), -h, h)[:, None]; N = g.grad(P, h); C = np.tile(hexc(color), (len(P), 1)) if isinstance(color, str) else color(P)
    C = np.clip(C * (1 + fbm(P, 25, 4, 6) * .3 * wear)[:, None], 0, 1); 
    if uv is None: uv = np.stack([np.arctan2(P[:, 0], P[:, 2]) * .08, P[:, 1]], 1)
    elif callable(uv): uv = uv(P)
    if M is not None: P = xf(M, P); N = N @ M[:3, :3].T; N /= np.linalg.norm(N, axis=1, keepdims=True)
    return Part(mat, P, Fc, C, N, uv, bone=bone, name=name, ex=ex)
def merge(parts):
    a = parts[0]; off = np.cumsum([0] + [len(p.P) for p in parts]); r = Part(a.mat, np.vstack([p.P for p in parts]), np.vstack([p.F + o for p, o in zip(parts, off)]), np.vstack([p.C for p in parts]), np.vstack([p.N for p in parts]), None if a.uv is None else np.vstack([p.uv for p in parts]), np.concatenate([p.ex for p in parts]), a.bone, a.aof, a.name)
    r.W = None if any(p.W is None for p in parts) else np.vstack([p.W for p in parts]); r.ao = np.concatenate([p.ao for p in parts]); r.rib = [q for p in parts for q in p.rib] if all(p.rib for p in parts) else None; return r

# ------------------------------------------------------------------ hair: ribbons grown over a surface
def ribbons(paths, normals, width, mat, colors, bone=None, taper=(.75, .15), name='hair'):
    """paths [n,k,3]; flat ribbons lying along `normals`; uv.x across 0..1 (+ random card column), uv.y root->tip"""
    n, k = paths.shape[:2]; d = np.gradient(paths, axis=1); d /= np.linalg.norm(d, axis=2, keepdims=True) + 1e-9; side = np.cross(d, normals); side /= np.linalg.norm(side, axis=2, keepdims=True) + 1e-9; t = np.linspace(0, 1, k); w = np.interp(t, [0, .12, .6, 1], [taper[0], 1, .9, taper[1]])[None, :, None] * np.broadcast_to(np.asarray(width, float).reshape(-1, 1, 1), (n, 1, 1)) * .5
    V = np.stack([paths - side * w, paths + side * w], 2).reshape(-1, 3); base = np.arange(n)[:, None] * k * 2 + np.arange(k - 1)[None] * 2; Fc = np.stack([base, base + 1, base + 3, base, base + 3, base + 2], -1).reshape(-1, 3)
    N = np.repeat(normals.reshape(-1, 3), 2, 0); s_ = np.repeat(side.reshape(-1, 3), 2, 0) * np.tile([-.45, .45], n * k)[:, None]; N = N + s_; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    col = np.random.RandomState(n).randint(0, 4, n); uv = np.stack([(np.repeat(col, 2 * k) + np.tile([.03, .97], n * k)) / 4, np.tile(np.repeat(t, 2), n)], 1)
    C = np.repeat(np.asarray(colors), 2 * k, 0) if colors.ndim == 2 else np.repeat(colors.reshape(-1, 3), 2, 0); return Part(mat, V, Fc, C, N, uv, bone=bone, name=name, ao=True, rib=dict(bone=bone, p=paths, n=normals, w=np.broadcast_to(np.asarray(width, float), (n,)), c=col, col=colors, tp=np.tile([taper], (n, 1)), k=np.full(n, k)))
def scatter(P, Fc, n, dens, seed=0):
    rs = np.random.RandomState(seed); a, b, c = P[Fc[:, 0]], P[Fc[:, 1]], P[Fc[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1) * np.maximum(dens((a + b + c) / 3), 0)
    if ar.sum() <= 0: return np.zeros((0, 3))
    f = rs.choice(len(Fc), n, p=ar / ar.sum()); u, w = rs.rand(n), rs.rand(n); s_ = u + w > 1; u[s_], w[s_] = 1 - u[s_], 1 - w[s_]; return a[f] + (b - a)[f] * u[:, None] + (c - a)[f] * w[:, None]
def grow(grid, roots, flow, length, k=9, lift=(.001, .006), seed=0, curl=0.0, grav=0.0, hug=1.0):
    """walk each strand along flow(P, N, t) keeping a lift above the surface in `grid` (a head SDF grid)"""
    rs = np.random.RandomState(seed); n = len(roots); L = np.broadcast_to(np.asarray(length, float), (n,)); lf = lift[0] + (lift[1] - lift[0]) * rs.rand(n); ph = rs.rand(n) * 6.28; P = roots.copy(); path = []; Ns = []
    for i in range(k):
        t = i / (k - 1); N = grid.grad(P, .004); path.append(P.copy()); Ns.append(N); d = flow(P, N, t); d = d + v(0, -1, 0) * grav * t; d = d - N * np.sum(d * N, 1)[:, None] * hug; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        s_ = np.cross(d, N); d = d + s_ * (curl * np.sin(ph + t * 9))[:, None]; P = P + d * (L / (k - 1))[:, None]; tgt = lf * min(1, .25 + t * 2.2) + .0005; e = grid.sample(P); P = P + grid.grad(P, .004) * (np.maximum(tgt - e, 0) + np.minimum(tgt - e, 0) * .5 * hug)[:, None]
    return np.stack(path, 1), np.stack(Ns, 1)
def haircolors(n, cols, seed=0, var=.16):
    rs = np.random.RandomState(seed); C = np.array([hexc(c) for c in cols]); w = rs.dirichlet(np.ones(len(cols)) * .7, n); return np.clip((w @ C) * (1 + (rs.rand(n, 1) - .5) * 2 * var), 0, 1)

# ------------------------------------------------------------------ AO, culling, export
def cull_hidden(skins, cloths, reach=.05):
    T = [bvh(c.P, c.F) for c in cloths]
    for s in skins:
        if s.name == 'skin_head': continue
        cov = np.zeros(len(s.P), bool)
        for t in T:
            for i in np.nonzero(~cov)[0]:
                h = t.ray_cast(Vector(s.P[i]), Vector(s.N[i]), reach)
                if h[0] is not None and h[1].dot(Vector(s.N[i])) > .2: cov[i] = True
        if s.name == 'skin_chest': fr = (np.abs(s.P[:, 0]) < .045) & (s.P[:, 2] > -.02) & (s.P[:, 1] > 1.30); log('chest front covered', cov[fr].sum(), 'of', fr.sum()); cov[fr] = False
        op = s.P[~cov].copy()
        if s.name[:9] != 'skin_hand': s.P = s.P - s.N * (cov * .004)[:, None]                              # nothing may poke through a shirt
        if not len(op): s.F = s.F[:0]; continue
        k = kd(op); far = np.array([k.find(p)[2] > (.075 if 'fore' in s.name else .028) for p in s.P]); kf = ~far[s.F].all(1); n = len(s.F); s.F = s.F[kf]
        if len(s.F): s.P, s.F, s.N, s.C, s.ex, s.ao = compact(s.P, s.F, s.N, s.C, s.ex, s.ao)
        log('cull', s.name, n, '->', len(s.F))
def bake_ao(parts, rays=26, dist=.22):
    solid = [p for p in parts if p.mat not in ('hair', 'fur', 'lash', 'glass', 'lens')]; off = np.cumsum([0] + [len(p.P) for p in solid]); T = bvh(np.vstack([p.P for p in solid]), np.vstack([p.F + o for p, o in zip(solid, off)]))
    i = np.arange(rays) + .5; ph = np.arccos(1 - i / rays); th = math.pi * (1 + 5 ** .5) * i; H = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1); w = H[:, 2] + .15; w = w / w.sum()
    for p in parts:
        if not p.aof: continue
        st = 1
        for a in range(0, len(p.P)):
            n = p.N[a]; u = nrm(np.cross(n, (0, 1, .1) if abs(n[1]) < .9 else (1, 0, 0))); b = np.cross(n, u); o = Vector(p.P[a] + n * (.0015 if p.mat not in ('hair', 'fur', 'lash') else .005)); occ = 0.0
            for hh, ww in zip(H, w):
                d = u * hh[0] + b * hh[1] + n * hh[2]; r = T.ray_cast(o, Vector(d), dist)
                if r[0] is not None: occ += ww * (1 - (r[3] / dist) ** 1.0 * .85)
            p.ao[a] = max(1 - occ, getattr(p, 'aomin', 0))
    log('ao', sum(len(p.P) for p in parts), 'verts')

def tri_order(Fc, nv):
    """walk triangles across shared edges, so indices and vertex deltas stay small"""
    n = len(Fc); ed = {}; F_ = Fc.tolist()
    for i, (a, b, c) in enumerate(F_):
        for e in ((a, b), (b, c), (c, a)): ed.setdefault((min(e), max(e)), []).append(i)
    done = bytearray(n); out = []; st = []
    for s0 in range(n):
        if done[s0]: continue
        st.append(s0)
        while st:
            i = st.pop()
            if done[i]: continue
            done[i] = 1; out.append(i); a, b, c = F_[i]
            for e in ((a, b), (b, c), (c, a)):
                for j in ed[(min(e), max(e))]:
                    if not done[j]: st.append(j)
    return Fc[np.array(out)]
def octn(N, m): n1 = N / (np.abs(N).sum(-1, keepdims=True) + 1e-12); ox = np.where(n1[..., 2:3] < 0, (1 - np.abs(n1[..., [1, 0]])) * np.where(n1[..., :2] >= 0, 1, -1), n1[..., :2]); return np.round((ox * .5 + .5) * m).astype(int)

def export(path, per, parts, meta):
    if getattr(per, 'maps', None): mp = [webp(per.maps[0], path + '.c.webp', 78), webp(per.maps[1], path + '.h.webp', 80)]; meta['maps'] = dict(size=[len(m) for m in mp], th=TH, y=[MY0, MY1], hr=HR, zc=ZC); log('maps', [len(m) // 1024 for m in mp], 'KB')
    else: mp = []
    sc = per.p['height'] / 1.75; meta.pop('tone', None); H = {'v': 2, 'bones': [[b, PARENT[i]] for i, b in enumerate(BONES)], 'parts': [], **meta}; J = per.J; o = np.zeros(3); pos = {'root': o, **{k: J[k] for k in BONES[1:]}}
    H['joints'] = [[round(float(x) * sc, 5) for x in pos[b]] for b in BONES]; H['eye'] = {'p': [round(float(x) * sc, 5) for x in EYE], 'r': EYE_R * sc, 'tilt': per.p['tilt']}; H['scale'] = sc; blob = bytearray(); groups = {}; ribs = {}; sizes = {}
    for p in parts:
        if p.rib: ribs.setdefault(p.mat, []).append(p); continue
        if p.W is None: p.W = weights(J, p.P, p)
        if len(p.F): groups.setdefault((p.mat, p.uv is None), []).append(p)
    def put(a): blob.extend(np.ascontiguousarray(a).astype(np.uint8).tobytes())
    def d16(a): d = np.diff(a.astype(np.int64), axis=0, prepend=0); z = np.where(d >= 0, d * 2, -d * 2 - 1); put((z & 255).T); put(((z >> 8) & 255).T); put(((z >> 16) & 255).T)      # zigzag delta, three byte planes
    def d8(a): d = np.diff(a.astype(np.int64), axis=0, prepend=0) & 255; put(d.T)
    def wts(W): top = np.argsort(-W, 1)[:, :3]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); wi = np.round(tw * 31).astype(int) * 8; put(np.where(wi > 0, top, 0).T); put(wi.T)
    for (mat, _), ps in groups.items():
        b0 = len(blob); m = merge(ps); P = m.P * sc; fo = tri_order(m.F, len(P)); u, first = np.unique(fo, return_index=True); order = u[np.argsort(first)]; inv = np.zeros(len(P), int); inv[order] = np.arange(len(order)); f = inv[fo].ravel(); P = P[order]; N = np.nan_to_num(m.N[order])
        # indices against the high-water mark: a new vertex is always 0
        hw = np.maximum.accumulate(np.concatenate([[-1], f]))[:-1] + 1; z = hw - f
        lo, hi = P.min(0), P.max(0); ext = max((hi - lo).max(), 1e-6); q = np.round((P - lo) / 2e-4 / (.5 if mat == 'skin' else 1)).astype(int); h = {'mat': mat, 'nv': len(P), 'ni': int(f.size), 'lo': [float(x) for x in lo], 'st': 1e-4 if mat == 'skin' else 2e-4, 'uv': m.uv is not None}; d16(q); d16(octn(N, 1023 if mat == 'skin' else 255)); d8(np.clip(np.round(m.C[order] * 127), 0, 127)); d8(np.clip(np.round(m.ao[order][:, None] * 63), 0, 63)); d8(np.clip(np.round(m.ex[order][:, None] * 255), 0, 255)); wts(m.W[order])
        if m.uv is not None: uv = m.uv[order]; ul = uv.min(0); h['uvlo'] = [float(x) for x in ul]; d16(np.round((uv - ul) / 5e-4).astype(int))
        put(np.stack([z & 255, (z >> 8) & 255, (z >> 16) & 255])); H['parts'].append(h); sizes[mat] = (len(P), len(gzip.compress(bytes(blob[b0:]), 9)) // 1024)
    for mat, ps in ribs.items():
        b0 = len(blob); off = 0
        for p in ps:
            ao = p.ao; o2 = 0
            for r in p.rib:
                n, k = r['p'].shape[:2]; q = r['p'].reshape(-1, 3) * sc; lo = q.min(0); st = 1e-4 if mat == 'lash' else 4e-4; h = {'mat': mat, 'rib': [n, k], 'lo': [float(x) for x in lo], 'st': st}; h['tp'] = [float(x) for x in r['tp'][0]]; a = .38 + .62 * ao[o2:o2 + n * k * 2].reshape(n, k, 2).mean(2); o2 += n * k * 2
                srt = np.lexsort((r['p'][:, 0, 2], np.round(r['p'][:, 0, 1], 2))); qi = np.round((q - lo) / st).astype(int).reshape(n, k, 3)[srt]; rel = np.concatenate([np.diff(qi[:, :1], axis=0, prepend=0), np.diff(qi, axis=1)], 1).reshape(-1, 3); z = np.where(rel >= 0, rel * 2, -rel * 2 - 1); put((z & 255).T); put(((z >> 8) & 255).T); d8(octn(r['n'][srt].reshape(-1, 3), 127)); d8(np.round(a[srt].reshape(-1, 1) * 31))
                C = r['col']; C = C if C.ndim == 2 else C[:, 0]; put(np.round(np.clip(C[srt], 0, 1) * 127).T); put(np.clip(np.round(r['w'][srt] * sc * 1e4), 1, 255)); put(r['c'][srt]); mid = r['p'][srt][:, k // 2]; pt = Part('x', mid, np.zeros((1, 3), int), bone=r['bone']); W = weights(J, mid, pt); wts(W); H['parts'].append(h)
        sizes[mat] = (sum(len(p.P) for p in ps), len(gzip.compress(bytes(blob[b0:]), 9)) // 1024)
    hj = json.dumps(H).encode(); raw = len(hj).to_bytes(4, 'little') + hj + bytes(blob) + b''.join(mp); data = gzip.compress(raw, 9, mtime=0); tmp = f'{path}.{os.getpid()}.tmp'; open(tmp, 'wb').write(data); os.replace(tmp, path); log('wrote', os.path.basename(path), len(data) // 1024, 'KB', sizes)
