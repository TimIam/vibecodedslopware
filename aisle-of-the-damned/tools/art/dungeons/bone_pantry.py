# The Bone Pantry's bones (docs/DUNGEONS-2.md): every model is a signed distance field (numpy), meshed with surface nets,
# thinned by Blender's decimate, then painted per vertex from the field itself (colour, hollows). Writes one GLB.
#   blender --background --factory-startup --python tools/art/dungeons/bone_pantry.py -- models assets/blockout/dun_bone_pantry.glb [only,these]
#   ... -- models assets/blockout/dun_bone_pantry_giants.glb titan,fist,ghand,skull_xs,jaw_lo,torso_xs,femur_xs,longbone_xs,candle_xs      the giants, and the thin copies
#   ... -- tiles assets/tex [samples]         the two relief pictures (the ossuary wall, the bone litter), from the same models
# Coordinates are the game's: y up, +z the face, metres. Nothing here is random without a seed.
import bpy, sys, json, struct, math, os
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:]
F = np.float32

# ---- distance fields -------------------------------------------------------------------------------------------------
IV, IV2, OLD, DARK = (0.80, 0.70, 0.53), (0.70, 0.58, 0.42), (0.52, 0.40, 0.28), (0.022, 0.015, 0.024)
STONE, STONE2, WOOD, WOOD2, BRASS, IRON, WAX, CLOTH = (0.30, 0.28, 0.34), (0.42, 0.39, 0.44), (0.20, 0.115, 0.07), (0.30, 0.18, 0.105), (0.72, 0.47, 0.17), (0.17, 0.16, 0.19), (0.86, 0.74, 0.55), (0.30, 0.16, 0.36)
MATS = ['bone', 'stone_smooth', 'timber', 'brass', 'iron', 'wax']
class Sdf:                                       # a shape being built on a grid: distance, colour, material number
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, F), h; s.n = tuple(int(math.ceil((b - a) / h)) + 1 for a, b in zip(lo, hi))
        ax = [lo[i] + h * np.arange(s.n[i], dtype=F) for i in range(3)]
        s.X, s.Y, s.Z = [a.astype(F) for a in np.meshgrid(*ax, indexing='ij', sparse=True)]
        s.d = np.full(s.n, 9.0, F); s.c = np.zeros(s.n + (3,), F); s.m = np.zeros(s.n, np.uint8)
    def add(s, d, col=IV, k=0.0, mat=0):
        if k > 0:
            w = np.clip(0.5 + 0.5 * (s.d - d) / k, 0, 1); s.d = s.d * (1 - w) + d * w - k * w * (1 - w)
        else: w = (d < s.d).astype(F); s.d = np.minimum(s.d, d)
        s.c += (np.array(col, F) - s.c) * w[..., None]; s.m = np.where(w > 0.5, mat, s.m).astype(np.uint8); return s
    def cut(s, d, k=0.0, col=None):
        d = -d
        if k > 0:
            w = np.clip(0.5 - 0.5 * (s.d - d) / k, 0, 1); s.d = s.d * (1 - w) + d * w + k * w * (1 - w)
        else: w = (d > s.d).astype(F); s.d = np.maximum(s.d, d)
        if col is not None: s.c += (np.array(col, F) - s.c) * np.clip(w * 1.3, 0, 1)[..., None]
        return s
    # shapes (each returns a distance on the grid)
    def ball(s, c, r):
        r = np.array([r] * 3 if np.isscalar(r) else r, F); q = np.sqrt(((s.X - c[0]) / r[0]) ** 2 + ((s.Y - c[1]) / r[1]) ** 2 + ((s.Z - c[2]) / r[2]) ** 2)
        g = np.sqrt(((s.X - c[0]) / r[0] ** 2) ** 2 + ((s.Y - c[1]) / r[1] ** 2) ** 2 + ((s.Z - c[2]) / r[2] ** 2) ** 2) + 1e-6
        return (q * (q - 1) / g).astype(F)
    def cap(s, a, b, r, r2=None):
        r2 = r if r2 is None else r2; a, b = np.array(a, F), np.array(b, F); v = b - a; L = float(v @ v) + 1e-9
        t = np.clip(((s.X - a[0]) * v[0] + (s.Y - a[1]) * v[1] + (s.Z - a[2]) * v[2]) / L, 0, 1)
        return (np.sqrt((s.X - a[0] - v[0] * t) ** 2 + (s.Y - a[1] - v[1] * t) ** 2 + (s.Z - a[2] - v[2] * t) ** 2) - (r + (r2 - r) * t)).astype(F)
    def box(s, c, half, q=0.0, ry=0.0, rx=0.0, rz=0.0):
        x, y, z = s.X - c[0], s.Y - c[1], s.Z - c[2]
        if ry: x, z = x * math.cos(ry) - z * math.sin(ry), x * math.sin(ry) + z * math.cos(ry)
        if rx: y, z = y * math.cos(rx) + z * math.sin(rx), -y * math.sin(rx) + z * math.cos(rx)
        if rz: x, y = x * math.cos(rz) + y * math.sin(rz), -x * math.sin(rz) + y * math.cos(rz)
        a, b, e = np.abs(x) - half[0] + q, np.abs(y) - half[1] + q, np.abs(z) - half[2] + q
        return (np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2 + np.maximum(e, 0) ** 2) + np.minimum(np.maximum(np.maximum(a, b), e), 0) - q).astype(F)
    def cyl(s, c, r, half, q=0.01, axis=1):
        p = [s.X - c[0], s.Y - c[1], s.Z - c[2]]; u = p.pop(axis); a = np.sqrt(p[0] ** 2 + p[1] ** 2) - r + q; b = np.abs(u) - half + q
        return (np.sqrt(np.maximum(a, 0) ** 2 + np.maximum(b, 0) ** 2) + np.minimum(np.maximum(a, b), 0) - q).astype(F)
    def ring(s, c, R, r, axis=1, sq=1.0):
        p = [s.X - c[0], s.Y - c[1], s.Z - c[2]]; u = p.pop(axis); return (np.sqrt((np.sqrt(p[0] ** 2 + (p[1] / sq) ** 2) - R) ** 2 + u ** 2) - r).astype(F)
    def path(s, pts, r0, r1, col=IV, k=0.0, mat=0):
        n = len(pts) - 1
        for i in range(n): s.add(s.cap(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n), col, k, mat)
        return s
    def at(s, f, P):                              # read a field at points (n, 3)
        q = np.clip((P - s.lo) / s.h, 0, np.array(s.n) - 1.001); i = q.astype(int); t = (q - i).astype(F); o = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    w = (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2]); v = f[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c]; o = o + (v * w[:, None] if v.ndim > 1 else v * w)
        return o

def nets(s):                                     # surface nets: a vertex in every cell the surface crosses
    d = s.d; I = (d < 0); nx, ny, nz = s.n; acc = np.zeros((nx - 1, ny - 1, nz - 1, 3), F); cnt = np.zeros((nx - 1, ny - 1, nz - 1), F)
    base = [np.arange(n - 1, dtype=F) for n in s.n]
    for ax in range(3):
        sl0, sl1 = [slice(None)] * 3, [slice(None)] * 3; sl0[ax] = slice(0, -1); sl1[ax] = slice(1, None); a, b = d[tuple(sl0)], d[tuple(sl1)]; cr = (a < 0) != (b < 0); t = np.where(cr, a / np.where(cr, a - b, 1), 0)
        o1, o2 = [i for i in range(3) if i != ax]
        for u in (0, 1):
            for v in (0, 1):
                q = [slice(None)] * 3; q[o1] = slice(u, s.n[o1] - 1 + u); q[o2] = slice(v, s.n[o2] - 1 + v); C = cr[tuple(q)].astype(F); T = t[tuple(q)]
                acc[..., ax] += T * C; acc[..., o1] += u * C; acc[..., o2] += v * C; cnt += C
    on = cnt > 0; idx = np.full(on.shape, -1, np.int64); idx[on] = np.arange(on.sum()); w = np.argwhere(on); V = (w + acc[on] / cnt[on][:, None]) * s.h + s.lo; Q = []
    for ax in range(3):
        o1, o2 = [(1, 2), (2, 0), (0, 1)][ax]; sl0, sl1 = [slice(1, -1)] * 3, [slice(1, -1)] * 3; sl0[ax] = slice(0, -1); sl1[ax] = slice(1, None)
        a, b = I[tuple(sl0)], I[tuple(sl1)]; p = np.argwhere(a != b); f = a[tuple(p.T)]; p = p + 1; p[:, ax] -= 1
        def cell(u, v): q = p.copy(); q[:, o1] -= u; q[:, o2] -= v; return idx[tuple(q.T)]
        quad = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1); quad[~f] = quad[~f][:, ::-1]; Q.append(quad)
    return V.astype(F), np.concatenate(Q)

OUT = {}                                         # name -> [(mat, pos, normal, colour, tri)]
def bake(name, s, tris, size=None, dirt=0.5, ground=0.0, noise=0.10, focus=None):
    V, Q = nets(s); me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], Q.tolist()); me.update(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    have = len(Q) * 2; bpy.context.view_layer.objects.active = ob
    if tris < have:
        if focus: g = ob.vertex_groups.new(name='w'); w = np.clip(focus(V), 0, 1); [g.add(np.nonzero(np.round(w * 8) == q)[0].tolist(), q / 8, 'REPLACE') for q in range(9)]
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / have; m.use_collapse_triangulate = True
        if focus: m.vertex_group = 'w'; m.vertex_group_factor = 6.0
    t = ob.modifiers.new('t', 'TRIANGULATE'); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    P = np.empty(len(ev.vertices) * 3, F); ev.vertices.foreach_get('co', P); P = P.reshape(-1, 3); T = np.empty(len(ev.polygons) * 3, np.int32); ev.loops.foreach_get('vertex_index', T); T = T.reshape(-1, 3)
    e = s.h * 0.9; G = np.stack([s.at(s.d, P + np.array(v, F) * e) - s.at(s.d, P - np.array(v, F) * e) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], 1); N = G / (np.linalg.norm(G, axis=1)[:, None] + 1e-9)
    size = size or max(s.n) * s.h; ao = np.ones(len(P), F)
    for q, w in ((0.02, 0.5), (0.05, 0.6), (0.12, 0.5)): ao *= 1 - w * np.clip(1 - s.at(s.d, P + N * size * q) / (size * q), 0, 1)
    C = s.at(s.c, P - N * s.h * 0.3); r = np.sin(P @ np.array([[37.1, 11.3], [23.7, 41.9], [17.9, 29.3]], F) / size); C = C * (1 + noise * (r[:, :1] * r[:, 1:]))
    hol = np.clip((1 - ao) * 1.25, 0, 1)[:, None]; C = C * (1 - hol * np.array([0.72, 0.80, 0.84], F) * (0.6 + dirt * 0.8))
    if ground: y = (P[:, 1] - P[:, 1].min()) / max(1e-6, np.ptp(P[:, 1])); C = C * (1 - ground * np.clip(1 - y * 3, 0, 1))[:, None]
    C = np.clip(C, 0.004, 1); cen = P[T].mean(1); i = np.clip(np.round((cen - s.lo) / s.h).astype(int), 0, np.array(s.n) - 1); fm = s.m[tuple(i.T)]
    parts = []
    for k in np.unique(fm):
        tk = T[fm == k]; u, inv = np.unique(tk, return_inverse=True); parts.append((int(k), P[u], N[u], C[u], inv.reshape(-1, 3).astype(np.uint16)))
    OUT[name] = parts; print('MODEL', name, 'grid', s.n, 'tris', len(T), 'verts', len(P), flush=True); bpy.data.objects.remove(ob)

# ---- the models ------------------------------------------------------------------------------------------------------
def teeth(s, y, z0, w, n, hh, col=(0.86, 0.78, 0.60), dep=0.10):
    for i in range(n):
        u = (i + 0.5) / n * 2 - 1; x = u * w; z = z0 - dep * u * u; q = 1 - 0.25 * abs(u); s.add(s.box((x, y, z), (w / n * 0.86, hh * q, 0.030), 0.012), col, 0.006)
def skull(jaw, h=0.0145, big=1.0):                # big: larger sockets, for the ones seen small
    s = Sdf((-0.44, -0.16 if jaw else -0.02, -0.60), (0.44, 1.03, 0.50), h)
    s.add(s.ball((0, 0.63, -0.09), (0.355, 0.345, 0.445))).add(s.box((0, 0.44, 0.17), (0.23, 0.17, 0.17), 0.12), IV, 0.10)
    for x in (-1, 1):
        s.add(s.cap((0.03 * x, 0.515, 0.36), (0.255 * x, 0.53, 0.24), 0.052, 0.045), IV, 0.05)               # brow
        s.add(s.ball((0.225 * x, 0.315, 0.235), (0.085, 0.062, 0.10)), IV, 0.05).add(s.cap((0.27 * x, 0.335, 0.18), (0.335 * x, 0.40, -0.10), 0.036), IV2, 0.03)      # cheek and arch
        s.add(s.ball((0.30 * x, 0.33, -0.17), (0.055, 0.11, 0.08)), IV2, 0.06)                                # behind the ear
    s.add(s.box((0, 0.205, 0.26), (0.135, 0.115, 0.115), 0.07), IV, 0.07)                                    # upper jaw
    for x in (-1, 1):
        s.cut(s.ball((0.46 * x, 0.53, 0.10), (0.125, 0.20, 0.20)), 0.08)                                        # temple
        s.cut(s.ball((0.132 * x, 0.415, 0.385), (0.102 * big, 0.098 * big, 0.21 * big)), 0.022, DARK)                             # eye
        s.cut(s.ball((0.034 * x, 0.285, 0.42), (0.036 * big, 0.072 * big, 0.13 * big)), 0.016, DARK)                              # nose
        s.cut(s.ball((0.21 * x, 0.19, 0.24), (0.06, 0.075, 0.09)), 0.04)
    s.cut(s.ball((0, 0.16, -0.02), (0.13, 0.12, 0.18)), 0.04, OLD); teeth(s, 0.082, 0.350, 0.125, 8, 0.045)
    if jaw:
        for x in (-1, 1): s.path([(0.285 * x, 0.30, 0.0), (0.262 * x, 0.075, 0.03), (0.17 * x, -0.055, 0.20), (0, -0.085, 0.315)], 0.045, 0.058, IV2, 0.03)
        s.add(s.box((0, -0.06, 0.29), (0.09, 0.05, 0.06), 0.04), IV2, 0.05); teeth(s, 0.0, 0.335, 0.115, 8, 0.036)
    return s
def femur():                                     # 1 m long, along y, standing on its knee
    s = Sdf((-0.17, -0.02, -0.13), (0.20, 1.03, 0.13), 0.0115)
    s.path([(0, 0.10, 0), (0.0, 0.35, 0.022), (0.0, 0.62, 0.022), (-0.012, 0.86, 0)], 0.052, 0.046, IV).add(s.cap((-0.01, 0.84, 0), (0.095, 0.945, 0), 0.044, 0.045), IV, 0.04)
    s.add(s.ball((0.115, 0.955, 0), 0.068), IV, 0.012).add(s.ball((-0.055, 0.915, 0), (0.058, 0.085, 0.058)), IV2, 0.04)
    s.add(s.ball((-0.068, 0.065, -0.01), (0.062, 0.068, 0.085)), IV, 0.035).add(s.ball((0.068, 0.065, -0.01), (0.062, 0.068, 0.085)), IV, 0.035).cut(s.ball((0, 0.045, 0.09), (0.035, 0.09, 0.07)), 0.03); return s
def longbone():                                  # 1 m, slimmer: arm, wing and finger bones
    s = Sdf((-0.11, -0.03, -0.11), (0.11, 1.03, 0.11), 0.011)
    s.path([(0, 0.06, 0), (0.012, 0.5, 0), (0, 0.94, 0)], 0.040, 0.036, IV).add(s.ball((0, 0.05, 0), (0.078, 0.062, 0.066)), IV2, 0.05).add(s.ball((0, 0.955, 0), (0.07, 0.056, 0.06)), IV2, 0.05).cut(s.ball((0, -0.02, 0), (0.03, 0.05, 0.12)), 0.03); return s
def vertebra():                                  # about 1 m across; the spine runs along z, spikes up
    s = Sdf((-0.56, -0.36, -0.28), (0.56, 0.86, 0.28), 0.0165)
    s.add(s.cyl((0, 0, 0), 0.27, 0.19, 0.06, 2)).cut(s.ring((0, 0, 0), 0.31, 0.07, 2), 0.05).add(s.cap((0, 0.25, 0), (0, 0.78, -0.16), 0.105, 0.05), IV2, 0.08)
    for x in (-1, 1): s.add(s.cap((0.18 * x, 0.14, 0), (0.50 * x, 0.26, -0.09), 0.095, 0.045), IV2, 0.07).add(s.cap((0.13 * x, 0.2, 0), (0.17 * x, 0.36, 0.17), 0.065, 0.05), IV, 0.05)
    return s.cut(s.cyl((0, 0.235, 0), 0.075, 0.5, 0.01, 2), 0.02, DARK)
def hand():                                      # a forearm reaching up out of a grave, 1.05 m
    s = Sdf((-0.23, -0.02, -0.17), (0.23, 1.06, 0.27), 0.0105)
    s.path([(-0.045, 0, 0), (-0.03, 0.3, 0.01), (-0.035, 0.6, 0)], 0.034, 0.03, IV).path([(0.045, 0, 0), (0.04, 0.3, -0.012), (0.035, 0.6, 0)], 0.03, 0.028, IV2).add(s.ball((0, 0.625, 0), (0.075, 0.045, 0.045)), OLD, 0.03)
    for i, x in enumerate((-0.075, -0.027, 0.022, 0.068)):
        L = (0.86, 1.0, 0.96, 0.8)[i]; k0 = (x * 0.8, 0.66, 0.0); k1 = (x * 1.35, 0.79 , 0.012); k2 = (x * 1.75, 0.79 + 0.105 * L, 0.055 * L); k3 = (x * 1.95, 0.79 + 0.165 * L, 0.125 * L); k4 = (x * 2.0, 0.79 + 0.17 * L, 0.19 * L)
        for a, b, r in ((k0, k1, 0.019), (k1, k2, 0.019), (k2, k3, 0.017), (k3, k4, 0.015)): s.add(s.cap(a, b, r, r * 0.8), IV, 0.008)
        for a, r in ((k1, 0.026), (k2, 0.024), (k3, 0.021)): s.add(s.ball(a, r), IV2, 0.012)
    for a, b, r in (((-0.05, 0.645, 0.01), (-0.14, 0.72, 0.055), 0.021), ((-0.14, 0.72, 0.055), (-0.175, 0.80, 0.11), 0.018), ((-0.175, 0.80, 0.11), (-0.165, 0.845, 0.165), 0.014)): s.add(s.cap(a, b, r, r * 0.8), IV, 0.01)
    return s
def torso():                                     # spine and ribs of one person, standing, 0.86 m: chest to +z
    s = Sdf((-0.30, -0.04, -0.20), (0.30, 0.90, 0.24), 0.0125)
    for i in range(12): y = 0.10 + i * 0.066; s.add(s.box((0, y, -0.11 + 0.03 * math.sin(i * 0.4)), (0.034, 0.024, 0.032), 0.012), IV2, 0.012)
    for i in range(7):
        y = 0.78 - i * 0.070; w = 0.135 + 0.075 * math.sin((i + 1.0) / 8 * math.pi) + 0.012 * i; d = 0.14 + 0.02 * i
        for x in (-1, 1): s.path([(0, y, -0.10), (x * w * 0.7, y - 0.005, -0.135), (x * w * 1.12, y - 0.045, -0.02), (x * w * 0.95, y - 0.085, 0.09), (x * 0.045, y - 0.075 + 0.012 * i, d)], 0.018, 0.015, IV, 0.006)
    s.add(s.box((0, 0.56, 0.145), (0.03, 0.17, 0.014), 0.012), IV, 0.02)
    for x in (-1, 1): s.add(s.cap((0.03 * x, 0.80, 0.10), (0.245 * x, 0.83, -0.03), 0.019), IV2, 0.012).add(s.ball((0.12 * x, 0.045, -0.04), (0.10, 0.085, 0.06)), IV, 0.03)
    return s.cut(s.ball((0, 0.05, 0.03), (0.07, 0.08, 0.07)), 0.03)
def dragon():                                    # the skull (snout to +z), about 2.9 long, jaw apart
    s = Sdf((-1.05, -0.36, -1.55), (1.05, 1.28, 1.72), 0.0295)
    s.add(s.ball((0, 0.36, -0.42), (0.52, 0.42, 0.62))).add(s.box((0, 0.24, 0.45), (0.33, 0.24, 0.72), 0.17), IV, 0.22).add(s.box((0, 0.14, 1.18), (0.27, 0.19, 0.32), 0.15), IV, 0.18).add(s.cap((0, 0.48, 0.05), (0, 0.34, 1.25), 0.10, 0.07), IV, 0.12)
    for x in (-1, 1):
        s.add(s.cap((0.16 * x, 0.62, 0.22), (0.50 * x, 0.66, -0.36), 0.105, 0.13), IV, 0.08)                                       # brow
        s.add(s.cap((0.36 * x, 0.10, 0.35), (0.62 * x, 0.06, -0.55), 0.10, 0.12), IV2, 0.10).add(s.cap((0.62 * x, 0.05, -0.55), (0.86 * x, -0.02, -0.95), 0.10, 0.02), IV2, 0.06)    # cheek and its spike
        s.path([(0.36 * x, 0.66, -0.55), (0.56 * x, 0.90, -0.86), (0.72 * x, 1.05, -1.14), (0.80 * x, 1.18, -1.48)], 0.17, 0.035, IV2, 0.08)      # horn
        s.path([(0.50 * x, 0.42, -0.70), (0.76 * x, 0.42, -0.98), (0.95 * x, 0.52, -1.22)], 0.10, 0.02, IV2, 0.06)
        s.add(s.cap((0.10 * x, 0.42, 1.18), (0.17 * x, 0.40, 1.36), 0.075, 0.07), IV, 0.06)
        s.cut(s.ball((0.40 * x, 0.40, 0.02), (0.20, 0.175, 0.25)), 0.05, DARK).cut(s.ball((0.13 * x, 0.36, 1.44), (0.075, 0.07, 0.13)), 0.03, DARK).cut(s.ball((0.40 * x, 0.30, 0.66), (0.14, 0.09, 0.30)), 0.05, OLD).cut(s.ball((0.56 * x, 0.32, -0.46), (0.13, 0.15, 0.17)), 0.05, OLD)
        for i in range(9): z = 1.40 - i * 0.165; q = 0.8 + 0.45 * math.sin(i * 2.1) ; w = 0.20 + 0.12 * min(1, i / 4) + 0.012 * i; s.add(s.cap((w * x, 0.02, z), (w * x * 1.04, -0.10 - 0.16 * q, z + 0.03), 0.055, 0.012), (0.88, 0.80, 0.62), 0.015)
    s.cut(s.ball((0, -0.10, 0.2), (0.24, 0.16, 1.0)), 0.06, DARK)
    for i in range(5): s.add(s.cap((0, 0.70 - 0.05 * i, -0.62 + i * 0.3), (0, 0.92 - 0.10 * i, -0.78 + i * 0.3), 0.07, 0.015), IV2, 0.05)
    return s
def djaw():
    s = Sdf((-0.75, -0.30, -0.80), (0.75, 0.42, 1.62), 0.0265)
    for x in (-1, 1):
        s.path([(0.60 * x, 0.22, -0.66), (0.54 * x, 0.0, -0.40), (0.38 * x, -0.06, 0.40), (0.20 * x, -0.05, 1.20), (0, -0.02, 1.42)], 0.12, 0.10, IV2, 0.06).add(s.cap((0.44 * x, -0.1, 0.0), (0.50 * x, -0.27, -0.18), 0.07, 0.015), IV2, 0.05)
        for i in range(8): z = 1.28 - i * 0.17; q = 0.7 + 0.45 * math.cos(i * 1.9); w = 0.17 + 0.030 * i; s.add(s.cap((w * x, 0.03, z), (w * x, 0.13 + 0.14 * q, z + 0.03), 0.048, 0.01), (0.88, 0.80, 0.62), 0.012)
    return s.add(s.box((0, -0.05, 1.22), (0.18, 0.06, 0.2), 0.05), IV2, 0.06)
def claw():                                      # a dragon's foot, 1.5 m, fingers to +z, palm down
    s = Sdf((-0.80, -0.03, -0.60), (0.80, 0.90, 1.12), 0.024); s.path([(0, 0.80, -0.50), (0, 0.42, -0.22), (0, 0.32, 0)], 0.13, 0.15, IV).add(s.ball((0, 0.30, 0.04), (0.26, 0.16, 0.20)), IV2, 0.08)
    for i, a in enumerate((-0.75, -0.25, 0.25, 0.75)):
        c, n = math.cos(a), math.sin(a); p = [(n * q, y, c * q) for q, y in ((0.12, 0.28), (0.46, 0.44), (0.74, 0.27))]; s.path(p, 0.085, 0.07, IV, 0.02).add(s.ball(p[1], 0.105), IV2, 0.03).add(s.ball(p[2], 0.09), IV2, 0.03).path([p[2], (n * 0.92, 0.22, c * 0.92), (n * 1.02, 0.02, c * 1.02)], 0.075, 0.012, OLD, 0.02)
    return s
def coffin(lid):                                 # 2 m tall, standing, 0.42 deep, open to +z (or only its lid)
    s = Sdf((-0.50, -0.02, -0.26), (0.50, 2.06, 0.30), 0.0185)
    def hexa(g, zc, hz): X, Y = np.abs(s.X), s.Y; w = np.where(Y < 1.45, 0.27 + (0.43 - 0.27) * Y / 1.45, 0.43 - (0.43 - 0.24) * (Y - 1.45) / 0.55); d = np.maximum((X - w - g) * 0.93, np.abs(Y - 1.0) - 1.0 - g); return np.maximum(d, np.abs(s.Z - zc) - hz).astype(F)
    if lid: s.add(hexa(-0.01, 0, 0.035), WOOD2, 0, 2); s.add(s.box((0, 1.40, 0.045), (0.035, 0.34, 0.022), 0.01), BRASS, 0, 3).add(s.box((0, 1.50, 0.045), (0.17, 0.035, 0.022), 0.01), BRASS, 0, 3)
    else: s.add(hexa(-0.01, 0, 0.22), WOOD, 0, 2).cut(hexa(-0.075, 0.10, 0.25), 0.01, (0.10, 0.045, 0.12))
    for y in (0.35, 1.0, 1.65): s.cut(s.box((0, y, 0.0), (0.6, 0.008, 0.4)), 0.012)
    return s
def sarcophagus():                               # 2.4 x 1.15 x 1.0, long along x, lid pushed askew
    s = Sdf((-1.36, -0.02, -0.74), (1.36, 1.10, 0.80), 0.0235)
    s.add(s.box((0, 0.10, 0), (1.26, 0.12, 0.64), 0.03), STONE, 0, 1).add(s.box((0, 0.44, 0), (1.14, 0.36, 0.52), 0.03), STONE2, 0.03, 1).add(s.box((0, 0.76, 0), (1.21, 0.055, 0.58), 0.03), STONE, 0.02, 1)
    for i in range(5):
        x = -0.86 + i * 0.43
        for z in (-1, 1): s.cut(s.box((x, 0.44, 0.56 * z), (0.15, 0.20, 0.085), 0.03), 0.02, (0.13, 0.11, 0.16)).add(s.ball((x, 0.45, 0.50 * z), (0.085, 0.105, 0.075)), IV, 0, 0).cut(s.ball((x - 0.033, 0.45, 0.59 * z), 0.027), 0, DARK).cut(s.ball((x + 0.033, 0.45, 0.59 * z), 0.027), 0, DARK)
    s.cut(s.box((0, 0.7, 0), (0.98, 0.30, 0.38), 0.05), 0.01, DARK)
    s.add(s.box((0.10, 0.88, 0.10), (1.20, 0.055, 0.56), 0.03, ry=0.16), STONE2, 0, 1).add(s.box((0.10, 0.95, 0.10), (0.95, 0.045, 0.36), 0.03, ry=0.16), STONE2, 0.05, 1); return s
def tomb():                                      # a headstone cut like a price tag, hole and all
    s = Sdf((-0.50, -0.05, -0.19), (0.50, 1.38, 0.19), 0.0165)
    d = np.maximum(s.box((0, 0.62, 0), (0.40, 0.72, 0.085), 0.02), (np.abs(s.X) * 0.72 + s.Y * 0.72 - 1.115)); s.add(d.astype(F), STONE2, 0, 1).add(s.box((0, 0.03, 0), (0.48, 0.09, 0.17), 0.03), STONE, 0.02, 1).cut(s.cyl((0, 1.16, 0), 0.062, 0.4, 0.01, 2), 0.02)
    for z in (-1, 1):
        for i, w in enumerate((0.22, 0.27, 0.18)): s.cut(s.box((0, 0.86 - i * 0.12, 0.10 * z), (w, 0.018, 0.035)), 0.015, (0.12, 0.10, 0.15))
        for i in range(9): s.cut(s.box((-0.21 + i * 0.052, 0.37, 0.10 * z), (0.008 + 0.009 * ((i * 7) % 3 == 0), 0.09, 0.03)), 0.008, (0.12, 0.10, 0.15))      # its bar code
    return s
def till(part):
    s = Sdf((-0.42, -0.02, -0.36), (0.42, 0.98, 0.46), 0.0145)
    if part == 'drawer': s.add(s.box((0, 0.10, 0.08), (0.29, 0.065, 0.24), 0.012), BRASS, 0, 3).cut(s.box((0, 0.15, 0.06), (0.25, 0.07, 0.19), 0.01), 0, DARK).add(s.ball((0, 0.10, 0.335), 0.028), IV, 0, 0); [s.add(s.ball((-0.18 + 0.12 * i, 0.09, 0.02 + 0.09 * j), (0.045, 0.03, 0.035)), (0.95, 0.66, 0.2), 0, 3) for i in range(4) for j in range(2)]; return s
    s.add(s.box((0, 0.03, 0), (0.39, 0.035, 0.34), 0.015), BRASS, 0, 3).add(s.box((0, 0.14, -0.02), (0.35, 0.10, 0.29), 0.02), WOOD2, 0, 2).cut(s.box((0, 0.105, 0.2), (0.30, 0.072, 0.30)), 0, DARK)
    prof = np.maximum(np.maximum(np.abs(s.X) - 0.33, (s.Z * 0.62 + (s.Y - 0.52) * 0.78 - 0.10)), np.maximum(-s.Z - 0.29, 0.22 - s.Y)); s.add(np.maximum(prof, s.Y - 0.66).astype(F), BRASS, 0.02, 3)
    for j in range(3):
        for i in range(6): s.add(s.cap((-0.225 + i * 0.09, 0.40 + 0.085 * j, 0.235 - 0.105 * j), (-0.225 + i * 0.09, 0.465 + 0.085 * j, 0.27 - 0.105 * j), 0.028, 0.034), IV, 0, 0)     # its keys are teeth
    s.add(s.box((0, 0.78, -0.20), (0.27, 0.13, 0.045), 0.03), BRASS, 0.02, 3).cut(s.box((0, 0.78, -0.13), (0.22, 0.085, 0.04), 0.01), 0, (0.03, 0.02, 0.05)).add(s.ball((0, 0.925, -0.20), (0.075, 0.05, 0.06)), BRASS, 0.01, 3)
    s.add(s.cap((0.36, 0.34, -0.05), (0.40, 0.40, 0.12), 0.02), BRASS, 0, 3).add(s.ball((0.40, 0.42, 0.15), 0.04), IV, 0, 0); return s
def shelf():                                     # 2.0 wide, 2.35 tall, 0.52 deep, back at z = 0: bone posts, worn boards
    s = Sdf((-1.12, -0.02, -0.06), (1.12, 2.50, 0.62), 0.0205); s.add(s.box((0, 1.16, 0.015), (0.98, 1.14, 0.03), 0.01), WOOD, 0, 2)
    for i in range(6): s.cut(s.box((-0.82 + i * 0.33, 1.16, 0.05), (0.010, 1.2, 0.02)), 0.01)
    for y in (0.12, 0.72, 1.30, 1.86): s.add(s.box((0, y, 0.27), (1.0, 0.034, 0.27), 0.012), WOOD2, 0, 2).add(s.box((0, y, 0.548), (0.97, 0.045, 0.014), 0.006), (0.55, 0.47, 0.30), 0, 3)
    for x in (-1, 1):
        for q, w in enumerate((0.0, 1.13)): s.add(s.cap((1.0 * x, 0.05 + w, 0.50), (1.0 * x, 1.10 + w, 0.50), 0.045), IV, 0, 0).add(s.ball((1.0 * x + 0.03, 0.06 + w, 0.50), 0.075), IV2, 0.03, 0).add(s.ball((1.0 * x - 0.03, 1.09 + w, 0.50), 0.075), IV, 0.03, 0)
    s.path([(-1.0, 2.24, 0.42), (-0.5, 2.40, 0.42), (0, 2.45, 0.42), (0.5, 2.40, 0.42), (1.0, 2.24, 0.42)], 0.05, 0.05, IV, 0.02, 0); return s
def cart():                                      # a trolley made of ribs: spine for a frame, knuckle wheels. 1.0 long, handle at -z
    s = Sdf((-0.42, -0.02, -0.72), (0.42, 1.12, 0.62), 0.0155)
    for i in range(9): z = -0.46 + i * 0.105; s.add(s.box((0, 0.36, z), (0.05, 0.042, 0.038), 0.02), IV2, 0.02)
    for i in range(8):
        z = -0.42 + i * 0.125; w = 0.29 - 0.008 * i
        for x in (-1, 1): s.path([(0.02 * x, 0.37, z), (w * 0.75 * x, 0.385, z), (w * x, 0.55, z + 0.01), (w * 1.12 * x, 0.88 - 0.02 * i, z + 0.03)], 0.024, 0.016, IV, 0.01)
    for x in (-1, 1): s.path([(0.335 * x, 0.87, -0.46), (0.30 * x, 0.73, 0.50)], 0.026, 0.024, IV2, 0.01).path([(0.31 * x, 0.62, -0.42), (0.265 * x, 0.55, 0.50)], 0.016, 0.016, IV2, 0.01).path([(0.33 * x, 0.86, -0.44), (0.32 * x, 0.99, -0.64)], 0.026, 0.026, IV, 0.01).path([(0.03 * x, 0.35, -0.42), (0.24 * x, 0.10, -0.42)], 0.026, 0.024, IV2, 0.01).path([(0.03 * x, 0.35, 0.36), (0.2 * x, 0.10, 0.36)], 0.026, 0.024, IV2, 0.01)
    s.add(s.cap((-0.33, 0.99, -0.64), (0.33, 0.99, -0.64), 0.034), OLD).path([(-0.30, 0.73, 0.50), (0, 0.76, 0.55), (0.30, 0.73, 0.50)], 0.024, 0.024, IV2, 0.01)
    for x, z in ((-0.25, -0.42), (0.25, -0.42), (-0.21, 0.36), (0.21, 0.36)): s.add(s.cyl((x, 0.075, z), 0.08, 0.03, 0.02, 0), IV2).cut(s.cyl((x, 0.075, z), 0.028, 0.1, 0.0, 0), 0.01)
    return s
def candles(n):
    s = Sdf((-0.30, -0.02, -0.26), (0.30, 0.56, 0.26), 0.0105); C = [(0, 0, 0.44, 0.055), (0.13, 0.05, 0.27, 0.05), (-0.13, 0.03, 0.33, 0.045), (0.03, -0.13, 0.20, 0.05), (-0.07, 0.15, 0.13, 0.055)][:n]
    for i, (x, z, h, r) in enumerate(C):
        s.add(s.cyl((x, h / 2, z), r, h / 2, 0.018), WAX, 0.02, 5).cut(s.ball((x, h + 0.02, z), (r * 0.72, 0.035, r * 0.72)), 0.012); s.add(s.ball((x, 0.0, z), (r * 2.0, 0.045, r * 2.0)), WAX, 0.05, 5)
        for j in range(4): a = j * 1.7 + i; L = 0.35 + 0.5 * abs(math.sin(j * 3.1 + i * 2)); s.add(s.cap((x + math.cos(a) * r * 0.95, h - 0.015, z + math.sin(a) * r * 0.95), (x + math.cos(a) * r * 1.08, h * (1 - L), z + math.sin(a) * r * 1.08), 0.010, 0.017), WAX, 0.012, 5)
        s.add(s.cap((x, h - 0.02, z), (x, h + 0.03, z), 0.006), DARK, 0, 5)
    return s
def onhead(u, v, r=0.0):                          # a point on the crown of a skull: u sideways, v from the back (-1) over the top to the brow (1.2), r metres off it
    a, b = u * 1.25, v * 1.15; x, y, z = math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b); return (x * (0.355 + r), 0.63 + y * (0.345 + r), -0.09 + z * (0.445 + r))
def titan():                                     # the great skull: it was hit once, on the left, and has been a candlestick since
    s = skull(True, 0.0098, 0.98); T = lambda x, y, z: (x, y, z); rnd = lambda i, k=0: (math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1.0
    for x in (-1, 1): s.cut(s.ball((0.138 * x, 0.415, 0.27), (0.098, 0.108, 0.22)), 0.02, (0.012, 0.008, 0.016)).cut(s.ball((0.25 * x, 0.19, 0.27), (0.075, 0.07, 0.11)), 0.04, OLD)      # deeper sockets
    def crack(pts, r, col=(0.045, 0.03, 0.03), k=0.008, j=0.012):
        q = []
        for i in range(len(pts) - 1):
            for t in range(4): f = t / 4; q.append([pts[i][m] + (pts[i + 1][m] - pts[i][m]) * f + (rnd(i * 4 + t, m + len(pts)) - 0.5) * j * 2 for m in range(3)])
        q.append(pts[-1])
        for i in range(len(q) - 1): f = i / len(q); s.cut(s.cap(q[i], q[i + 1], r * (1 - 0.6 * f), r * (1 - 0.6 * (f + 1 / len(q)))), k, col)
    crack([onhead(u / 8, 0.42 + 0.06 * abs(u / 8)) for u in range(-9, 10)], 0.0105, j=0.016)        # the seams a skull grows along
    crack([onhead(0.02, 0.42 - i * 0.12) for i in range(12)], 0.0105, j=0.016)
    crack([onhead(-0.62, 0.62), onhead(-0.50, 0.80), onhead(-0.36, 0.86), onhead(-0.30, 1.02), onhead(-0.14, 1.06), onhead(-0.10, 1.20)], 0.017); crack([onhead(-0.50, 0.80), onhead(-0.44, 0.98), onhead(-0.50, 1.10)], 0.012); crack([onhead(-0.62, 0.40), onhead(-0.42, 0.30), onhead(-0.34, 0.12), onhead(-0.14, 0.05)], 0.014)
    for i, (u, v, q) in enumerate(((-0.70, 0.52, 0.085), (-0.62, 0.66, 0.06), (-0.80, 0.34, 0.07), (-0.58, 0.46, 0.05))): c = onhead(u, v, -0.01); s.cut(s.box(c, (q, q * 0.8, q), 0.004, ry=0.6 + i, rx=0.5 * i, rz=0.9 * i), 0.006, (0.02, 0.013, 0.022))      # and the hole
    for i, (x, hh) in enumerate(((-0.055, 0.5), (0.088, 0.75), (0.022, 0.3))): s.cut(s.box((x, 0.05 - 0.02 * i, 0.36), (0.016, 0.055 * hh, 0.05), 0.004, rz=0.5 - 0.6 * i), 0.003, DARK)      # teeth it has lost corners of
    for i in range(26):                                                                                     # pits and nicks
        c = onhead(-1 + 2 * rnd(i, 5), -0.2 + 1.35 * rnd(i, 6), 0.004); s.cut(s.ball(c, 0.007 + 0.011 * rnd(i, 7)), 0.008, OLD)
    n = np.sin(s.X * 23 + 2.1 * np.sin(s.Z * 17)) * np.sin(s.Y * 19 + 1.7 * np.sin(s.X * 13)) * 0.5 + 0.5; low = np.clip((0.36 - s.Y) * 2.4, 0, 1); streak = np.clip(np.sin(s.X * 95 + 3 * np.sin(s.Y * 9)) * 1.6 - 0.5, 0, 1) * np.clip((0.44 - s.Y) * 5, 0, 1) * np.clip((s.Y - 0.02) * 9, 0, 1)
    k = np.clip(n * 0.26 + low * 0.42 + streak * 0.45, 0, 0.72)[..., None]; s.c += (np.array((0.30, 0.215, 0.135), F) - s.c) * k                                      # old ivory, dirt from below, what ran out of the sockets
    for (u, v, r, runs) in ((-0.16, 0.30, 0.085, ((-0.20, 1.02), (-0.06, 0.86))), (0.14, 0.44, 0.095, ((0.12, 1.16), (0.25, 0.95), (0.40, 0.75))), (0.42, 0.28, 0.07, ((0.50, 0.86), (0.60, 0.60))), (-0.02, 0.08, 0.08, ((-0.30, 0.16),)), (0.24, 0.04, 0.07, ((0.55, 0.10),))):
        c = onhead(u, v, 0.0); s.add(s.ball(c, (r, 0.026, r)), WAX, 0.022, 5)
        for j, (a, b) in enumerate(runs):
            q = [onhead(u + (a - u) * t / 7 + 0.018 * math.sin(t * 1.9 + j), v + (b - v) * t / 7, 0.006) for t in range(8)]
            for t in range(7): s.add(s.cap(q[t], q[t + 1], 0.020 - 0.0012 * t, 0.019 - 0.0012 * t), WAX, 0.012, 5)
            s.add(s.ball(q[-1], 0.021), WAX, 0.012, 5)
    return s
def fist():                                      # an arm through the floor, metres: wrist at 2.7, fingers closing over what stands in front of its palm (+z)
    s = Sdf((-1.75, -0.7, -1.15), (1.85, 5.45, 2.45), 0.037); g = (0.60, 0.50, 0.37); rnd = lambda i, k=0: (math.sin(i * 91.7 + k * 47.3) * 43758.5453) % 1.0
    s.path([(-0.42, -0.7, -0.62), (-0.40, 0.7, -0.52), (-0.30, 1.8, -0.30), (-0.27, 2.45, -0.14)], 0.27, 0.235, IV, 0.05).add(s.ball((-0.27, 2.48, -0.12), (0.36, 0.26, 0.30)), IV2, 0.10)
    s.path([(0.46, -0.7, -0.68), (0.50, 0.7, -0.60), (0.40, 1.8, -0.38), (0.32, 2.42, -0.18)], 0.225, 0.185, IV2, 0.05).add(s.ball((0.33, 2.44, -0.16), (0.27, 0.22, 0.25)), IV, 0.10)
    for i, (x, y, z, r) in enumerate(((-0.46, 2.80, 0.0, 0.21), (-0.16, 2.86, -0.04, 0.23), (0.16, 2.84, -0.05, 0.22), (0.44, 2.76, 0.0, 0.20), (-0.36, 3.10, 0.02, 0.19), (-0.06, 3.15, -0.02, 0.20), (0.25, 3.12, -0.01, 0.19), (0.52, 3.02, 0.04, 0.17))): s.add(s.ball((x, y, z), (r * 1.05, r * 0.86, r)), IV2 if i % 2 else IV, 0.03)
    def ray(P, r, cap=OLD):                       # one finger: shafts with thick ends, a claw at the tip
        for j in range(len(P) - 1):
            a, b = np.array(P[j]), np.array(P[j + 1]); q = r * (1 - 0.11 * j); m = (a + b) / 2
            if j == len(P) - 2: s.add(s.cap(P[j], P[j + 1], q * 0.92, q * 0.34), cap, 0.03)
            else: s.add(s.cap(P[j], tuple(m), q * 0.95, q * 0.70), IV, 0.03).add(s.cap(tuple(m), P[j + 1], q * 0.70, q * 0.95), IV, 0.03)
            s.add(s.ball(P[j], q * 1.30), IV2, 0.05).cut(s.ball((P[j][0], P[j][1] + 0.0, P[j][2] - q * 1.5), q * 0.55), 0.05)
    ray([(-0.44, 3.25, 0.02), (-0.80, 4.02, 0.02), (-0.92, 4.62, 0.62), (-0.90, 4.42, 1.42), (-0.80, 3.62, 1.80)], 0.185)
    ray([(-0.14, 3.32, -0.02), (-0.28, 4.22, 0.0), (-0.34, 4.98, 0.62), (-0.36, 4.82, 1.58), (-0.32, 3.86, 2.04)], 0.195)
    ray([(0.16, 3.30, -0.02), (0.26, 4.18, 0.0), (0.27, 4.94, 0.60), (0.24, 4.82, 1.54), (0.20, 3.90, 2.02)], 0.19)
    ray([(0.44, 3.18, 0.02), (0.76, 3.92, 0.02), (0.86, 4.50, 0.58), (0.82, 4.36, 1.34), (0.74, 3.62, 1.76)], 0.165)
    ray([(0.60, 2.98, 0.12), (1.18, 3.20, 0.46), (1.38, 3.42, 1.10), (1.02, 3.44, 1.72)], 0.20)
    for i in range(16): y = 0.2 + 2.0 * rnd(i, 1); x = -0.36 if i % 2 else 0.46; s.cut(s.ball((x + (rnd(i, 2) - 0.5) * 0.5, y, -0.25 + 0.12 * rnd(i, 3) + (0.1 * y - 0.1)), 0.035 + 0.05 * rnd(i, 4)), 0.03, OLD)
    for a, b in (((-0.62, 1.55, -0.18), (-0.22, 1.95, 0.0)), ((0.28, 1.0, -0.36), (0.66, 1.28, -0.40)), ((-0.45, 0.6, -0.26), (-0.28, 1.35, -0.12))): s.cut(s.cap(a, b, 0.022, 0.008), 0.012, DARK)
    n = (np.sin(s.X * 7 + 2 * np.sin(s.Y * 5)) * np.sin(s.Y * 6 + s.Z * 5) * 0.5 + 0.5); low = np.clip((1.3 - s.Y) * 0.7, 0, 1); s.c += (np.array((0.27, 0.19, 0.12), F) - s.c) * np.clip(n * 0.22 + low * 0.6, 0, 0.75)[..., None]; return s
def ghand():                                     # the great skull's hand, flat on the floor and pushing: metres, wrist at -z, a right one
    s = Sdf((-1.12, -0.06, -1.10), (1.16, 1.02, 1.55), 0.0255)
    s.path([(-0.20, 0.25, -1.1), (-0.17, 0.52, -0.62), (-0.14, 0.62, -0.32)], 0.15, 0.17, IV, 0.04).path([(0.22, 0.20, -1.1), (0.21, 0.47, -0.62), (0.18, 0.58, -0.32)], 0.125, 0.14, IV2, 0.04)
    for i, (x, y, z, r) in enumerate(((-0.30, 0.60, -0.16, 0.155), (-0.06, 0.66, -0.14, 0.165), (0.18, 0.62, -0.14, 0.155), (-0.24, 0.58, 0.06, 0.14), (0.02, 0.63, 0.08, 0.15), (0.26, 0.56, 0.05, 0.135))): s.add(s.ball((x, y, z), (r * 1.05, r * 0.85, r)), IV2 if i % 2 else IV, 0.025)
    def ray(P, r):
        for j in range(len(P) - 1):
            a, b = np.array(P[j]), np.array(P[j + 1]); q = r * (1 - 0.10 * j); m = tuple((a + b) / 2)
            if j == len(P) - 2: s.add(s.cap(P[j], P[j + 1], q * 0.92, q * 0.30), OLD, 0.02)
            else: s.add(s.cap(P[j], m, q * 0.95, q * 0.68), IV, 0.02).add(s.cap(m, P[j + 1], q * 0.68, q * 0.95), IV, 0.02)
            s.add(s.ball(P[j], q * 1.28), IV2, 0.035)
    ray([(-0.28, 0.58, 0.12), (-0.52, 0.66, 0.52), (-0.74, 0.62, 0.92), (-0.84, 0.32, 1.12), (-0.88, 0.03, 1.22)], 0.115)
    ray([(-0.08, 0.63, 0.14), (-0.17, 0.76, 0.62), (-0.25, 0.72, 1.10), (-0.28, 0.36, 1.34), (-0.29, 0.03, 1.44)], 0.125)
    ray([(0.12, 0.62, 0.14), (0.20, 0.74, 0.60), (0.26, 0.70, 1.05), (0.29, 0.35, 1.28), (0.31, 0.03, 1.38)], 0.12)
    ray([(0.28, 0.54, 0.10), (0.50, 0.60, 0.48), (0.70, 0.54, 0.82), (0.79, 0.28, 1.0), (0.83, 0.03, 1.08)], 0.105)
    ray([(-0.36, 0.52, -0.10), (-0.72, 0.42, 0.08), (-0.96, 0.26, 0.34), (-1.02, 0.04, 0.52)], 0.125)
    n = (np.sin(s.X * 13 + 2 * np.sin(s.Z * 9)) * np.sin(s.Z * 11 + s.Y * 9) * 0.5 + 0.5); low = np.clip((0.40 - s.Y) * 2.0, 0, 1); s.c += (np.array((0.28, 0.20, 0.13), F) - s.c) * np.clip(n * 0.22 + low * 0.5, 0, 0.7)[..., None]; return s
def pelvis():
    s = Sdf((-0.42, -0.02, -0.24), (0.42, 0.52, 0.24), 0.0135)
    for x in (-1, 1): s.add(s.ball((0.21 * x, 0.33, -0.02), (0.19, 0.17, 0.07)), IV, 0.03).add(s.ball((0.16 * x, 0.12, 0.05), (0.09, 0.10, 0.08)), IV2, 0.08)
    s.add(s.ball((0, 0.30, -0.10), (0.10, 0.17, 0.07)), IV2, 0.05).add(s.cap((-0.14, 0.09, 0.09), (0.14, 0.09, 0.09), 0.045), IV, 0.04)
    for x in (-1, 1): s.cut(s.ball((0.125 * x, 0.09, 0.09), (0.05, 0.045, 0.12)), 0.02, DARK)
    return s

FACE = lambda V: 0.12 + 0.88 * np.clip((0.10 - V[:, 2]) * 4, 0, 1) + 0.6 * np.clip((V[:, 1] - 0.62) * 6, 0, 1)      # spend the triangles on the face
MODELS = {
    'skull': lambda: bake('skull', skull(False, 0.0145, 1.12), 900, 1.0, ground=0.15, focus=FACE), 'skull_lo': lambda: bake('skull_lo', skull(False, 0.018, 1.2), 420, 1.0, ground=0.15, focus=FACE), 'skull_jaw': lambda: bake('skull_jaw', skull(True, 0.0145, 1.08), 1500, 1.1, ground=0.1, focus=FACE), 'titan': lambda: bake('titan', titan(), 9000, 1.1, 0.8, ground=0.2), 'fist': lambda: bake('fist', fist(), 6500, 1.6, 0.8), 'ghand': lambda: bake('ghand', ghand(), 3000, 1.2, 0.8),
    'skull_xs': lambda: bake('skull_xs', skull(False, 0.020, 1.25), 170, 1.0, ground=0.15, focus=FACE), 'jaw_lo': lambda: bake('jaw_lo', skull(True, 0.018, 1.2), 560, 1.1, ground=0.1, focus=FACE), 'torso_xs': lambda: bake('torso_xs', torso(), 760, 0.7), 'femur_xs': lambda: bake('femur_xs', femur(), 72, 0.5), 'longbone_xs': lambda: bake('longbone_xs', longbone(), 52, 0.5), 'candle_xs': lambda: bake('candle_xs', candles(1), 80, 0.5, 0.2),      # (the same again for what is small, far or many)
    'femur': lambda: bake('femur', femur(), 220, 0.5), 'longbone': lambda: bake('longbone', longbone(), 170, 0.5), 'vertebra': lambda: bake('vertebra', vertebra(), 620, 1.1), 'hand': lambda: bake('hand', hand(), 900, 0.6), 'torso': lambda: bake('torso', torso(), 2300, 0.7), 'pelvis': lambda: bake('pelvis', pelvis(), 420, 0.7),
    'dragon': lambda: bake('dragon', dragon(), 7000, 2.6), 'djaw': lambda: bake('djaw', djaw(), 2600, 2.4), 'claw': lambda: bake('claw', claw(), 1500, 1.6), 'coffin': lambda: bake('coffin', coffin(False), 700, 1.0, ground=0.4), 'coffin_lid': lambda: bake('coffin_lid', coffin(True), 420, 1.0),
    'sarcophagus': lambda: bake('sarcophagus', sarcophagus(), 3200, 1.6, ground=0.5), 'tomb': lambda: bake('tomb', tomb(), 900, 1.0, ground=0.5), 'till': lambda: bake('till', till('body'), 2200, 0.8), 'till_drawer': lambda: bake('till_drawer', till('drawer'), 420, 0.8),
    'shelf': lambda: bake('shelf', shelf(), 1500, 1.4, ground=0.3), 'cart': lambda: bake('cart', cart(), 2400, 0.8), 'candles': lambda: bake('candles', candles(5), 900, 0.5, 0.2), 'candle': lambda: bake('candle', candles(1), 240, 0.5, 0.2),
}
def write(path):
    J = {'asset': {'version': '2.0', 'generator': 'tools/art/dungeons/bone_pantry.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [{'name': 'srfw_' + m, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.85}} for m in MATS], 'accessors': [], 'bufferViews': [], 'buffers': []}; B = bytearray()
    def view(b, target, stride=None):
        while len(B) % 4: B.append(0)
        v = {'buffer': 0, 'byteOffset': len(B), 'byteLength': len(b), 'target': target}; B.extend(b)
        if stride: v['byteStride'] = stride
        J['bufferViews'].append(v); return len(J['bufferViews']) - 1
    def acc(v, ct, n, ty, **k): J['accessors'].append({'bufferView': v, 'componentType': ct, 'count': n, 'type': ty, **k}); return len(J['accessors']) - 1
    for name, parts in OUT.items():
        pr = []
        for k, P, N, C, T in parts:
            p = acc(view(P.astype('<f4').tobytes(), 34962), 5126, len(P), 'VEC3', min=P.min(0).tolist(), max=P.max(0).tolist()); n4 = np.zeros((len(P), 4), np.int8); n4[:, :3] = np.round(N * 127); c4 = np.full((len(P), 4), 255, np.uint8); c4[:, :3] = np.round(C * 255)
            pr.append({'attributes': {'POSITION': p, 'NORMAL': acc(view(n4.tobytes(), 34962, 4), 5120, len(P), 'VEC3', normalized=True), 'COLOR_0': acc(view(c4.tobytes(), 34962), 5121, len(P), 'VEC4', normalized=True)}, 'indices': acc(view(T.astype('<u2').tobytes(), 34963), 5123, T.size, 'SCALAR'), 'material': k})
        J['meshes'].append({'name': name, 'primitives': pr}); J['nodes'].append({'name': name, 'mesh': len(J['meshes']) - 1}); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1)
    while len(B) % 4: B.append(0)
    J['buffers'] = [{'byteLength': len(B)}]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(B)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(B), b'BIN\0') + bytes(B)); print('WROTE', path, os.path.getsize(path), 'tris', sum(len(p[4]) for q in OUT.values() for p in q), flush=True)

if A[0] == 'models':
    for k in (A[2].split(',') if len(A) > 2 else MODELS): MODELS[k]()
    write(A[1])
if A[0] == 'tiles': exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bone_pantry_tiles.py')).read(), 'tiles', 'exec'))
