"""grandma and mailman.   blender --background --factory-startup --python tools/art/char-a.py -- grandma mailman
Tailoring that base_body.py has no words for: long coats that follow the thighs, stitched colour patterns (a colour per
face, so the edges are crisp), rolled collars, hands with fingers. Coordinates as in rig.py: Y up, facing +Z, left = +X."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, rig, base_body as bb
from rig import smooth, skin
from base_body import rgb, curve, lerp, TAU, wobble

# ------------------------------------------------------------------ cloth
def faces(ob, cols, pat):
    """Give single faces of a loft their own material and colour. pat(row, col) -> None or (material, colour).
    A third item '/' or '\\' cuts the quad on that diagonal and colours only its lower half ('/^', '\\^': only its upper half).
    Faces of one colour get corners of their own; the shading normals stay those of the smooth surface."""
    me = ob.data; n = len(me.vertices); P = rig.verts_of(ob); nn = np.array([rig.to_game(np.array(v.normal)) for v in me.vertices])
    col = np.empty(n * 4, np.float32); me.color_attributes['Col'].data.foreach_get('color', col); col = col.reshape(n, 4)[:, :3]
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    base = me.materials[0].name; slots = [base]; key, V, C, N, F, M = {}, [], [], [], [], []
    UV = []
    for i, f in enumerate(me.polygons):
        r, s = i // cols, i % cols; q = pat(r, s); vs = list(f.vertices); uvs = {v: uv[l] for v, l in zip(vs, f.loop_indices)}; bits = [(vs, q)]
        if q and len(q) == 3 and len(vs) == 4:
            a, b = r * cols + s, r * cols + (s + 1) % cols; drop = (a + cols, b) if q[2][0] == '/' else (b + cols, a)
            low, high = [v for v in vs if v != drop[0]], [v for v in vs if v != drop[1]]; hi = q[2].endswith('^'); bits = [(low, None if hi else q), (high, q if hi else None)]
        for vv, q in bits:
            m, c = q[:2] if q else (base, None); c = tuple(rgb(c)) if c is not None else None
            if m not in slots: slots.append(m)
            ff = []
            for v in vv:
                k = (v, c)
                if k not in key: key[k] = len(V); V.append(P[v]); C.append(col[v] if c is None else np.array(c)); N.append(nn[v])
                ff.append(key[k]); UV.append(uvs[v])
            F.append(ff); M.append(slots.index(m))
    name = ob.name; bpy.data.objects.remove(ob); o = rig.mesh(name, V, F, base, np.array(C), np.array(UV))
    for s in slots[1:]: o.data.materials.append(rig.material(s))
    o.data.polygons.foreach_set('material_index', M); o.data.normals_split_custom_set_from_vertices([tuple(v) for v in rig.to_blender(np.array(N))]); return o

def coat_skin(ob, follow=.86, mid=.10, top=.92, low=.60):
    """Weights for a coat longer than the hips: the skirt goes with the thighs, softly shared across the middle."""
    P = rig.verts_of(ob); W = rig.weights(P, 'torso', 0); y, x = P[:, 1], P[:, 0]
    th = smooth(top, low, y) * follow * W['hips']; L = smooth(-mid, mid, x); W['hips'] = W['hips'] - th; W['thigh.L'] = th * L; W['thigh.R'] = th * (1 - L); return rig.set_weights(ob, W)

def body(name, rows, rx, front, back, mat, color, segs=40, fold=None, power=2.35, lining=None, pat=None, z0=-.004, **kw):
    """Coat body. rows: heights, bottom to top; rx/front/back: curves [(y, half width)], [(y, depth)]. fold(y, th)->metres outwards.
    lining: height to which the inside of the skirt is closed. Angle 0 is +X, a quarter turn is the front."""
    th = np.arange(segs) / segs * TAU; c, s = np.cos(th), np.sin(th); k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power); R = []
    def ring(y, grow=0.):
        f = 0 if fold is None else fold(y, th); d = np.where(s > 0, curve(front, y), curve(back, y)); return np.stack([(curve(rx, y) * k + f + grow) * c, np.full(segs, y), (d * k + f + grow) * s + z0], 1)
    if lining: R += [ring(lining, -.05), ring(rows[0] + .02, -.022)]
    R += [ring(y) for y in rows]; o = bb.loft(name, np.array(R), mat, color, cap=(bool(lining), False))
    if pat: o = faces(o, segs, lambda r, q: pat(r - (2 if lining else 0), q))
    return coat_skin(o, **kw)

def stiff(ob, how=coat_skin):
    """One set of weights for the whole piece, taken at its middle: buttons must not stretch with the cloth."""
    P = rig.verts_of(ob); c = rig.mesh('probe', [P.mean(0)] * 3, [(0, 1, 2)]); how(c); W = {g.name: 0. for g in c.vertex_groups}
    for g in c.data.vertices[0].groups: W[c.vertex_groups[g.group].name] = g.weight
    bpy.data.objects.remove(c); return rig.set_weights(ob, {b: np.full(len(P), w) for b, w in W.items() if w > 0})

def cling(ob, to, free=None):
    """Weights copied from the cloth right below, so that whatever is sewn on never lifts off. free(P) -> share that follows the hips instead."""
    from mathutils import Vector
    P = rig.verts_of(ob); src = [{to.vertex_groups[g.group].name: g.weight for g in v.groups} for v in to.data.vertices]; W = {}; keep = 1 - (free(P) if free else np.zeros(len(P)))
    for i, p in enumerate(P):
        ok, loc, _, fi = to.closest_point_on_mesh(Vector(rig.to_blender(p))); vs = to.data.polygons[fi].vertices; d = np.array([1 / ((to.data.vertices[v].co - loc).length + 1e-4) for v in vs]); d /= d.sum()
        for v, k in zip(vs, d):
            for b, w in src[v].items(): W.setdefault(b, np.zeros(len(P)))[i] += w * k * keep[i]
        W.setdefault('hips', np.zeros(len(P)))[i] += 1 - keep[i]
    return rig.set_weights(ob, W)

def sleeve_pair(xs, rad, mat, color, segs=18, fold=None, pat=None, sag=.02):
    """Both sleeves. rad: [(|x|, radius)]. fold(x, th)-> metres; angle 0 = front (+Z) .. a quarter turn = up."""
    out = []; xs = np.asarray(xs, float); r = curve(rad, xs); y = 1.33 - .024 * smooth(.27, .09, xs); th = np.arange(segs) / segs * TAU
    for sd, k in (('L', 1), ('R', -1)):
        R = []
        for i, x in enumerate(xs):
            q = r[i] + (0 if fold is None else fold(x, th)); up = np.sin(th); fl = lerp(.66, 1, smooth(.13, .33, x)); h = np.where(up > 0, up * fl, up * (1 + sag * 6 * smooth(.3, .5, x) * smooth(.68, .6, x)))
            R.append(np.stack([np.full(segs, x * k), y[i] + q * h, q * np.cos(th) * .97], 1))
        o = bb.loft('sleeve.' + sd, np.array(R), mat, color)
        if pat: o = faces(o, segs, pat)
        out.append(skin(o, 'arm'))
    return out

def sweep(name, path, normal, ru, rv, segs, mat, color, power=2.3, cap=(True, True), closed=False):
    """A band along a path that lies on something: `normal` (one per point) is the way its flat side looks."""
    p = np.asarray(path, float); n = len(p); T = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.asarray(normal, float); N = N - (N * T).sum(1, keepdims=True) * T; N /= np.linalg.norm(N, axis=1, keepdims=True); A = np.cross(T, N)
    ru, rv = np.broadcast_to(ru, n), np.broadcast_to(rv, n); th = np.arange(segs) / segs * TAU; c, s = np.cos(th), np.sin(th); k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
    R = p[:, None] + A[:, None] * (ru[:, None] * c * k)[..., None] + N[:, None] * (rv[:, None] * s * k)[..., None]
    if closed: R = np.concatenate([R, R[:1]])
    o = bb.loft(name, R, mat, color, cap=(False, False) if closed else cap); C = np.concatenate([p, p[:1]]) if closed else p; s_ = 0.
    for i, f in enumerate(o.data.polygons):                                 # loft guesses by centre; a bent band needs its own ring's centre
        if i >= segs * (len(R) - 1): break
        r = i // segs; s_ += float(rig.to_game(np.array(f.normal)) @ (rig.to_game(np.array(f.center)) - (C[r] + C[r + 1]) / 2))
    if s_ < 0: o.data.flip_normals()
    return o

def on(ob, x, y, front=True, off=0.): return bb.on_surface(ob, x, y, front, off)

def disc(name, at, n, r, h, mat, color, segs=10, dish=.35):
    """A button: rounded edge, dished middle. Looks along n."""
    n = np.asarray(n, float); n = n / np.linalg.norm(n); u = np.cross((0, 1., 0), n); u /= np.linalg.norm(u); w = np.cross(n, u); a = np.arange(segs) / segs * TAU; R = []
    for q, z in ((1.02, 0), (1.0, .6), (.76, 1.), (.02, 1. - dish)): R.append(np.asarray(at) + r * q * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w) + n * h * z)
    o = bb.loft(name, np.array(R), mat, color, cap=(False, False))
    if rig.to_game(np.array(o.data.polygons[segs * 2 + 1].normal)) @ n < 0: o.data.flip_normals()
    return o

# ------------------------------------------------------------------ hands with fingers, half closed round a snowball
FINGERS = (( .0300, .755, 1.00, .98), ( .0098, .760, 1.08, 1.0), (-.0105, .757, 1.02, 1.0), (-.0295, .748, .84, .90))   # z, knuckle x, length, thickness
def hands(palm_mat, palm, finger_mat, finger, r=.0138, bare=0., size=1., segs=6):
    """bare: share of each finger, from the tip, that shows `finger`; the rest wears the palm's cloth (fingerless mitts)."""
    out = []; pc, fc = rgb(palm), rgb(finger)
    for sd, k in (('L', 1), ('R', -1)):
        t = np.array([.665, .698, .728, .757, .772]); w = np.array([.031, .037, .047, .047, .036]) * size; h = np.array([.026, .027, .030, .025, .013]) * size; path = np.stack([t * k, 1.33 - .004 * smooth(.70, .77, t), .001 + 0 * t], 1)
        out.append(skin(bb.tube('palm.' + sd, path, w, h, 10, palm_mat, lambda P: pc * (1 - .16 * smooth(1.33, 1.305, P[:, 1]))[:, None], (0, 1, 0), 2.5, cap=(False, True)), 'hand.' + sd))
        for j, (z, x0, L, fat) in enumerate(FINGERS):
            q = np.array([(-.012, .0), (.016, .001), (.036, -.008), (.050, -.026), (.0545, -.041), (.0545, -.0445)]) * L; p = np.stack([(x0 + q[:, 0]) * k, 1.327 + q[:, 1], z * size * (1 + 6 * q[:, 0] * .35)], 1); rr = r * fat * np.array([1.0, 1.10, 1.0, 1.0, .74, .12])
            o = bb.tube('finger.' + sd, p, rr, rr * .96, segs, finger_mat if bare >= 1 else palm_mat, pc if bare < 1 else fc, (0, 1, 0), cap=(False, True))
            if 0 < bare < 1: cut = round(5 * (1 - bare)); o = faces(o, segs, lambda a, b: (finger_mat, finger) if a >= cut else None)
            out.append(skin(o, 'hand.' + sd))
        q = np.array([(.692, -.004, .022), (.712, -.010, .047), (.737, -.018, .063), (.758, -.0265, .069), (.763, -.0285, .0695)]); p = np.stack([q[:, 0] * k, 1.33 + q[:, 1], q[:, 2]], 1); rr = r * np.array([1.25, 1.34, 1.18, .88, .14])
        o = bb.tube('thumb.' + sd, p, rr, rr * .95, segs, finger_mat if bare >= 1 else palm_mat, pc if bare < 1 else fc, (0, 1, 0), cap=(False, True))
        if 0 < bare < 1: o = faces(o, segs, lambda a, b: (finger_mat, finger) if a >= 1 else None)
        out.append(skin(o, 'hand.' + sd))
    return out

def ring_cuff(xs, rs, mat, color, segs=16, pat=None, how=None):
    """A turned-back cuff round each wrist: radii rs at |x| xs."""
    out = []; th = np.arange(segs) / segs * TAU
    for sd, k in (('L', 1), ('R', -1)):
        R = np.array([np.stack([np.full(segs, x * k), 1.33 + r * np.sin(th), r * np.cos(th)], 1) for x, r in zip(xs, rs)]); o = bb.loft('cuff.' + sd, R, mat, color)
        if pat: o = faces(o, segs, pat)
        out.append(skin(o, how + '.' + sd if how else 'arm'))
    return out

# ------------------------------------------------------------------ grandma
T2 = ('team2_knit', None)
def creases(H, lines, dark=.62, w=.0016):
    """Lines a face has earned: thin darker strips on the skin."""
    out = []
    for pts in lines:
        for k in (1, -1): q = np.array(pts, float); u = np.linspace(0, 1, len(q)); out += bb.decal('crease', H, lambda t, k=k, q=q, u=u: (k * float(curve(list(zip(u, q[:, 0])), t)), float(curve(list(zip(u, q[:, 1])), t))), lambda t: w * math.sin(math.pi * (.08 + .84 * t)), 'srf_skin', rgb(H.skin) * np.array([dark, dark * .74, dark * .68]), 5, .0009, m=1)
    return out

def grandma():
    rig.reset(); P = []
    H = bb.Head(skin='#e6b091', width=1.10, height=1.05, depth=1.03, jaw=1.20, chin=1.45, cheeks=1.25, nose=1.18, nose_len=1.12, nose_up=-.004, brow=1.5, eye=.96, eye_gap=1.02, age=1.0, lips=.55, blush=.9, smile=-.35, ears=1.05)
    P += bb.head(H, 26, 21, back=1.63, neck=False); hair_c, hair_d = rgb('#e2dfda'), rgb('#7f7a84')
    P += bb.eyes(H, '#3f7c96', lid=.50, lower=.22, tilt=.50, slant=-.05) + bb.brows(H, '#96909a', 1.55, .22, 1.0, .049, 1.06) + bb.mouth(H, 'flat', .98, color='#6e2a2a')
    P += creases(H, [[(.034, -.052), (.050, -.074), (.053, -.100)], [(.0085, .034), (.0105, .048), (.0085, .064)], [(.030, .083), (.050, .087), (.066, .080)]])
    # hair: scraped back in waves to a bun you could knock on
    brim = lambda p: (.105 - .020 * math.exp(-(p / .22) ** 2)) * smooth(1.42, .55, abs(p)) + .010 * (1 - smooth(1.42, .55, abs(p))) * smooth(2.05, 1.62, abs(p)) - .098 * smooth(1.62, 2.05, abs(p))
    wave = lambda v, p: 1 + .42 * math.sin(abs(p) * 7.5 + v * 2.6 - .6) * v ** .5
    hc = lambda Q: hair_d + (hair_c - hair_d) * np.clip(.66 + .40 * np.sin(np.abs(np.arctan2(Q[:, 0], Q[:, 2])) * 7.5 + 1.2), 0, 1.05)[:, None]
    P += bb.shell('hair', H, lambda v, p: .002 + .034 * math.sin(math.pi * min(1, .10 + .88 * v)) ** .8, brim, 'srf_hair', hc, 28, 7, lambda v, p: .010 * math.cos(p * .5) ** 2 * (1 - v), wave, inner=False)
    at = np.array([0, 1.806, -.074]); r = .097
    def swirl(d): a = np.arctan2(d[:, 0], d[:, 2]); return 1 + .085 * np.sin(3 * a + 4.6 * np.arccos(np.clip(d[:, 1], -1, 1)))
    bc = lambda Q: hair_d + (hair_c - hair_d) * np.clip(.55 + .55 * (np.linalg.norm((Q - at) / [1, .86, 1], axis=1) / r - .96) / .07, 0, 1.05)[:, None]
    P.append(skin(bb.blob('bun', at, (r, r * .86, r), 'srf_hair', bc, 16, 8, swirl), 'head'))
    a = np.arange(11) / 11 * TAU; P.append(skin(sweep('buntie', np.stack([at[0] + np.sin(a) * .062, at[1] - .055 + 0 * a, at[2] + np.cos(a) * .062], 1), np.stack([np.sin(a), .2 + 0 * a, np.cos(a)], 1), .012, .013, 4, 'team2_knit', (1, 1, 1), 2., closed=True), 'head'))
    for k in (1, -1):                                                       # her needles: also a warning
        a, b = at + np.array([-.155 * k, -.040, .035 * k]), at + np.array([.165 * k, .085, -.045 * k]); P.append(skin(bb.tube('needle', [a, b], [.0050, .0070], None, 5, 'srf_plastic', rgb('#c9a24e'), cap=(True, False)), 'head')); P.append(skin(bb.blob('knob', b, .0175, 'srf_plastic', rgb('#c9a24e'), 6, 4), 'head'))
    # glasses: cat-eye, low on the nose
    fc = rgb('#3a1420'); e = H.eye_c; S = 12; a = np.arange(S) / S * TAU; zc = max(float(H.front(e[0], e[1] - .004)), e[2] + H.eye_r) + .012
    for sd, k in (('L', 1), ('R', -1)):
        x = .0465 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .86; y = .0355 * np.sin(a) * np.where(np.sin(a) > 0, .84, 1) + .015 * np.exp(-((a - .60) / .42) ** 2); q = np.stack([(e[0] + .003 + x) * k, e[1] - .009 + y, zc - .55 * (np.abs(x + .02) ** 1.6) - y * .10], 1)
        P.append(skin(sweep('glasses', q + H.C, np.tile((0, 0, 1.), (S, 1)), .0052, .0050, 4, 'srf_plastic', fc, 2., closed=True), 'head')); c = q[1] + H.C
        P.append(skin(bb.tube('temple', [c, [.146 * k * H.width / 1.05, 1.606, .040], [.150 * k * H.width / 1.05, 1.592, -.028]], .0048, None, 4, 'srf_plastic', fc, cap=(True, False)), 'head')); c0 = q[6] + H.C
        if k == 1: br = c0
        else: P.append(skin(bb.tube('bridge', [br, (br + c0) / 2 + [0, .006, .006], c0], .0048, None, 4, 'srf_plastic', fc, cap=(False, False)), 'head'))
        P.append(skin(bb.blob('pearl', H.C + [.146 * k * H.width / 1.05, -.052, -.002], .0135, 'srf_plastic', rgb('#efe6dc'), 6, 4), 'head'))
    # a rollneck, so that no snow gets in
    y = np.array([1.345, 1.392, 1.425, 1.447, 1.447]); P.append(skin(bb.tube('rollneck', np.stack([0 * y, y, -.010 + 0 * y], 1), [.106, .080, .078, .074, .060], None, 12, 'srf_knit', lambda Q: rgb('#f3dcb2') * (.80 + .20 * smooth(1.37, 1.43, Q[:, 1]))[:, None], (0, 0, 1), cap=(False, False)), 'neck'))
    # the cardigan-coat
    rx = [(.50, .286), (.53, .292), (.60, .282), (.72, .268), (.86, .252), (.98, .232), (1.08, .224), (1.18, .218), (1.26, .196), (1.325, .156), (1.37, .112), (1.41, .088)]
    fr = [(.50, .234), (.53, .240), (.62, .230), (.78, .216), (.92, .204), (1.02, .196), (1.14, .210), (1.21, .198), (1.29, .160), (1.35, .110), (1.41, .078)]
    bk = [(.50, .242), (.53, .250), (.66, .236), (.82, .224), (.94, .198), (1.04, .184), (1.17, .188), (1.26, .168), (1.33, .126), (1.38, .094), (1.41, .082)]
    rows = [.500, .512, .543, .562, .600, .638, .657, .690, .75, .81, .87, .93, .98, 1.03, 1.10, 1.155, 1.192, 1.230, 1.268, 1.310, 1.36, 1.41]; S = 36; CABLE = [5, 6, 11, 12, 23, 24, 29, 30]          # columns with a cable up them
    def pat(r, q):
        e = q % 2
        if r <= 1: return T2
        if r == 3: return (*T2, '/' if e else '\\')
        if r == 4: return (*T2, '\\^' if e else '/^')
        if r == 6: return (*T2, '/' if e else '\\')
        if r == 14: return (*T2, '/' if e else '\\')
        if r == 15: return (*T2, '\\^' if e else '/^')
        if r == 17: return (*T2, '\\^' if e else '/^')
        if q in CABLE and 6 < r < 14: return ('team_knit', (.60, .60, .60), '/' if CABLE.index(q) % 2 else '\\')
    fold = lambda y, th: .014 * smooth(.92, .55, y) * np.sin(th * 7 + 1.1) + .006 * np.sin(th * 3 + y * 14) * smooth(1.2, 1.0, y) * smooth(.6, .8, y) + .005 * np.sin(y * 66) * np.exp(-((y - .99) / .06) ** 2)
    col = lambda Q: np.array([1., 1., 1.]) * (.80 + .20 * smooth(.45, .95, Q[:, 1]))[:, None] * np.where((Q[:, 1] > .515) & (Q[:, 1] < .53) | (np.hypot(Q[:, 0], Q[:, 2]) < .19) & (Q[:, 1] < .75), .45, 1)[:, None]
    coat = body('coat', rows, rx, fr, bk, 'team_knit', col, S, fold, lining=.70, pat=pat); P.append(coat)
    xs = [.085, .125, .170, .215, .255, .290, .325, .360, .410, .455, .505, .565, .605, .632]
    def spat(r, q):
        e = q % 2
        if r == 5: return (*T2, '\\' if e else '/')
        if r == 6: return (*T2, '/^' if e else '\\^')
    sf = lambda x, th: .009 * np.sin(x * 75 + np.sin(th) * 1.4) * np.exp(-((x - .46) / .06) ** 2) * (.6 - .4 * np.cos(th)) + .006 * np.sin(x * 70) * smooth(.52, .58, x) + .004 * np.sin(th * 3 + x * 20)
    P += sleeve_pair(xs, [(.085, .044), (.15, .072), (.24, .092), (.36, .092), (.47, .088), (.56, .098), (.605, .090), (.632, .066)], 'team_knit', lambda Q: np.ones((len(Q), 3)) * (.86 + .14 * smooth(1.25, 1.38, Q[:, 1]))[:, None], 16, sf, spat)
    P += ring_cuff([.604, .597, .630, .672, .692, .668], [.070, .090, .096, .092, .078, .027], 'team2_knit', lambda Q: np.ones((len(Q), 3)) * .97, 12)
    # rolled shawl collar, down to the first button
    h = np.array([(.012, 1.075), (.035, 1.13), (.062, 1.19), (.088, 1.25), (.106, 1.305)]); hz = on(coat, h[:, 0], h[:, 1]) + .010; left = [(x, y, z) for (x, y), z in zip(h, hz)] + [(.121, 1.358, .058), (.118, 1.398, .006), (.094, 1.420, -.046), (.050, 1.430, -.082)]
    pth = np.array([(-x, y, z) for x, y, z in left] + [(0, 1.432, -.094)] + left[::-1]); u = np.linspace(0, 1, len(pth)); T = np.linspace(0, 1, 21); pth = np.stack([curve(list(zip(u, pth[:, i])), T) for i in range(3)], 1)
    nr = np.stack([pth[:, 0] * 1.0, .25 + 1.1 * smooth(1.30, 1.42, pth[:, 1]) * .5, pth[:, 2] + .35 * smooth(1.40, 1.25, pth[:, 1])], 1); wide = .014 + .046 * np.sin(np.pi * T) ** .55
    P.append(skin(sweep('shawl', pth, nr, wide, .021 + .008 * np.sin(np.pi * T), 7, 'team2_knit', lambda Q: np.ones((len(Q), 3)) * (.90 + .1 * smooth(1.05, 1.4, Q[:, 1]))[:, None], 2.0), 'torso'))
    # button band, pearls, pockets
    y = np.linspace(.508, 1.09, 13); z = on(coat, y * 0 + .002, y); P.append(coat_skin(sweep('band', np.stack([y * 0 + .002, y, z + .001], 1), np.tile((0, 0, 1.), (13, 1)), .027, .012, 5, 'team2_knit', (1, 1, 1), 2.6, cap=(True, False))))
    for yy in (1.040, .930, .820, .710, .600):
        zz = float(on(coat, .002, yy)); d = .02; tilt = (float(on(coat, .002, yy - d)) - float(on(coat, .002, yy + d))) / (2 * d); P.append(stiff(disc('button', (.002, yy, zz + .009), (0, tilt, 1), .0240, .013, 'srf_plastic', rgb('#f1e8e2'), 8)))
    for k in (1, -1):
        p = bb.patch(coat, 'pocket', .145 * k, .785, .066, .062, 'team_knit', (.90, .90, .90), .012, nx=5, ny=4, round_=.4, back=.004); p += bb.patch(coat, 'pocketrib', .145 * k, .858, .072, .017, 'team2_knit', (1, 1, 1), .020, nx=5, ny=4, round_=.2, back=.004); P += [cling(o, coat) for o in p]
    P.append(stiff(bb.blob('yarn', (.155, .882, float(on(coat, .155, .882)) + .004), .042, 'srf_knit', rgb('#f3ead9'), 8, 5)))
    P.append(skin(bb.patch(coat, 'halfbelt', 0, 1.0, .130, .028, 'team2_knit', (1, 1, 1), .016, front=False, nx=6, ny=4, round_=.5, back=.004)[0], 'torso'))
    for k in (1, -1): P.append(skin(disc('button', (.098 * k, 1.0, float(on(coat, .098 * k, 1.0, False)) - .013), (.35 * k, 0, -1), .021, .012, 'srf_plastic', rgb('#f1e8e2'), 8), 'torso'))
    P += hands('team2_knit', (1, 1, 1), 'srf_skin', '#e3a88a', bare=.70)
    # wool tights that have given up a little, and the boots
    tc = rgb('#6d5f78'); P += bb.legs((.080, .092, .082, .070), np.array([.70, .52, .43, .355, .245]), .009, 'srf_knit', lambda Q: tc * (.8 + .3 * smooth(.28, .5, Q[:, 1]))[:, None], segs=10, per=2, top=.70, bottom=.245)
    P += tartan_boots()
    return P

def tartan_boots():
    out = []; base, line, red, sole = '#1f3a33', '#e9dcb8', '#8e2a2a', '#2a211e'; S = 15; wid = np.array([.95, .24, 1.05] * 5); a = np.concatenate([[0], np.cumsum(wid)[:-1]]) / wid.sum() * TAU + .16       # narrow columns carry the lines
    ys = np.array([.034, .066, .092, .101, .134, .143, .182, .191, .236, .245, .290])
    zf = curve([(.02, .196), (.045, .208), (.07, .204), (.095, .180), (.12, .146), (.148, .112), (.18, .098), (.22, .094), (.29, .100)], ys); zb = curve([(.02, .082), (.05, .088), (.10, .083), (.15, .082), (.22, .087), (.29, .095)], ys); w = curve([(.02, .062), (.05, .070), (.09, .069), (.12, .069), (.16, .075), (.22, .083), (.29, .091)], ys)
    def pat(r, q):
        h, v = r in (2, 4, 6, 8), q % 3 == 1
        if h and v: return ('srf_cloth', '#fff2cc')
        if h or v: return ('srf_cloth', line)
        k = (q % 3 == 2) + (r in (3, 7)); return ('srf_cloth', (base, '#2d5146', red)[k])
    for sd, kx in (('L', 1), ('R', -1)):
        x = .112 * kx; R = []
        for i, y in enumerate(ys):
            c, s = np.cos(a) * kx, np.sin(a); p = 2.5 - .5 * smooth(.10, .18, y); k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p); mz, hz = (zf[i] - zb[i]) / 2, (zf[i] + zb[i]) / 2; R.append(np.stack([x + w[i] * c * k, np.full(S, y), mz + hz * s * k], 1))
        o = faces(bb.loft('boot.' + sd, np.array(R), 'srf_cloth', (1, 1, 1)), S, pat); out.append(skin(o, 'boot.' + sd)); th2 = np.arange(14) / 14 * TAU
        def outline(g, y, z1=.203, z0=.087, ww=.069): c, s = np.cos(th2), np.sin(th2); k = (np.abs(c) ** 2.6 + np.abs(s) ** 2.6) ** (-1 / 2.6); return np.stack([x + (ww + g) * c * k * (1 - .12 * np.exp(-((s * k * .145 + .038) / .045) ** 2)), np.full(14, y), (z1 - z0) / 2 + ((z1 + z0) / 2 + g) * s * k], 1)
        out.append(skin(bb.loft('sole.' + sd, np.array([outline(-.004, 0), outline(.010, .008), outline(.009, .040), outline(-.006, .050)]), 'srf_plastic', rgb(sole), cap=(True, False)), 'boot.' + sd))
        out += bb.fur_ring('sock.' + sd, (x, .292, .004), .086, .092, .023, 'srf_knit', '#efe4d0', 12, 0, 'shin.' + sd, .10, 5)
    return out

# ------------------------------------------------------------------ mailman
def slab(name, at, size, rot, mat, color, bevel=.0):
    """A thin box (envelope, parcel). rot: (yaw, pitch, roll) in degrees."""
    a, b, c = np.radians(rot); X, Y, Z = np.array(size) / 2; V = np.array([(x, y, z) for z in (-Z, Z) for x, y in ((-X, -Y), (X, -Y), (X, Y), (-X, Y))])
    Rz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, math.cos(b), -math.sin(b)], [0, math.sin(b), math.cos(b)]]); Ry = np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])
    F = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; return rig.box_uv(rig.mesh(name, V @ (Ry @ Rx @ Rz).T + np.asarray(at), F, mat, rgb(color), smooth_shade=False))

def badge(name, at, n, s, color='#d9ac4a', wings=True):
    """The service's emblem: an envelope with wings. s: half width of the envelope."""
    n = np.asarray(n, float); n = n / np.linalg.norm(n); u = np.cross((0, 1., 0), n); u /= np.linalg.norm(u); w = np.cross(n, u); P, F = [], []
    def poly(pts, h0, h1):
        b = len(P); m = len(pts); pts = np.array(pts, float) * s; c = pts.mean(0)
        P.extend([at + u * x + w * y + n * h0 for x, y in pts]); P.extend([at + u * x + w * y + n * h1 for x, y in c + (pts - c) * .84]); F.append(tuple(range(b + m, b + 2 * m))); F.extend([(b + i, b + (i + 1) % m, b + m + (i + 1) % m, b + m + i) for i in range(m)])
    poly([(-1, -.68), (1, -.68), (1, .68), (-1, .68)], 0, .007); poly([(-.98, .62), (0, -.12), (.98, .62)], .006, .011)
    for k in (1, -1) if wings else ():
        q = [(1.12, -.45), (1.9, -.15), (2.6, .55), (2.75, 1.05), (1.7, .72), (1.12, .60)]; q = [(k * x, y) for x, y in q]; poly(q if k > 0 else q[::-1], 0, .006)
    c = np.tile(rgb(color), (len(P), 1)); c[8:14] *= .72; return rig.box_uv(rig.mesh(name, np.array(P), F, 'srf_plastic', c, smooth_shade=False))     # the envelope's flap a shade darker

def _mat(ob, name): ob.data.materials[0] = rig.material(name); return ob

def mailman():
    rig.reset(); P = []
    H = bb.Head(skin='#a86f49', width=1.05, height=1.05, depth=1.03, jaw=1.28, chin=1.75, cheeks=1.0, nose=1.42, nose_len=1.10, nose_up=.002, brow=1.55, eye=.96, eye_gap=1.0, age=.55, lips=.9, blush=.55, smile=.25, ears=1.1)
    P += bb.head(H, 26, 21, back=1.62, neck=False) + bb.eyes(H, '#5b3a1e', lid=.40, lower=.20, tilt=.34, slant=.03)
    br = bb.brows(H, '#efeae2', 2.0, .35, .72, .053, 1.10); P += [_mat(o, 'srf_fur') for o in br]
    P += [_mat(o, 'srf_fur') for o in bb.hair(H, '#cfc8bd', front=.105, side=-.004, back=-.100, fringe=0, thick=.019, under_hat=.62, cols=18, rows=4)]
    P += bb.mouth(H, 'smirk', .80, color='#5a2620') + creases(H, [[(.0085, .036), (.0100, .050), (.0080, .066)], [(.090, .010), (.099, .016), (.106, .026)], [(.090, .002), (.100, .000), (.108, .004)]], .66)
    # the moustache: two great waves of it, on springs
    mc, md = rgb('#f6f1e8'), rgb('#8f8377')
    for sd, k in (('L', 1), ('R', -1)):
        q = np.array([(-.004, -.060, .022), (.018, -.064, .030), (.042, -.076, .027), (.068, -.091, .016), (.092, -.092, .010), (.110, -.076, .008), (.114, -.056, .010)]); z = np.array([float(H.front(min(x, .098), y)) for x, y, _ in q]); p = np.stack([q[:, 0] * k, q[:, 1], z + q[:, 2] - .019], 1) + H.C
        groove = lambda s, th: 1 + .13 * np.sin(th * 5 + s * 26)
        def mcol(Q): a = np.abs(Q[:, 0]); return md + (mc - md) * np.clip(.35 + .9 * smooth(.0, .05, a) + .18 * np.sin(Q[:, 1] * 420 + a * 160), 0, 1)[:, None]
        t = np.linspace(0, 1, 7); T = np.linspace(0, 1, 10); path = np.stack([curve(list(zip(t, p[:, i])), T) for i in range(3)], 1); o = bb.tube('stache.' + sd, path, curve([(0, .024), (.25, .033), (.55, .028), (.8, .016), (1, .003)], T), curve([(0, .020), (.25, .024), (.55, .020), (.8, .012), (1, .003)], T), 10, 'srf_fur', mcol, (0, 0, 1), 2., groove); rig.extra_bone('jig_stache' + sd, 'head', p[2], 2.6); P.append(rig.skin_chain(o, ['jig_stache' + sd], p[-1], 'head', .7))
    fur_c = rgb('#a5794f'); fd = rgb('#4a2f1e')
    # hat: a felt crown, a fur band, a turned-up front with the badge, and flaps that never stay down
    brim = lambda p: .074 - .058 * (1 - math.cos(p)) / 2
    P += bb.shell('crown', H, .020, lambda p: brim(p) + .03, 'team', lambda Q: np.ones((len(Q), 3)) * (.86 + .14 * smooth(1.68, 1.80, Q[:, 1]))[:, None], 20, 6, lambda v, p: .052 * (1 - v ** 3.2), lambda v, p: 1 + .5 * math.exp(-((v - .62) / .2) ** 2), inner=False)
    S = 20; ph = np.arange(S) / S * TAU; d = np.stack([np.sin(ph), 0 * ph, np.cos(ph)], 1); rim = []
    for f in ph:
        lo, hi = 0., math.pi * .98; h = brim(f if f < math.pi else f - TAU) + .030; ray = lambda la: H.cast(np.array([[math.sin(la) * math.sin(f), math.cos(la), math.sin(la) * math.cos(f)]]))[0]
        for _ in range(14): m_ = (lo + hi) / 2; lo, hi = (m_, hi) if ray(m_)[1] > h else (lo, m_)
        rim.append(ray(lo))
    rim = np.array(rim); n_ = rim * [1, 0, 1]; n_ = n_ / np.linalg.norm(n_, axis=1, keepdims=True); wild = 1 + .10 * np.sin(np.arange(S) * 2.4)
    fcol = lambda Q: fd + (fur_c - fd) * np.clip(.55 + .45 * np.sin(Q[:, 0] * 90 + Q[:, 1] * 130 + Q[:, 2] * 70) * .5 + .4 * smooth(1.60, 1.74, Q[:, 1]), 0, 1)[:, None]
    P.append(skin(sweep('furband', H.C + rim + n_ * .017, n_ + [0, .12, 0], .036 * wild, .024 * wild, 7, 'srf_fur', fcol, 2.2, closed=True), 'head'))
    a = np.linspace(-1, 1, 7); g = []                                          # the turned-up front
    for j, v in enumerate((0, .16, .55, .9, 1.02, .9, .5)):
        x = a * (.098 + .012 * math.sin(v * 2.5)); y = .078 + v * .098 * (1 - .18 * a ** 4); zz = .152 * H.depth - 1.9 * x * x * (1 + .4 * v) - .022 * v * v + (.036 - .006 * v if j < 4 else .018 if j == 4 else .004); zz = zz - .034 * (np.abs(a) > .99); g.append(np.stack([x * (1 if j < 5 else .97), y, zz], 1))
    g = np.array(g); g += np.array([0, 0, 1]) * (.004 * np.sin(np.arange(7) * 2.6)[None, :, None] * np.sin(np.arange(7) * 1.7)[:, None, None]); o = bb.loft('front', g + H.C, 'srf_fur', fcol, closed=False)
    if sum(rig.to_game(np.array(f.normal))[2] * f.area for f in list(o.data.polygons)[:18]) < 0: o.data.flip_normals()
    P.append(skin(o, 'head')); P.append(skin(badge('badge', H.C + [0, .130, .152 * H.depth + .0275], (0, .22, 1), .0215), 'head'))
    for sd, k in (('L', 1), ('R', -1)):
        at = H.C + [.150 * k, .040, .000]; rig.extra_bone('jig_flap' + sd, 'head', at, 2.4, .0); q = np.array([(.138, .056, -.006), (.158, .020, -.008), (.176, -.030, -.010), (.196, -.082, -.012), (.214, -.122, -.012), (.222, -.140, -.012)]); path = H.C + q * [k, 1, 1]; nn = np.tile((1. * k, .30, 0), (6, 1))
        w = np.array([.052, .062, .064, .058, .042, .014]); o = sweep('flap', path, nn, w, np.array([.020, .022, .022, .021, .018, .008]), 8, 'srf_fur', fcol, 2.4); P.append(rig.skin_chain(o, ['jig_flap' + sd], path[-1], 'head', .5))
        path2 = path[1:5] + np.array([.0165 * k, .006, 0]); o = sweep('flapcloth', path2, nn[:4], [.040, .046, .043, .026], .009, 5, 'team', (.92, .92, .92), 2.6); P.append(rig.skin_chain(o, ['jig_flap' + sd], path[-1], 'head', .5))
    # winter uniform coat: chest like a mailbox, belted, pleated below
    rx = [(.60, .250), (.63, .254), (.72, .246), (.84, .230), (.93, .212), (.985, .206), (1.04, .214), (1.14, .230), (1.23, .224), (1.29, .196), (1.335, .154), (1.375, .112), (1.41, .092)]
    fr = [(.60, .212), (.63, .216), (.74, .202), (.86, .186), (.93, .176), (.985, .172), (1.05, .184), (1.15, .200), (1.23, .188), (1.30, .150), (1.35, .112), (1.41, .082)]
    bk = [(.60, .214), (.63, .218), (.76, .204), (.88, .188), (.985, .164), (1.06, .172), (1.17, .184), (1.26, .166), (1.33, .126), (1.38, .096), (1.41, .086)]
    rows = [.600, .612, .645, .680, .725, .780, .835, .895, .945, .975, 1.005, 1.045, 1.100, 1.155, 1.205, 1.25, 1.295, 1.345, 1.41]; S = 32
    fold = lambda y, th: .016 * smooth(.93, .66, y) * np.sin(th * 7 + .8) + .007 * np.cos((y - .985) * 62) * np.exp(-((y - .985) / .075) ** 2) * (1 + .4 * np.sin(th * 5)) + .006 * np.sin(th * 4 + y * 22) * smooth(1.02, 1.08, y) * smooth(1.30, 1.2, y)
    col = lambda Q: np.array([1., 1., 1.]) * (.84 + .16 * smooth(.62, 1.0, Q[:, 1]))[:, None] * np.where((np.hypot(Q[:, 0], Q[:, 2]) < .165) & (Q[:, 1] < .80), .40, 1)[:, None]
    coat = body('coat', rows, rx, fr, bk, 'team', col, S, fold, lining=.76, low=.66, pat=lambda r, q: ('team2', None) if r == 2 else ('team', (.74, .74, .74)) if q in (0, 31, 15, 16) and r < 15 else ('team', (.66, .66, .66)) if q in (23, 24) and r < 8 else None); P.append(coat)
    seam = lambda pts, w, t, mat, c, how='coat', n=12, front=True, segs=5, pw=2.6: _lay(coat, pts, w, t, mat, c, how, n, front, segs, pw)
    xs = [.085, .125, .170, .215, .260, .312, .348, .400, .440, .480, .540, .590, .635]
    sf = lambda x, th: .010 * np.sin(x * 80 + np.sin(th) * 1.5) * np.exp(-((x - .45) / .07) ** 2) * (.65 - .45 * np.cos(th)) + .005 * np.sin(x * 60 + th * 2) * smooth(.5, .54, x) * smooth(.60, .56, x) + .004 * np.sin(th * 3 + x * 26)
    P += sleeve_pair(xs, [(.085, .043), (.15, .070), (.24, .083), (.36, .080), (.46, .074), (.56, .070), (.64, .064)], 'team', lambda Q: np.ones((len(Q), 3)) * (.86 + .14 * smooth(1.25, 1.38, Q[:, 1]))[:, None], 13, sf, lambda r, q: ('team2', None) if r == 5 else None)
    P += ring_cuff([.590, .588, .640, .688, .690, .668], [.066, .085, .086, .088, .080, .026], 'srf_leather', rgb('#4a2c1c'), 10)
    R = np.array([_around(coat, y, S, o_) for y, o_ in ((.958, .010), (1.010, .010), (1.014, -.003))]); P.append(skin(bb.loft('belt', R, 'srf_leather', rgb('#5a3521')), 'torso'))
    P.append(skin(_frame('buckle', (0, .985, float(on(coat, 0, .985)) + .014), .034, .029, .008, '#d9ac4a'), 'torso'))
    # double-breasted front, a gun flap, pockets
    P += seam([(-.062, 1.30), (-.070, 1.18), (-.072, 1.03)], .0065, .006, 'team2', (1, 1, 1), 'torso', 6) + seam([(-.070, .945), (-.076, .80), (-.080, .612)], .0065, .006, 'team2', (1, 1, 1), 'coat', 6)
    for x, y in ((.052, 1.225), (-.036, 1.135), (.052, 1.135), (-.036, 1.050), (-.036, .905), (.052, .905)):
        if True:
            zz = float(on(coat, x, y)); P.append(stiff(disc('brass', (x, y, zz - .002), (x * 1.5, .05, 1), .0165, .012, 'srf_plastic', rgb('#e0b04c'), 8)))
    for k in (1, -1):
        p = bb.patch(coat, 'pocket', .138 * k, .800, .056, .056, 'team', (.88, .88, .88), .011, nx=4, ny=4, round_=.3, back=.004) + bb.patch(coat, 'flap', .138 * k, .862, .062, .022, 'team', (.80, .80, .80), .018, nx=5, ny=4, round_=.5, back=.004); P += [cling(o, coat) for o in p]
    P.append(stiff(badge('chestbadge', np.array([.122, 1.195, float(on(coat, .122, 1.195)) + .001]), (.50, .0, 1), .0135)))
    # shoulder cape at the back: a second layer with a piped edge
    x = np.linspace(-1, 1, 9); G = []
    for j, t in enumerate((0, .3, .62, .9, 1., 1.0)):
        X = x * lerp(.105, .185, t ** .6); Y = lerp(1.352, 1.165 - .030 * (1 - x ** 2), t) + .010 * x * x * (1 - t); Z = on(coat, X, Y, False); G.append(np.stack([X, Y, Z - (.010 + .010 * t if j < 5 else -.003)], 1))
    o = bb.loft('cape', np.array(G), 'team', (.80, .80, .80), closed=False)
    if sum(rig.to_game(np.array(f.normal))[2] * f.area for f in o.data.polygons) > 0: o.data.flip_normals()
    P.append(cling(o, coat)); e = G[4]; P.append(cling(sweep('piping', e, np.tile((0, 0, -1.), (9, 1)), .0085, .008, 4, 'team2', (1, 1, 1), 2.), coat))
    P.append(skin(bb.tube('scarf', np.array([[0, 1.335, -.008], [0, 1.395, -.008], [0, 1.450, -.008]]), [.088, .080, .074], None, 10, 'srf_cloth', lambda Q: np.tile(rgb('#22304f'), (len(Q), 1)), (0, 0, 1)), 'neck'))     # so that there is no gap when the chin comes up
    P += bb.fur_ring('collar', (0, 1.398, -.006), .088, .084, .036, 'srf_fur', '#e9ddc9', 15, -.014, 'neck', .16, 6); P[-1] = skin(rig.paint(P[-1], fcol_neck), 'neck')
    # the satchel rides on the left hip, behind the arm; its strap crosses the chest
    P += satchel(coat)
    P += hands('srf_leather', '#6b3f26', 'srf_leather', '#6b3f26', r=.0145, bare=1)
    tc = rgb('#2c3346'); lg = bb.legs((.086, .098, .084, .078), np.array([.80, .60, .47, .39, .30]), .008, 'srf_cloth', lambda Q: tc * (.72 + .4 * smooth(.28, .5, Q[:, 1]))[:, None], segs=10, per=2, top=.80, bottom=.30); P += lg
    P += field_boots()
    return P

def fcol_neck(Q): a, b = rgb('#4a2f1e'), rgb('#a5794f'); return a + (b - a) * np.clip(.62 + .3 * np.sin(np.arctan2(Q[:, 0], Q[:, 2]) * 9) + .3 * smooth(1.37, 1.43, Q[:, 1]), 0, 1)[:, None]

def _around(ob, y, S, off):
    """The coat's own outline at height y, pushed out by off."""
    from mathutils import Vector
    out = []
    for a in np.arange(S) / S * TAU:
        d = np.array([math.cos(a), 0, math.sin(a)]); o = rig.to_blender(np.array([0, y, 0]) + d * .6); hit, loc, *_ = ob.ray_cast(Vector(o), Vector(rig.to_blender(-d))); r = .6 - (Vector(o) - loc).length if hit else .2; out.append(np.array([0, y, 0]) + d * (r + off))
    return np.array(out)

def _lay(ob, pts, w, t, mat, color, how, n, front, segs, pw):
    """A strip laid on the coat through (x, y) points."""
    q = np.array(pts, float); u = np.linspace(0, 1, len(q)); T = np.linspace(0, 1, n); X, Y = curve(list(zip(u, q[:, 0])), T), curve(list(zip(u, q[:, 1])), T); Z = on(ob, X, Y, front); s = 1 if front else -1
    nr = np.stack([X * 3.2, 0 * X + .1, np.full(n, float(s))], 1); o = sweep('strip', np.stack([X, Y, Z + s * t * .35], 1), nr, w, t, segs, mat, color, pw); return [cling(o, ob)]

def _frame(name, at, w, h, r, color, n=(0, 0, 1.)):
    a = np.arange(8) / 8 * TAU; c, s = np.cos(a), np.sin(a); k = (np.abs(c) ** 5 + np.abs(s) ** 5) ** (-1 / 5); return sweep(name, np.asarray(at) + np.stack([w * c * k, h * s * k, 0 * a], 1), np.tile(n, (8, 1)), r, r * .7, 5, 'srf_plastic', rgb(color), 2.4, closed=True)

def satchel(coat):
    out = []; lc, ld = rgb('#8a4f2a'), rgb('#4c2a18'); yaw = math.radians(150); n = np.array([math.sin(yaw), 0, math.cos(yaw)]); u = np.cross((0, 1., 0), n); C = np.array([.127, .800, -.246])
    at = lambda x, y, z: C + u * x + np.array([0, 1., 0]) * y + n * z
    def slice_(y, w, t, back=-.045, p=4.5, m=14): a = np.arange(m) / m * TAU; c, s = np.cos(a), np.sin(a); k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p); return np.array([at(w * cc, y, back + t * (1 + ss)) for cc, ss in zip(c * k, s * k)])
    R = np.array([slice_(y, w, t) for y, w, t in ((-.118, .128, .036), (-.108, .142, .048), (-.04, .150, .055), (.05, .146, .050), (.105, .140, .044), (.096, .126, .034))]); o = bb.loft('bag', R, 'srf_leather', lambda Q: ld + (lc - ld) * (.45 + .55 * smooth(.68, .90, Q[:, 1]))[:, None], cap=(True, True)); out.append(o)
    G = []; x = np.array([-1, -1, -.5, 0, .5, 1, 1])                                          # the flap, open just enough to show he means it
    for j, (y, z) in enumerate(((.100, -.034), (.122, -.022), (.126, .018), (.107, .052), (.05, .067), (-.012, .073), (-.044, .073), (-.044, .050))):
        w = .150 if j < 5 else .146 - .012 * (j - 4); r = np.array([at(w * a, y - (.010 * a * a if j < 5 else -.030 * a ** 4), z) for a in x])
        for k in (0, -1): r[k] = r[k] + (at(w * x[k] * .97, .02, .0) - r[k]) * .30 if j < 4 else at(w * x[k] * .86, y - .026 * (j > 4), .040)                                                                 # the sides turn in, so it has a thickness
        G.append(r)
    f = bb.loft('bagflap', np.array(G), 'srf_leather', lambda Q: lc * np.array([1.12, 1.1, 1.05]) * (.75 + .3 * smooth(.76, .93, Q[:, 1]))[:, None], closed=False); s_ = sum(float(rig.to_game(np.array(q.normal)) @ n) * q.area for q in f.data.polygons)
    if s_ < 0: f.data.flip_normals()
    out.append(f); out.append(badge('bagbadge', at(0, .026, .076), n, .052, '#f6e9cc', False))
    paper = 'srf_cloth'; dg = 150
    for x0, y0, z0, sz, r, c in ((-.070, .150, -.046, (.110, .110, .006), (dg, 0, 9), '#f7f0de'), (-.015, .165, -.036, (.120, .110, .006), (dg, 0, -7), '#cfe0ea'), (.055, .148, -.046, (.100, .100, .006), (dg, 0, -16), '#fff8ea'), (.075, .146, -.040, (.080, .110, .026), (dg, 4, 6), '#b98a55')): out.append(slab('mail', at(x0, y0, z0), sz, r, paper, c))
    for o in out: skin(o, 'hips')
    # strap: over the right shoulder, laid on the coat front and back
    fp = [(-.112, 1.345), (-.070, 1.255), (.005, 1.14), (.085, 1.04), (.165, .955)]; X = np.array([p[0] for p in fp]); Y = np.array([p[1] for p in fp]); Zf = on(coat, X, Y) + .008; Xb = np.array([-.110, -.060, .000, .050]); Yb = np.array([1.335, 1.22, 1.08, .985]); Zb = on(coat, Xb, Yb, False) - np.array([.014, .028, .012, .012])
    side = [(.226, .925, .03), (.215, .912, -.075)]; pts = [tuple(at(.135, .085, -.035))] + side[::-1] + [(x, y, z) for x, y, z in zip(X, Y, Zf)][::-1] + [(-.128, 1.378, .008)] + [(x, y, z) for x, y, z in zip(Xb, Yb, Zb)] + [tuple(at(-.135, .095, -.045))]; pts = np.array(pts); uu = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); T = np.linspace(0, uu[-1], 21); path = np.stack([curve(list(zip(uu, pts[:, i])), T) for i in range(3)], 1)
    from mathutils import Vector
    for i, q in enumerate(path):                                               # where it crosses the shoulders, down onto the cloth
        ok, loc, nrm, _ = coat.closest_point_on_mesh(Vector(rig.to_blender(q))); k = smooth(1.06, 1.16, q[1]) * (1 if q[2] > -.02 else 1.); path[i] = lerp(q, rig.to_game(np.array(loc)) + rig.to_game(np.array(nrm)) * lerp(.007, .024, smooth(-.03, -.11, q[2])), k)
    nr = path * [1, 0, 1]; nr[:, 1] = .35 * smooth(1.25, 1.40, path[:, 1]); o = sweep('strap', path, nr, .022, .008, 4, 'srf_leather', ld * 1.35, 1.6); out.append(cling(o, coat, lambda Q: smooth(.95, .89, Q[:, 1]))); return out

def field_boots():
    out = []; S = 13; th = np.arange(S) / S * TAU; bc = rgb('#3b2417')
    ys = np.array([.034, .066, .098, .128, .152, .185, .225, .280, .345, .338]); zf = curve([(.02, .198), (.045, .214), (.07, .212), (.095, .188), (.12, .152), (.148, .116), (.18, .100), (.24, .096), (.35, .112)], ys); zb = curve([(.02, .084), (.05, .090), (.10, .084), (.15, .080), (.22, .086), (.35, .100)], ys); w = curve([(.02, .062), (.05, .071), (.09, .070), (.12, .069), (.16, .074), (.24, .084), (.35, .100)], ys); g = np.array([0, 0, 0, .004, -.003, .004, -.002, .002, .003, -.034])
    for sd, kx in (('L', 1), ('R', -1)):
        x = .112 * kx; R = []
        for i, y in enumerate(ys):
            c, s = np.cos(th), np.sin(th); p = 2.5 - .5 * smooth(.10, .18, y); k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p); mz, hz = (zf[i] - zb[i]) / 2, (zf[i] + zb[i]) / 2; R.append(np.stack([x + (w[i] + g[i]) * c * k, np.full(S, y), mz + (hz + g[i]) * s * k], 1))
        o = bb.loft('boot.' + sd, np.array(R), 'srf_leather', lambda Q: bc * (.80 + .55 * smooth(.05, .30, Q[:, 1]) + .35 * smooth(.12, .20, Q[:, 2]) * smooth(.12, .06, Q[:, 1]))[:, None]); out.append(skin(o, 'boot.' + sd))
        def outline(g, y, z1=.208, z0=.089, ww=.070): c, s = np.cos(th), np.sin(th); k = (np.abs(c) ** 2.6 + np.abs(s) ** 2.6) ** (-1 / 2.6); return np.stack([x + (ww + g) * c * k * (1 - .12 * np.exp(-((s * k * .145 + .038) / .045) ** 2)), np.full(S, y), (z1 - z0) / 2 + ((z1 + z0) / 2 + g) * s * k], 1)
        out.append(skin(bb.loft('sole.' + sd, np.array([outline(-.004, 0), outline(.010, .008), outline(.009, .040), outline(-.006, .050)]), 'srf_leather', rgb('#17110e'), cap=(True, False)), 'boot.' + sd))
        for y, r in ((.262, .0945),):
            c, s = np.cos(th), np.sin(th); R = np.array([np.stack([x + (r - .008 + a) * c, np.full(S, yy), .004 + (r + a) * s], 1) for yy, a in ((y - .011, .006), (y + .011, .006), (y + .014, -.004))]); out.append(skin(bb.loft('bootstrap.' + sd, R, 'team2', (1, 1, 1)), 'boot.' + sd))
    return out

MADE = {'grandma': grandma, 'mailman': mailman}
if __name__ == '__main__':
    want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(MADE)
    for cid in want: rig.export(cid, MADE[cid]())
