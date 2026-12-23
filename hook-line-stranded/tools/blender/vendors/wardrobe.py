"""Clothes, hair, hats and props of each vendor."""
from kit import *

# ================================================================== garments
def armcut(per, P, tu=None, tf=None):
    """True where a point lies past the sleeve end (tu: fraction of the upper arm, tf: of the forearm)"""
    r = np.zeros(len(P), bool)
    for sd in 'LR':
        for a, b, t0, rad in ((per.J['sh' + sd], per.J['el' + sd], tu, .10), (per.J['el' + sd], per.J['wr' + sd], tf, .085)):
            if t0 is None: continue
            t0 = t0[sd] if isinstance(t0, dict) else t0; ab = b - a; t = (P - a) @ ab / (ab @ ab); d = np.linalg.norm(P - a - np.clip(t, 0, 1.2)[:, None] * ab, axis=1); r |= (t > t0) & (d < rad)
    return r
def neckline(P, fy, by, nr=.083, w=2.2): return (P[:, 1] > by + (fy - by) * np.clip((P[:, 2] + .085) / .165, 0, 1) * (1 - np.clip(np.abs(P[:, 0]) / .086, 0, 1) ** w * .7)) & (np.hypot(P[:, 0], np.minimum(P[:, 2] + .022, .03)) < nr)
def top(per, mat, color, off=.012, tu=None, tf=None, hem=.90, neck=(1.425, 1.480), gap=None, colliders=(), shrink=-.07, frames=45, target=15000, tuck=None, h=.0085, bend=.5, armhole=None, thick=.003, dirt=None, wear=.5, flare=0.0, pinx=None, mass=.25, sim=True, hemf=None, uvtag=None, boxy=0.0, slim=None):
    tags = ('torso',) + (() if armhole else ('ua',)) + (('fa',) if tf is not None else ())
    J = per.J
    def of(x, y, z):
        o = off + flare * sm(1.15, .85, y) + boxy * sm(1.36, 1.15, y); return o.astype(F) if hasattr(o, 'astype') else F(o)
    P, Q = offset_mesh(per, of, tags, h); c = P[Q].mean(1); kp = (c[:, 1] > (hem if hemf is None else hemf(c))) & ~neckline(c, *neck)
    if armhole: kp &= ~((np.abs(c[:, 0]) > armhole + .03 * sm(1.42, 1.25, c[:, 1])) & (c[:, 1] > 1.24))
    kp &= ~armcut(per, c, tu if tf is None else None, tf)
    if gap is not None: kp &= ~((c[:, 2] > 0) & (np.abs(c[:, 0]) < gap(c[:, 1])))
    P, Q = compact(P, Q[kp]); Q = biggest(P, Q); P, Q = compact(P, Q); P = clean_edge(P, Q, 14 if gap is not None else 6); P0 = P
    if sim:
        def pin(p):
            w = np.where(p[:, 1] > neck[1] - .055 + (neck[0] - neck[1]) * np.clip((p[:, 2] + .085) / .165, 0, 1), 1.0, 0) * (np.abs(p[:, 0]) < .15)
            w = np.maximum(w, .6 * sm(1.43, 1.455, p[:, 1]))
            if tuck: w = np.maximum(w, p[:, 1] < tuck)
            if pinx is not None: w = np.maximum(w, pinx(p))
            return w
        P = drape(P, Q, colliders, pin, frames, shrink, bend=bend, mass=mass); P = smooth_mesh(P, Q, 1, .35)
    for sd, rmax in (slim or {}).items():                                                       # a sleeve pushed up a forearm sits close, it does not hang open
        a, b = J['el' + sd], J['wr' + sd]; ab = b - a; t0 = (P0 - a) @ ab / (ab @ ab); own = (t0 > -.02) & (np.linalg.norm(P0 - a - t0[:, None] * ab, axis=1) < .085); t = (P - a) @ ab / (ab @ ab); r = P - a - t[:, None] * ab; l = np.linalg.norm(r, axis=1) + 1e-9; k = np.minimum(1, (rmax + (l - rmax) * .18) / l); k = 1 + (k - 1) * sm(-.02, .22, t) * own; P = P + r * (k - 1)[:, None]
    return P, Q, lambda **k: finish_cloth(per, P, Q, mat, color, thick, target, 1, dirt=dirt, wear=wear, uvtag=uvtag)
def trousers(per, mat, color, off=.012, topy=1.0, bot=.09, wide=.02, tucked=False, colliders=(), shrink=-.06, frames=45, target=9000, dirt=None, thick=.003, bunch=0.0):
    def of(x, y, z): return (off + wide * sm(.85, .15, y)).astype(F)
    P, Q = offset_mesh(per, of, ('torso', 'thigh', 'shin'), .011); c = P[Q].mean(1); P, Q = compact(P, Q[(c[:, 1] < topy) & (c[:, 1] > bot)]); Q = biggest(P, Q); P, Q = compact(P, Q); P = clean_edge(P, Q)
    P = drape(P, Q, colliders, lambda p: np.maximum((p[:, 1] > topy - .05) * 1.0, tucked * (p[:, 1] < bot + .03)), frames, shrink, bend=1.2); P = smooth_mesh(P, Q, 1, .35); return P, Q, lambda: finish_cloth(per, P, Q, mat, color, thick, target, 1, dirt=dirt)
def cinch(per, y, a, extra=0.0):
    """waist radius of the body (no arms) at height y in directions a"""
    if not hasattr(per, 'waist'): per.waist = per.cloth.eval((-.4, .85, -.3), (.4, 1.45, .4), .008, ('torso',), margin=.05)
    r = np.linspace(.05, .30, 120); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); S_ = np.stack([per.waist.sample(d * q + v(0, y, 0)) for q in r], 1); return r[np.argmax(S_ > 0, 1)] + extra
def cinch_cloth(per, P, y0, h, extra):
    a = np.arctan2(P[:, 0], P[:, 2]); r = np.hypot(P[:, 0], P[:, 2]); m = np.nonzero((np.abs(P[:, 1] - y0) < h * 2.2) & (r < .30))[0]; g = np.linspace(-math.pi, math.pi, 121); R = np.interp(a[m], g, cinch(per, y0, g, extra)); w = sm(h * 2.2, h * .8, np.abs(P[m, 1] - y0)); near = r[m] < R + .055; k = np.where(near, np.minimum(1, (R + (r[m] - R) * .12) / r[m]), 1); k = 1 + (k - 1) * w; P[m, 0] *= k; P[m, 2] *= k
def torso_only(per, P, Fc, r=.075):
    c = P[Fc].mean(1); k = np.ones(len(c), bool); bP, bQ = offset_mesh(per, .012, ('torso',), .012); bF = tri(bQ)
    for sd in 'LR':
        for a, b in ((per.J['sh' + sd] + v(0, -.03, 0), per.J['el' + sd]), (per.J['el' + sd], per.J['wr' + sd])):
            ab = b - a; t = np.clip((c - a) @ ab / (ab @ ab), 0, 1); k &= np.linalg.norm(c - a - t[:, None] * ab, axis=1) > r
    return bvh(np.vstack([P, bP]), np.vstack([Fc[k], bF + len(P)]))
def patch(tree, fxy, nu, nv, mat, color, off=.004, thick=.003, side=1, smooth=2, **kw):
    u, w = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij'); x, y = fxy(u, w); P = np.stack([x, y, np.full_like(x, .5 * side)], -1).reshape(-1, 3); P = raydrop(tree, P, (0, 0, -side), 0)
    for _ in range(smooth): P = smooth_mesh(P, gridfaces(nu, nv), 1, .5, keep=np.ones(len(P)) * 1.0) * (0, 0, 1) + P * (1, 1, 0)
    P[:, 2] += side * off; P = P.reshape(nu, nv, 3); return sheet(P if side > 0 else P[::-1], mat, color, thick, **kw)
def strap(tree, pts, width, mat, color, off=.004, n=40, thick=.0035, nv=5, relax=3, conform=True, free=None, **kw):
    C = catmull(pts, n); C, N = project(tree, C, off)
    for _ in range(relax): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4; N[1:-1] = N[:-2] + 2 * N[1:-1] + N[2:]; N /= np.linalg.norm(N, axis=1, keepdims=True)
    d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(N, d); w = np.linspace(-.5, .5, nv) * width; P = C[:, None] + s[:, None] * w[None, :, None]
    if conform:                                                                                             # lie on the cloth right across the width instead of bridging it
        for i in range(n):
            if free is not None and np.linalg.norm(C[i] - free) < .075: continue
            for j in range(nv):
                h = tree.ray_cast(Vector(P[i, j] + N[i] * .05), Vector(-N[i]), .11)
                if h[0] is not None: P[i, j] = np.array(h[0]) + N[i] * off
        for _ in range(3): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    pt = sheet(P[:, ::-1] if True else P, mat, color, thick, **kw)
    if np.sum(pt.N[:n * nv] * np.repeat(N, nv, 0)) < 0 and False: pt.F = pt.F[:, ::-1]; pt.N = -pt.N
    return pt
def button(c, n, r, mat, color, bone=None):
    n = nrm(n); a = nrm(np.cross(n, (0, 1, .1))); M = frame(a, n, np.cross(a, n), c); return lathe([(0.0001, .0022), (r * .55, .0022), (r * .7, .0032), (r * .95, .0028), (r, .001), (r * .95, -.001)], mat, color, M, 16, bone)
def buttons(tree, xys, r, mat, color, off=.003, side=1):
    out = []
    for x, y in xys: h = tree.ray_cast(Vector((x, y, .5 * side)), Vector((0, 0, -side))); out.append(button(np.array(h[0]) + np.array(h[1]) * off, np.array(h[1]) + v(0, 0, .6 * side), r, mat, color)) if h[0] else None
    return merge(out)
def neck_ring(per, a): n = (.86 if per.p['fem'] else 1) * per.p['neck']; return n
def collar(per, mat, color, r=.070, spread=.55, fall=.045, stand=.030, y0=1.458, drop=.050, pts=.02, thick=.003, open_=.25, uvtag=None):
    """shirt collar: stand, fold, fall. angle 0 = nape, +-pi = front"""
    n = neck_ring(per, 0); nu = 61; a = np.linspace(-math.pi + open_, math.pi - open_, nu); f = np.abs(a) / math.pi; rx, rz = r * n * 1.02, r * n * 1.02; rows = []
    base = y0 + .022 - drop * sm(.25, 1, f); fl = fall * (1 + pts / fall * sm(.75, 1, f)); sp = spread
    for dr, dy in ((.004, -.012), (.000, stand * .5), (.001, stand * .92), (.005, stand + .003), (.011, stand - .002), (.011 + sp * .5 * .06, None), (.011 + sp * .06, 1.0)):
        yy = base + (dy if dy is not None and dy < .5 else 0); 
        if dy is None: yy = base + stand - fl * .5
        elif dy == 1.0: yy = base + stand - fl
        fw = .020 * sm(.70, 1, f); rows.append(np.stack([np.sin(a) * (rx + dr) * 1.0, yy, -.024 - np.cos(a) * (rz + dr) + fw * 0 + .010 * sm(.5, 1, f)], -1))
    P = np.stack(rows, 1); P2 = np.stack([catmull(P[i], 17) for i in range(nu)], 0); return sheet(P2[::-1], mat, color, thick, wear=.4)
def outcast(T, p, up, L=.13):
    """first surface met coming in from outside toward p, along a slope that suits a shoulder as well as a chest"""
    d = nrm(v(p[0], 0, p[2] + .024)); front = max(0, d[2]); d = nrm(d + v(0, up * (1 - .8 * front), 0)); h = T.ray_cast(Vector(p + d * L), Vector(-d), L * 1.25); return (np.array(h[0]), d, h[3]) if h[0] is not None else (None, d, 9)
def shirt_collar(per, P, Q, skins, mat, color, open_=.6, stand=.022, fall=.046, spread=.5, pts=.018, topy=1.40, thick=.003, wear=.4, over=()):
    """grown from the shirt's own neck edge, folded over and laid on the shoulders and chest"""
    _, b = edge_dist(P, Q, .01); e = P[np.unique(b)]; e = e[(e[:, 1] > topy) & (np.hypot(e[:, 0], e[:, 2] + .024) < .115)]; an = np.arctan2(e[:, 0], -(e[:, 2] + .024)); o = np.argsort(an); an, e = an[o], e[o]; nu = 73; a = np.linspace(-math.pi + open_, math.pi - open_, nu); rr = np.hypot(e[:, 0], e[:, 2] + .024)
    r, y = [np.interp(a, an, q, period=2 * math.pi) for q in (rr, e[:, 1])]
    for _ in range(14): r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4; y[1:-1] = (y[:-2] + 2 * y[1:-1] + y[2:]) / 4
    f = np.abs(a) / (math.pi - open_); sk = merged_bvh([s for s in skins if s.name in ('skin_head', 'skin_chest')]); full = merged_bvh([Part(mat, P, tri(Q)), *over] + [s for s in skins if s.name in ('skin_head', 'skin_chest')]); fl = fall * (1 + pts / fall * sm(.72, 1, f)); sp = spread * fl
    rows = [(r - .004, y - .010), (r - .004, y + stand * .5), (r - .003, y + stand * .95), (r + .002, y + stand + .002), (r + .009, y + stand - .004)] + [(r + .009 + sp * k, y + stand - .004 - fl * k) for k in (.3, .65, 1.0)]; G = np.zeros((nu, len(rows), 3))
    for i in range(nu):
        rad = v(math.sin(a[i]), 0, -math.cos(a[i]))
        for j, (R, Y) in enumerate(rows):
            p = v(0, Y[i], -.024) + rad * R[i]
            if j < 5:
                h = sk.ray_cast(Vector(v(0, Y[i], -.024) + rad * .12), Vector(-rad), .12)
                if h[0] is not None: k = .12 - h[3] + .003 + .0015 * max(0, j - 2); p = v(0, Y[i], -.024) + rad * max(R[i], min(k, R[i] + .02))
            else:
                h, d, l = outcast(full, p, .9)
                if h is not None and (h - p) @ d > -.004: p = h + d * .0062
            G[i, j] = p
    G[1:-1, 5:] = (G[:-2, 5:] + 2 * G[1:-1, 5:] + G[2:, 5:]) / 4; P2 = np.stack([catmull(G[i], 19) for i in range(nu)], 0); return sheet(P2[::-1], mat, color, thick, wear=wear)
def neckcord(skins, extra, yf, yb, n=60, off=.0022, pw=1.4, span=2.3):
    """a cord lying on the skin round the front of the neck"""
    T_ = merged_bvh([s for s in skins if s.name in ('skin_head', 'skin_chest')] + extra); a = np.linspace(-span, span, n); y = yb + (yf - yb) * ((1 + np.cos(a)) / 2) ** pw; C = []
    for i in range(n): p = v(math.sin(a[i]) * .06, y[i], -.024 + math.cos(a[i]) * .06); h, d, _ = outcast(T_, p, .9); C.append((h if h is not None else p) + d * off)
    C = np.array(C)
    for _ in range(4): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
    d = np.gradient(C, axis=0); N = np.stack([np.sin(a) * .5, 0 * a + .25, np.cos(a)], 1); N -= d * (np.sum(N * d, 1) / np.sum(d * d, 1))[:, None]; return C, N / np.linalg.norm(N, axis=1, keepdims=True)
def roll_neck(per, skins, mat, color, h=.045, th=.012, y0=1.455):
    """a stand-up knitted neck: hugs the skin wherever that is"""
    nu = 64; a = np.linspace(0, 2 * math.pi, nu, endpoint=False); sk = merged_bvh([s for s in skins if s.name in ('skin_head', 'skin_chest')]); rn = np.full(nu, .05)
    for i in range(nu):
        rad = v(math.sin(a[i]), 0, -math.cos(a[i])); yy = y0 + .018 - .040 * (1 - math.cos(a[i])) / 2
        for q in (-.006, h * .5, h): H = sk.ray_cast(Vector(v(0, yy + q, -.024) + rad * .10), Vector(-rad), .1); rn[i] = max(rn[i], .10 - H[3]) if H[0] is not None else rn[i]
    rn = np.minimum(rn, .085); k_ = np.fft.rfft(rn); k_[5:] = 0; rn = np.fft.irfft(k_, nu) + .0035; prof = [(-.004, -.020), (.004, 0), (.008, h * .5), (.004, h), (-.003, h + .004), (-.007, h - .002), (-.008, h * .5)]; prof = catmull(np.array([(p[0], p[1], 0) for p in prof]), 18); fr = (1 - np.cos(a)) / 2
    P = np.stack([np.stack([np.sin(a) * (rn + q[0] + th * .5), y0 + .018 - .040 * fr + q[1], -.024 - np.cos(a) * (rn + q[0] + th * .5)], -1) for q in prof], 1); uv = np.stack(np.meshgrid(a * .056, np.arange(18) * .0055, indexing='ij'), -1).reshape(-1, 2); P = P[::-1]
    return sheet(P, mat, color, .001, closeu=True, uv=uv, wear=.3)
def cuff(per, sd, t, mat, color, r=.034, h=.05, seg=30, rolls=1, thick=.006, fore=True, flat=.0):
    """a cuff or rolled sleeve band round the limb axis at fraction t"""
    a, b = (per.J['el' + sd], per.J['wr' + sd]) if fore else (per.J['sh' + sd], per.J['el' + sd]); d = nrm(b - a); c = a + (b - a) * t; x = nrm(np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (0, 1, 0))); z = np.cross(d, x); th = np.linspace(0, 2 * math.pi, seg, endpoint=False); prof = [(-.006, -h * .5), (0, -h * .5 - .002), (thick, -h * .4), (thick * 1.1, 0), (thick, h * .42), (0, h * .5), (-.008, h * .46)]; prof = catmull(np.array([(p[0], p[1], 0) for p in prof]), 14)
    rr = r * (1 + .035 * np.sin(th * 3 + t * 9) + .02 * np.sin(th * 5)); P = np.stack([c + d * q[1] + (rr + q[0])[:, None] * (np.cos(th)[:, None] * x + np.sin(th)[:, None] * z) + d * (.003 * np.sin(th * 2 + 1))[:, None] for q in prof], 1); uv = np.stack(np.meshgrid(th * r, np.linspace(0, h * 1.3, 14), indexing='ij'), -1).reshape(-1, 2); pt = sheet(P, mat, color, .001, closeu=True, uv=uv, wear=.35)
    if np.sum(pt.N * (pt.P - c - np.outer((pt.P - c) @ d, d))) < 0: pt.F = pt.F[:, ::-1]; pt.N = -pt.N
    return pt
def boots(per, mat, color, sole='#2a2622', shaft=.26, solemat='rubber', q=.0045, target=2600, wide=0):
    out = []
    for s, sd in ((1, 'L'), (-1, 'R')):
        an = per.J['an' + sd]; M = T(an[0], 0, -.02) @ Ry(s * .16); B = Shape().at(M, 'b'); B.cone((0, shaft, -.015), (0, .10, -.02), .056 + wide, .043 + wide * .4, .01); B.ell((0, .055, -.035), (.036, .055, .045), .03); B.cone((0, .065, .02), (0, .048, .11), .040, .036, .035); B.ell((s * .003, .042, .150), (.046, .036, .058), .03); B.box((0, .012, .055), (.043, .02, .135), .014, .012); B.ell((0, shaft + .03, -.015), (.044 + wide, .05, .044 + wide), .006, mode='sub')
        for i in range(4): B.tube([(-.03, .11 + i * .02, .024 - i * .006), (0, .116 + i * .02, .034 - i * .007), (.03, .11 + i * .02, .024 - i * .006)], .0025, .004)
        lo = xf(M, (0, 0, .06)); col = lambda P: mix(np.tile(hexc(color), (len(P), 1)), hexc(sole), sm(.030, .026, P[:, 1])); p = sdfpart(B, (lo[0] - .10, -.012, lo[2] - .18), (lo[0] + .10, shaft + .08, lo[2] + .19), q, target, mat, col, uv=lambda P: np.stack([P[:, 2] + P[:, 0], P[:, 1]], 1), wear=1.0); out.append(p)
    return merge(out)

# ================================================================== hats
def band_r(per, y, th, off=0.0):
    """distance from the head axis (z = -.008) to the skin at height y(th), direction th (0 = front)"""
    d = np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], 1); y = np.broadcast_to(y, th.shape); r = np.full(len(th), .150); c = np.stack([np.zeros_like(y), y, np.full(len(y), -.008)], 1); r = np.linspace(.02, .125, 160); S_ = np.stack([per.grid.sample(c + d * q) for q in r], 1); i = np.argmax(S_ > 0, 1); i = np.where(S_.max(1) <= 0, 159, i); return r[i] + off
def hat(per, prof, mat, color, y0=1.697, tilt=.010, off=.006, seg=72, wob=None, uvr=.095, ex=0, name='hat', close=True, M=np.eye(4)):
    """prof rows: (scale of the head band, extra radius, height)"""
    th = np.linspace(0, 2 * math.pi, seg + 1); R = band_r(per, y0 + tilt * np.cos(th), th, off); k = np.fft.rfft(R[:-1]); k[6:] = 0; R = np.fft.irfft(k, seg); R = np.append(R, R[0]); rows = []
    for sc_, ad, dy in prof: rr = R * sc_ + ad; rows.append(np.stack([np.sin(th) * rr, y0 + tilt * np.cos(th) + dy, -.008 + np.cos(th) * rr], -1))
    P = np.stack(rows, 0)
    if wob: P = wob(P, th, prof)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]); uv = np.stack(np.broadcast_arrays(th[None] * uvr, L[:, None]), -1).reshape(-1, 2); V = xf(M, P.reshape(-1, 3)); Fc = tri(gridfaces(len(prof), seg + 1)); N = vnormals(V, Fc); ctr = v(0, y0, -.008)
    pt = Part(mat, V, Fc, hexc(color) if isinstance(color, str) else color(V), N, uv, ex=ex, bone='head', name=name); m = np.arange(len(prof)); a, b = m * (seg + 1), m * (seg + 1) + seg; n = pt.N[a] + pt.N[b]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; pt.N[a] = pt.N[b] = n; return pt
def densify(prof, n): return [tuple(p) for p in catmull(np.array(prof, float), n)]
def visor(per, mat, color, y0, tilt, off, ln=.065, half=1.05, droop=.35, curve=.016, thick=.004, edge=None):
    nu, nv = 41, 12; a = np.linspace(-half, half, nu); R = band_r(per, y0 + tilt * np.cos(a), a, off); P = np.zeros((nu, nv, 3))
    for j in range(nv): t = j / (nv - 1); e = ln * np.sqrt(np.maximum(0, 1 - (np.abs(a) / (half * 1.02)) ** 2.4)); P[:, j] = np.stack([np.sin(a) * (R + e * t * .55), y0 + tilt * np.cos(a) - droop * e * t - curve * (np.sin(a) / math.sin(min(1.5, half))) ** 2 * (.3 + t), -.008 + np.cos(a) * R + e * t], -1)
    return sheet(P, mat, color, thick, bone='head', wear=.6)

# ================================================================== hair
LINE_A = [0, .5, .85, 1.12, 1.3, 1.52, 1.9, 2.3, math.pi]; LINE_Y = [1.709, 1.706, 1.692, 1.655, 1.632, 1.655, 1.628, 1.585, 1.566]
def hairmask(P, up=0.0, soft=.006):
    a = np.abs(np.arctan2(P[:, 0], P[:, 2] + .012)); y = np.interp(a, LINE_A, LINE_Y) + up; return sm(-soft, soft, P[:, 1] - y + .003 * noise(P[:, 0] * 200, P[:, 1] * 200, P[:, 2] * 200))
def headpart(skins): return next(s for s in skins if s.name == 'skin_head')
def tint_scalp(per, hp, color, k=.85, up=0.0): m = hairmask(hp.P, up) * (shape_pts(per.skin, hp.P, ('ear',)) > .002); hp.C = mix(hp.C, hexc(color), m * k); hp.ex = hp.ex + m * .3; tint_map(per, color, k, up)
def tint_map(per, color, k, up):
    if not getattr(per, 'maps', None): return
    c, h = per.maps; m = (hairmask(per.mapP, up) * k).reshape(c.shape[:2]); per.maps = (np.clip(mix(c / 255.0, hexc(color), m) * 255 + .5, 0, 255).astype(np.uint8), h)
def headhair(per, hp, n, flow, length, cols, up=0.0, ymax=1.76, k=9, lift=(.0015, .007), width=(.006, .011), seed=1, curl=.12, grav=0, hug=1.0, var=.18, extra=None, ear=.004, var2=0):
    dens = lambda c: (hairmask(c, up, .002) > .5) * (c[:, 1] < ymax) * (shape_pts(per.skin, c, ('ear',)) > ear) * (1 if extra is None else extra(c)); R = scatter(hp.P, hp.F, n, dens, seed); rs = np.random.RandomState(seed); L = length(R) if callable(length) else length; paths, N = grow(per.grid, R, flow, L * (1 + (rs.rand(len(R)) - .5) * .4), k, lift, seed, curl, grav, hug); w = width[0] + (width[1] - width[0]) * rs.rand(len(R)); return ribbons(paths, N, w, 'hair', haircolors(len(R), cols, seed, var), 'head')
def brows(per, hp, cols, n=330, ln=.0082, width=.00034, seed=3):
    """single hairs along the painted brow line: upright at the nose, combed out toward the temple"""
    out = []; rs = np.random.RandomState(seed); T_ = bvh(hp.P, hp.F); b = per.p['browshape']
    for q in (1, -1):
        t = rs.rand(n) ** .92; x, yc = brow_line(per, t, q); th = b[5] * np.interp(t, [0, .25, .65, 1], [.75, 1, .8, .25]); e = np.clip(rs.normal(0, .48, n), -1, 1); yy = yc + e * th; P0 = raydrop(T_, np.stack([q * x / 1000, Y0 + yy / 1000, np.full(n, .2)], 1), (0, 0, -1)); dirx = np.interp(t, [0, .15, .5, 1], [.15, .65, 1, 1]); diry = np.interp(t, [0, .15, .45, .7, 1], [1, .9, .35, -.15, -.45]) - e * .45
        d = np.stack([q * dirx, diry, np.zeros(n)], 1) + rs.normal(0, .13, (n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); K = 4; L = ln * (.55 + .7 * rs.rand(n)) * np.interp(t, [0, .3, 1], [.8, 1, .7]); pa = []; Ns = []; P = P0
        for i in range(K): g = per.grid.grad(P, .002); P = P + g * (.0002 + .0013 * (i / 3) ** .8 * (.2 + .8 * rs.rand(n)) - per.grid.sample(P))[:, None]; pa.append(P); Ns.append(g); dd = d - g * np.sum(d * g, 1)[:, None]; P = P + dd * (L / (K - 1))[:, None]
        out.append(ribbons(np.stack(pa, 1), np.stack(Ns, 1), width * (.7 + .6 * rs.rand(n)), 'lash', haircolors(n, cols, seed, .25), 'head', (.9, .12)))
    return merge(out)
def lashes(per, color, ln=.0068, n=34, width=.00042, lower=.42):
    out = []; rs = np.random.RandomState(4)
    for q in (1, -1):
        for up, k in ((1, 1.0), (0, lower)):
            m = n if up else n * 2 // 3; t = np.linspace(-.80, .97, m) + rs.normal(0, .012, m); s_ = 1 if up else -1; p0 = per.lidpt(t, up, q, .01395); c = v(q * EYE[0], EYE[1], EYE[2]); o = p0 - c; o[:, 1] *= .3; o /= np.linalg.norm(o, axis=1, keepdims=True); o = o + np.stack([q * t * .45, 0 * t, 0 * t], 1) + rs.normal(0, .07, (m, 3)); L = ln * k * np.interp(t, [-1, -.4, .5, 1], [.45, .8, 1.1, .95]) * (.75 + .4 * rs.rand(m)); s1 = np.array([[0, 1., 0]]) * s_; w = np.array([0, .4, .75, 1])
            pa = np.stack([p0 + (o * (a * .80 - .1 * a * a) + s1 * (-.10 * a + .62 * a * a)) * L[:, None] for a in w], 1); N = np.zeros_like(pa); N[..., 1] = 1; N[..., 2] = .4; out.append(ribbons(pa, N, np.full(m, width), 'lash', np.tile(hexc(color), (m, 1)), 'head', (1, .15)))
    return merge(out)
def braid(path, r, cols, n=70, twists=7, bone='chest', seed=5, taper=.55, tie='#8a2f28', dens=11):
    C = catmull(path, n); d = np.gradient(C, axis=0); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(d, (0, .15, 1)); s /= np.linalg.norm(s, axis=1, keepdims=True); o = np.cross(s, d); t = np.linspace(0, 1, n); rr = r * np.interp(t, [0, .1, .85, 1], [.9, 1, taper + .15, taper]); base = []; hair = []; rs = np.random.RandomState(seed)
    for i in range(3):
        ph = 2 * math.pi * i / 3 + twists * math.pi * 2 * t; c = C + s * (np.sin(ph) * rr * .62)[:, None] + o * (np.sin(2 * ph) * rr * .34)[:, None]; m_ = 12; cc = haircolors(m_, cols, seed + i, .2); q_ = tubep(c, rr * .60 * (1 + .05 * np.sin(t * 40 + i)), 'lock', cols[0], m_, bone, flat=.82, caps=False); q_.C = np.tile(cc, (n, 1)) * np.repeat(.80 + .28 * np.random.RandomState(seed + i).rand(n), m_)[:, None]; base.append(q_)
        dd = np.gradient(c, axis=0); dd /= np.linalg.norm(dd, axis=1, keepdims=True); a = np.cross(dd, o); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, dd); seg = 14
        for j in range(dens * 3):
            i0 = rs.randint(0, n - seg); w = rs.rand() * 6.28; sl = slice(i0, i0 + seg); an = w + np.linspace(0, .5, seg); N = a[sl] * np.cos(an)[:, None] + b[sl] * np.sin(an)[:, None]; hair.append((c[sl] + N * (rr[sl] * .60 + .0004 + .0035 * rs.rand() ** 3 * np.linspace(.2, 1, seg))[:, None], N))
    H = ribbons(np.stack([h[0] for h in hair]), np.stack([h[1] for h in hair]), np.full(len(hair), .0008), 'lash', haircolors(len(hair), cols, seed, .25), bone, (.9, .3)); 
    # tuft + tie
    e = C[-1]; de = d[-1]; tf = []
    for j in range(26): w = rs.rand() * 6.28; N = s[-1] * math.cos(w) + o[-1] * math.sin(w); k = np.linspace(0, 1, 6)[:, None]; tf.append((e + de * k * .05 * (.7 + .5 * rs.rand()) + N * rr[-1] * (.5 + 1.0 * np.sin(k * 2.2) * rs.rand()), np.tile(N, (6, 1))))
    TT = ribbons(np.stack([h[0] for h in tf]), np.stack([h[1] for h in tf]), np.full(26, .008), 'hair', haircolors(26, cols, seed, .2), bone, (.8, .2)); tie_ = tubep([e - de * .006, e, e + de * .008], [rr[-1] * 1.0, rr[-1] * 1.12, rr[-1] * 1.0], 'cotton', tie, 12, bone); return merge(base), H, merge([TT]), tie_
def sherpa(C, r=.0125, color='#d8c8a8', seed=1, bone=None):
    """curly fleece edging: a lumpy roll with loose curls standing off it"""
    n = int(len(C) * 1.8); q = np.vstack([C, C[:1]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); g = np.linspace(0, L[-1], n, endpoint=False); q = np.stack([np.interp(g, L, q[:, k]) for k in range(3)], 1); sg = 10; t = tubep(q, r, 'fleece', color, sg, bone, close=True, caps=False); c = np.repeat(q, sg, 0); o = t.P - c
    k = noise(t.P[:, 0] * 95 + seed, t.P[:, 1] * 95, t.P[:, 2] * 95) * .30 + noise(t.P[:, 0] * 210, t.P[:, 1] * 210 + seed, t.P[:, 2] * 210) * .24; t.P = c + o * (1 + k)[:, None]; t.N = vnormals(t.P, t.F); t.C = np.clip(t.C * (.94 + .5 * k)[:, None], 0, 1)
    rs = np.random.RandomState(seed); m = n * 3; i = rs.randint(0, len(t.P), m); u = t.N[i]; a = np.cross(u, rs.normal(0, 1, (m, 3))); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(u, a); s_ = np.linspace(0, 1, 5); R = .0021 * (.6 + .8 * rs.rand(m)); pa = np.stack([t.P[i] + a * (R * np.sin(4.2 * x))[:, None] + u * (R * (1 - np.cos(4.2 * x)) * .9)[:, None] + b * (R * x * .8)[:, None] for x in s_], 1)
    return [t, ribbons(pa, np.repeat(u[:, None], 5, 1), np.full(m, .0011), 'lash', haircolors(m, [color, '#fff4dc', '#cbb993'], seed, .1), bone, (.9, .5))]
def furtrim(pts, nrmls, cols, n=8, ln=.022, width=.012, bone=None, seed=2, spread=1.0, k=5, r=.008):
    """woolly pile along a path"""
    rs = np.random.RandomState(seed); m = len(pts); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.cross(nrmls, d); pa = []; Ns = []
    for j in range(n * m):
        i = rs.randint(m); a = (rs.rand() - .5) * math.pi * 1.15 * spread; u = nrmls[i] * math.cos(a) + s[i] * math.sin(a); tw = nrm(u * .55 + d[i] * (rs.rand() - .5) * 1.8 + s[i] * (rs.rand() - .5) * 1.5 + v(0, -.35, 0)); t = np.linspace(0, 1, k)[:, None]; cw = np.cross(tw, u); cw /= np.linalg.norm(cw) + 1e-9; hk = rs.choice((-1, 1)) * (.35 + .5 * rs.rand()); P = pts[i] + u * r + (tw * np.sin(t * 2.3) * .62 + cw * hk * t * t + u * (.34 * t - .62 * t * t)) * ln * (.6 + .7 * rs.rand()); pa.append(P); Ns.append(np.tile(u, (k, 1)))
    return ribbons(np.stack(pa), np.stack(Ns), np.full(len(pa), width) * (.7 + .6 * rs.rand(len(pa))), 'fur', haircolors(len(pa), cols, seed, .12), bone, (.9, .5))
def face_hair(per, skins, brow, lash, lashn=.0068, **kw): hp = headpart(skins); return [brows(per, hp, brow, **kw), lashes(per, lash, lashn)]
def merged_bvh(parts): return bvh(np.vstack([p.P for p in parts]), np.vstack([p.F + o for p, o in zip(parts, np.cumsum([0] + [len(p.P) for p in parts]))]))

# ================================================================== props
def handle(per, sd):
    G = per.grip(sd); ax = G[:3, 0] * (1 if G[1, 0] > 0 else -1); return G[:3, 3], nrm(ax), 'wr' + sd
def staff_pts(c, ax, y0, y1, n=40, bend=.008, seed=1): t = np.linspace((y0 - c[1]) / ax[1], (y1 - c[1]) / ax[1], n); P = c + ax * t[:, None]; w = np.stack([noise(t * 3 + seed, t * 0, t * 0), t * 0, noise(t * 3 + 9 + seed, t * 0 + 4, t * 0)], 1); fade = np.minimum(1, np.abs(t) * 6)[:, None]; return P + w * bend * fade

def bev(per, skins, meta):
    hp = headpart(skins); body = body_collider(per); cl = []; ot = []
    sP, sQ, sf = trousers(per, 'linen', '#b9a27c', off=.014, topy=1.02, bot=.30, wide=.035, colliders=[body], dirt=('#7d6a4a', .5)); cl.append(sf())
    tP, tQ, tf = top(per, 'rib', '#e9dcc3', off=.006, armhole=.125, hem=.93, neck=(1.372, 1.465), colliders=[body], shrink=-.02, frames=20, target=6000, bend=1, thick=.0025); cl.append(tf())
    shirt = top(per, 'tropic', '#f2d9c0', off=.020, tu=.80, hem=.80, neck=(1.44, 1.482, .076), gap=lambda y: .045 + .055 * sm(1.42, .95, y), colliders=[body, (sP, sQ), (tP, tQ)], shrink=-.045, frames=50, target=17000, bend=.35, flare=.02, boxy=.012); cl.append(shirt[2]())
    cl.append(shirt_collar(per, *shirt[:2], skins, 'tropic', '#eed3b8', open_=.72, stand=.014, fall=.050, spread=.7, pts=.022))
    # bare shins, canvas shoes
    legs = per.skin.eval((-.2, .06, -.12), (.2, .36, .1), .004, ('shin', 'thigh')); P, Q = legs.mesh(); P, Q = decimate(P, Q, 2600); C, R = paint_skin(per, P, legs.grad(P), dict(meta['tone'], spots=.3)); ot.append(Part('skin', P, Q, C, legs.grad(P), ex=R, name='skin_leg')); ot.append(boots(per, 'canvas', '#5b7f86', sole='#e6dcc8', shaft=.072))
    # hat: frayed straw, wide drooping brim, cloth band
    rs = np.random.RandomState(4)
    def wob(P, th, prof):
        r = np.array([p[1] for p in prof]); w = sm(.0, .11, r)[:, None]; P = P.copy(); P[..., 1] += w * (.016 * np.sin(th * 2 + .8) + .010 * np.sin(th * 3 + 2) - .014 * np.cos(th * 2)) + .0012 * noise(P[..., 0] * 90, P[..., 1] * 90, P[..., 2] * 90); return P
    prof = densify([(.02, 0, .098), (.35, 0, .101), (.66, 0, .092), (.86, 0, .070), (.97, 0, .036), (1.0, 0, .006), (1.0, .010, -.003), (1.0, .040, -.004), (1.0, .080, -.012), (1.0, .118, -.026), (1.0, .140, -.036)], 46)
    under = [(a, b, c - .0035) for a, b, c in prof[::-1]]; col = lambda V: mix(np.tile(hexc('#d8b676'), (len(V), 1)), hexc('#a87f45'), np.clip(sm(.0, .5, fbm(V, 14, 4, 3)) * .8 + .5 * np.exp(-np.abs(V[:, 1] - 1.705) / .012), 0, 1)); H0 = dict(y0=1.700, tilt=.014, off=.013)
    ot += [hat(per, prof, 'straw', col, wob=wob, **H0), hat(per, under, 'straw', lambda V: col(V) * .8, wob=wob, **H0), hat(per, densify([(.95, .000, .040), (.965, .004, .036), (.985, .005, .024), (1.0, .004, .010), (.99, .001, .004)], 12), 'cotton', '#b5533c', **H0)]
    th = np.linspace(0, 6.28, 90, endpoint=False); R = band_r(per, 1.7 + .014 * np.cos(th), th, .013); fr = []; fn = []
    for i in range(260): a = rs.rand() * 6.28; r0 = np.interp(a, th, R) + .137; k = np.linspace(0, 1, 4)[:, None]; dd = v(math.sin(a), 0, math.cos(a)); p0 = v(0, 1.700 + .014 * math.cos(a) - .036 + .016 * math.sin(a * 2 + .8) + .010 * math.sin(a * 3 + 2) - .014 * math.cos(a * 2), -.008) + dd * r0; fr.append(p0 + (dd * .8 + v(rs.randn() * .6, -.5 + rs.randn() * .3, rs.randn() * .6)) * k * .014 * (.5 + rs.rand()) * (.35 if math.cos(a) > .55 else 1)); fn.append(np.tile(v(0, 1, 0), (4, 1)))
    ot.append(ribbons(np.stack(fr), np.stack(fn), np.full(260, .006), 'fur', haircolors(260, ['#d8b676', '#b48d52'], 2), 'head', (1, .5)))
    # hair: silver blonde, drawn back, braid over the left shoulder
    cols = ['#d3c6ae', '#eee6d4', '#ab9c84', '#dfcda8']; tint_scalp(per, hp, '#a3957e', .8); tgt = v(.02, 1.575, -.105)
    ot.append(headhair(per, hp, 1500, lambda P, N, t: nrmr(tgt + v(0, .02, 0) - P) * (.25 + t) + v(0, -.12, -1.3 * (1 - t)), lambda R: .05 + .6 * np.linalg.norm(R - tgt, axis=1), cols, ymax=1.715, lift=(.002, .010), seed=2, curl=.10, extra=lambda c: c[:, 2] < .042))
    wisps = headhair(per, hp, 34, lambda P, N, t: v(0, -1, -.05) + N * .1, .10, cols, ymax=1.70, lift=(.004, .010), seed=8, curl=.12, hug=.8, width=(.002, .004), k=14, extra=lambda c: (c[:, 2] > -.01) * (c[:, 2] < .035) * (np.abs(c[:, 0]) > .062)); ot.append(wisps)
    S1 = merged_bvh(cl); pth = [(.035, 1.575, -.100), (.075, 1.535, -.085), (.100, 1.505, -.040), (.108, 1.485, .020), (.100, 1.440, .085), (.092, 1.380, .130), (.090, 1.310, .150), (.094, 1.245, .150)]; pp = []
    for p in pth: h = S1.find_nearest(Vector(p)); n_ = np.array(h[1]); d = (np.array(p) - np.array(h[0])) @ n_; pp.append(np.array(p) + n_ * max(0, .032 - d) if p[1] < 1.52 else np.array(p))
    ot += braid(pp, .019, cols, bone=None, tie='#3f7f86'); ot += face_hair(per, skins, ['#a08c70', '#c4b69c'], meta['eyes']['lash'])
    # shell necklace
    C, N = [q[::-1] for q in neckcord(skins, [cl[1]], 1.392, 1.500, 44)]; ot.append(tubep(C, .0012, 'rope', '#7a5a3a', 6)); sh = []
    for i in range(11, 34, 2):
        big = 1 + .8 * math.exp(-((i - 21.5) / 4) ** 2); d = nrm(C[min(43, i + 1)] - C[i - 1]); M = frame(nrm(np.cross(N[i], d)) , nrm(N[i]), d, C[i] + N[i] * .0025) @ S(big); q = Part('shell', *_shell(.0052)); q.P = xf(M, q.P); q.N = vnormals(q.P, q.F); up_ = np.sum(q.N @ N[i]) > 0; q.F = q.F if up_ else q.F[:, ::-1]; q.N = q.N if up_ else -q.N; q.C[:] = hexc(['#efe3d2', '#e3bfa4', '#cfa68c', '#f3ece0'][i // 2 % 4]); q.uv = q.P[:, :2]; sh.append(q)
    ot.append(merge(sh))
    # staff: driftwood, a glass net float lashed on top
    c, ax, bn = handle(per, 'L'); P = staff_pts(c, ax, .012, 1.60, 46, .020); r = np.interp(np.linspace(0, 1, 46), [0, .5, .9, 1], [.0125, .0150, .0165, .020]) * (1 + .10 * noise(np.arange(46) * .7, np.zeros(46), np.zeros(46))); ot.append(tubep(P, r, 'wood', '#b3a48c', 12, bn, uvs=1))
    e = P[-1] + ax * .062; ot += [lathe([(.058 * math.sin(a) + 1e-4, -.058 * math.cos(a)) for a in np.linspace(0, math.pi, 22)], 'glass', '#5fb5a0', T(*e), 36, bn)]
    net = []
    for i in range(8):
        for sg in (1, -1): a = np.linspace(.15, math.pi - .25, 20); ph = i * math.pi / 4 + sg * a * .8; net.append(tubep(e + np.stack([np.sin(a) * np.sin(ph), np.cos(a) * -1, np.sin(a) * np.cos(ph)], 1) * .0600, .0013, 'rope', '#c9b58c', 5, bn))
    k = np.linspace(0, 1, 60); a = k * 6.28 * 8; ctr = P[-1] - ax * .055 + ax * .062 * k[:, None]; net.append(tubep(ctr + np.stack([np.cos(a), a * 0, np.sin(a)], 1) * .0215, .0028, 'rope', '#c9b58c', 7, bn)); ot.append(merge(net)); return cl, ot
def nrmr(a): return a / (np.linalg.norm(a, axis=1, keepdims=True) + 1e-9)
def _shell(r):
    th = np.linspace(-1.15, 1.15, 13); k = np.linspace(.12, 1, 6); P = np.stack([np.stack([np.sin(th) * r * q * 1.15, .0034 * math.sin(q * 2.6) * (1 + .22 * np.cos(th * 22)), np.cos(th) * r * q - r * .4], -1) for q in k], 0); return P.reshape(-1, 3), tri(gridfaces(6, 13))[:, ::-1]

def thibodeaux(per, skins, meta):
    hp = headpart(skins); body = body_collider(per); cl = []; ot = []
    sP, sQ, sf = top(per, 'flannel', '#d9b9a4', off=.013, tf={'L': .50, 'R': .42}, hem=.88, neck=(1.447, 1.486, .071), gap=lambda y: .030 * sm(1.385, 1.44, y) + .012 * (y > 1.385), slim=dict(L=.052, R=.052), pinx=lambda p: .8 * (np.abs(p[:, 0]) < .055) * (p[:, 1] > 1.37) * (p[:, 2] > 0), colliders=[body], shrink=-.085, frames=50, target=17000, bend=.45, boxy=.008); shirt = sf(); cl.append(shirt)
    for sd, t in (('L', .47), ('R', .39)): cl.append(cuff(per, sd, t, 'flannel', '#c7a893', r=.045, h=.050, thick=.007)); cl.append(cuff(per, sd, t + .045, 'flannel', '#b99a86', r=.043, h=.030, thick=.006))
    P, Q, f = trousers(per, 'denim', '#566a80', off=.018, topy=1.075, bot=.265, wide=.012, tucked=True, colliders=[body, (sP, sQ)], shrink=-.05, target=10000, dirt=('#7a6a4c', .55)); den = f(); cl.append(den)
    TT = torso_only(per, np.vstack([sP, P]), np.vstack([tri(sQ), tri(Q) + len(sP)]), .115); dk, br = '#4f647b', '#b98a3c'
    bib = lambda u, w: (((u - .5) * 2) * (.128 - .040 * sm(0, 1, w)) , 1.020 + .300 * w); ot.append(patch(TT, bib, 30, 34, 'denim', dk, .010, .004, wear=.9)); ot.append(patch(TT, lambda u, w: ((u - .5) * .128, 1.185 + .105 * w), 18, 16, 'denim', '#5d748b', .0155, .003, wear=1)); ot.append(patch(TT, lambda u, w: ((u - .5) * .128, 1.268 + .026 * w), 18, 6, 'denim', dk, .0190, .003, wear=1)); ot.append(patch(TT, lambda u, w: ((u - .5) * 2 * .142, 1.012 + .050 * w), 34, 8, 'denim', dk, .0165, .004, wear=1))
    ot.append(patch(TT, lambda u, w: (((u - .5) * 2) * (.130 - .075 * w ** .8), 1.015 + .23 * w), 30, 22, 'denim', dk, .013, .004, side=-1, wear=.9))
    fist = per.grip('L')[:3, 3]; straps = []
    for q in (1, -1):
        ot.append(strap(TT, [(q * .070, 1.312, .16), tuple(fist) if q > 0 else (q * .078, 1.38, .13), (q * .083, 1.455, .05), (q * .078, 1.478, -.02), (q * .062, 1.42, -.12), (q * .035, 1.32, -.14), (q * .018, 1.235, -.14)], .034, 'denim', dk, .007, 60, wear=.9, free=fist if q > 0 else None)); straps.append(ot[-1])
        h = TT.ray_cast(Vector((q * .070, 1.304, .5)), Vector((0, 0, -1))); c = np.array(h[0]) + v(0, 0, .021); a = np.linspace(0, 6.28, 25)[:-1]; ot.append(tubep(c + np.stack([.021 * np.cos(a) * (1 - .25 * (np.sin(a) > 0) * np.sin(a)), .017 * np.sin(a), .0015 * np.cos(a * 2)], 1), .0019, 'brass', br, 8, close=True, caps=False)); ot.append(button(c + v(0, -.004, .001), (0, 0, 1), .0085, 'brass', br))
        ot.append(buttons(TT, [(q * .135, 1.055)], .0085, 'brass', br, .017))
    ot.append(boots(per, 'rubber', '#4a4a35', shaft=.30, sole='#24221a', wide=.024))
    cl.append(shirt_collar(per, sP, sQ, skins, 'flannel', '#cfae99', open_=.50, stand=.024, fall=.042, spread=.55, pts=.020, over=straps))
    # cap: waxed duck cloth, stained, with lures hooked in the band
    H0 = dict(y0=1.688, tilt=.008, off=.006); cc = lambda V: mix(np.tile(hexc('#6d6a45'), (len(V), 1)), hexc('#3d3a26'), np.clip(.9 * np.exp(-np.maximum(V[:, 1] - 1.690, 0) / .010) + sm(.0, .45, fbm(V, 20, 4, 2)) * .5, 0, 1)); prof = densify([(.02, 0, .0735), (.35, 0, .0735), (.68, 0, .068), (.88, 0, .054), (.975, .001, .030), (1.0, .001, .004), (.995, 0, -.004), (.96, 0, -.003)], 34)
    def cw(P, th, prof): P = P.copy(); y = P[..., 1] - 1.688; P[..., 1] += np.where(y > .02, .006 * np.cos(th) * sm(.02, .07, y), 0); k = 1 - .010 * np.abs(np.sin(th * 3)) ** .25 * 0 - .012 * np.exp(-(np.abs(((th / (math.pi / 3)) + .5) % 1 - .5) / .035) ** 2); P[..., 0] *= k; P[..., 2] = (P[..., 2] + .008) * k - .008; return P
    ot += [hat(per, prof, 'canvas', cc, wob=cw, **H0), visor(per, 'canvas', '#5f5c3b', 1.688, .008, .006, .068, 1.05, .38, .020, .0045), hat(per, densify([(1.0, .000, .019), (1.0, .0035, .014), (1.0, .0035, .002), (1.0, .000, -.004)], 8), 'canvas', '#4a4730', **H0)]
    for a, c1, c2 in ((.75, '#c8452f', '#e9d9a8'), (1.15, '#2f7f86', '#d9e0c0'), (-.95, '#d8a32e', '#3a2a20')):
        r = band_r(per, np.array([1.700]), np.array([a]), .016)[0]; c = v(math.sin(a) * r, 1.702, -.008 + math.cos(a) * r); n = v(math.sin(a), .1, math.cos(a)); sd = nrm(np.cross((0, 1, 0), n)); ln = [c + sd * (k - .5) * .034 + n * .003 * math.sin(k * 3.1) for k in np.linspace(0, 1, 9)]; ot.append(tubep(ln, [.0012, .003, .0044, .0050, .0050, .0044, .0034, .0024, .0012], 'paint', c1, 9, 'head')); hk = np.linspace(0, 4.2, 12); ot.append(tubep(ln[4] + np.outer(np.cos(hk) - 1, sd) * .005 + np.outer(np.sin(hk), (0, -1, 0)) * .010, .0007, 'metal', '#c8c8c0', 5, 'head'))
        ot.append(furtrim(np.array(ln[-2:]), np.tile(n, (2, 1)), [c2, c1], 6, .016, .006, 'head', 3, .5, r=.001))
    # white hair, full beard, moustache
    w = ['#e9e5dc', '#cfc9bd', '#b7b0a3', '#f4f1ea']; tint_scalp(per, hp, '#8f857a', .55); ot.append(headhair(per, hp, 750, lambda P, N, t: v(0, -.75, -.7) + N * .3 * t, .022, w, ymax=1.70, k=5, lift=(.003, .008), seed=4, curl=.6, width=(.005, .009)))
    ot += beardy(per, hp, w, 1700, .042, seed=5); ot += face_hair(per, skins, w, meta['eyes']['lash'], .0050, n=420, ln=.0125, width=.00042)
    # cane pole with line and bobber
    c, ax, bn = handle(per, 'R'); P = staff_pts(c, ax, .012, 2.05, 60, .006, 5); t = np.linspace(0, 1, 60); kn = np.exp(-((((t * 11) % 1) - .5) / .06) ** 2); ot.append(tubep(P, (.0125 - .006 * t) * (1 + .13 * kn), 'wood', np.repeat(np.vstack([mix(hexc('#b99654'), hexc('#6f5227'), k * .7) for k in kn]), 10, 0) if False else '#b99654', 10, bn)); a = np.linspace(0, 6.28 * 7, 120); k = np.linspace(.62, .80, 120); base = np.stack([np.interp(k, t, P[:, i]) for i in range(3)], 1); ot.append(tubep(base + np.stack([np.cos(a), a * 0, np.sin(a)], 1) * .0105, .0006, 'cotton', '#e8e4d8', 4, bn)); bp = base[-1] + v(-.004, -.06, .018)
    ot.append(tubep([base[-1] + v(0, 0, .010), bp + v(0, .03, 0), bp], .0005, 'cotton', '#e8e4d8', 4, bn)); ot.append(lathe([(1e-4, -.017), (.009, -.013), (.0135, -.004), (.0135, 0)], 'paint', '#efe9dc', T(*bp), 18, bn)); ot.append(lathe([(.0135, 0), (.0130, .005), (.008, .013), (.0025, .017), (.0018, .030), (1e-4, .031)], 'paint', '#c2382a', T(*bp), 18, bn))
    return cl, ot
def beardy(per, hp, cols, n, ln, seed=5, short=False, mustn=640, greyer=None):
    """grown from the painted beard mask, combed down and out of the way of the closed mouth"""
    ys, mw = per.ys, 24.5 * per.p['mouth_w']; noear = lambda c: shape_pts(per.skin, c, ('ear',)) > .003
    def part(n, dens, flow, L, k, lift, wd, sd, curl, hug, mat='hair', tp=(.8, .3), grav=.4):
        R = scatter(hp.P, hp.F, n, lambda c: dens(c) * noear(c), sd); L = L(R) if callable(L) else np.full(len(R), L); rs = np.random.RandomState(sd); P, N = grow(per.grid, R, flow, L * (.75 + .5 * rs.rand(len(R))), k, lift, sd, curl, grav, hug); N = N * (1, .25, 1) + (0, .12, .40); N /= np.linalg.norm(N, axis=2, keepdims=True); C = haircolors(len(R), cols, sd, .16)       # light the beard as one mass, not each strand under the chin
        if greyer: C = mix(C, hexc(greyer), .75 * (np.exp(-((np.abs(R[:, 0]) - .011) / .008) ** 2) * (R[:, 1] < Y0 - .078) * rs.rand(len(R)) + .5 * (rs.rand(len(R)) < .16)))
        return ribbons(P, N, rs.uniform(*wd, len(R)), mat, C, 'head', tp)
    mm = lambda c: (c[:, 1] - Y0) * 1000
    beard = lambda c: beard_mask(per, c) * ((mm(c) < ys - 9) | (np.abs(c[:, 0]) > (mw + 1) / 1000)); must = lambda c: beard_mask(per, c) * (mm(c) > ys + 3.6 - 3 * (np.abs(c[:, 0]) * 1000 / mw) ** 2) * (np.abs(c[:, 0]) < .031)
    down = lambda P, N, t: np.stack([P[:, 0] * -5, -1 + 0 * P[:, 0], .12 + 0 * P[:, 0]], 1) + N * (.75 - .65 * t); side = lambda P, N, t: np.stack([np.clip(P[:, 0] / .009, -1, 1) * (.45 + 18 * np.abs(P[:, 0])), -.80 - .5 * t + 0 * P[:, 0], .1 + 0 * P[:, 0]], 1) + N * (.45 - .5 * t)
    if short:
        Lb = lambda R: ln * np.interp(np.abs(R[:, 0]), [0, .03, .06], [1.1, 1, .6]); out = [part(n, beard, down, Lb, 4, (.0008, .0035), (.0005, .0009), seed, .55, .25, 'lash', (.9, .2)), part(mustn, must, side, ln * .72, 4, (.0006, .0028), (.0005, .0008), seed + 1, .3, .4, 'lash', (.9, .2))]
        return merge(out)
    Lb = lambda R: ln * np.interp(np.abs(R[:, 0]), [0, .03, .06], [1.25, 1, .45]) * np.interp(R[:, 1], [1.53, 1.56, 1.62], [1.0, 1.0, .5]); Lm = lambda R: .0145 + .016 * (np.abs(R[:, 0]) / .03)
    a = merge([part(n, beard, down, Lb, 7, (.002, .013), (.004, .008), seed, .55, .25), part(mustn, must, side, Lm, 6, (.002, .0060), (.003, .0055), seed + 1, .25, .5)])
    f = merge([part(n // 3, beard, down, lambda R: Lb(R) * 1.12, 6, (.006, .016), (.0006, .0010), seed + 5, .7, .2, 'lash', (.9, .2)), part(mustn, must, side, Lm, 5, (.003, .0075), (.0006, .0009), seed + 6, .3, .45, 'lash', (.9, .2))])
    a.aomin = f.aomin = .62; return a, f

def sigrun(per, skins, meta):
    hp = headpart(skins); body = body_collider(per); cl = []; ot = []
    P, Q, f = trousers(per, 'canvas', '#4a4b45', off=.014, topy=1.0, bot=.225, wide=.004, tucked=True, colliders=[body], dirt=('#2d2c28', .4)); cl.append(f())
    sP, sQ, sf = top(per, 'nordic', '#ffffff', off=.016, tf=.90, hem=.885, neck=(1.458, 1.494, .074), colliders=[body, (P, Q)], shrink=-.055, frames=45, target=18000, bend=2.2, mass=.4, thick=.005, wear=.35, h=.009); sw = sf(); cl.append(sw)
    cl.append(roll_neck(per, skins, 'rib', '#24384c', h=.046, y0=1.450)); 
    for sd in 'LR': cl.append(cuff(per, sd, .895, 'rib', '#24384c', r=.031, h=.060, thick=.005))
    hipb = hem_band(per, sP, sQ, 'rib', '#24384c')
    if hipb: cl.append(hipb)
    vP, vQ, vf = top(per, 'leather', '#7a4f30', off=.030, armhole=.150, hem=.90, neck=(1.425, 1.480), gap=lambda y: .052 + .030 * sm(1.40, 1.0, y), colliders=[(sP, sQ)], shrink=-.02, frames=25, target=9000, bend=5, mass=.6, thick=.006, wear=.9, flare=.012); vest = vf(); cl.append(vest)
    # shearling along every edge of the vest
    ed, b = edge_dist(vP, vQ, .02); N = vnormals(vP, vQ); ix = loops(b)
    for i, l in enumerate(ix):
        C = vP[l]; C = np.stack([np.convolve(np.pad(C[:, k], 2, mode='wrap'), np.ones(5) / 5, 'valid') for k in range(3)], 1); n_ = N[l]; ot += sherpa(C + n_ * .003, seed=i + 2)
    VT = torso_only(per, vP, tri(vQ))
    for y in ():
        for q in (-1,): h = VT.ray_cast(Vector((q * .108, y, .5)), Vector((0, 0, -1))); c = np.array(h[0]) + v(0, 0, .006) if h[0] else None; ot.append(tubep([c + v(-.020, -.004, .006), c + v(0, 0, .009), c + v(.020, .004, .006)], [.004, .0060, .004], 'wood', '#cdb78f', 8)) if c is not None else None
    ot.append(boots(per, 'leather', '#4c3221', shaft=.27, wide=.016))
    # knitted hat with a turned brim and pompom
    H0 = dict(y0=1.688, tilt=.012, off=.0125); ot += [hat(per, densify([(.03, 0, .100), (.30, 0, .098), (.60, 0, .086), (.84, 0, .060), (.96, 0, .030), (1, 0, .004)], 26), 'knit', '#b8862f', **H0), hat(per, densify([(1.0, -.004, .036), (1.0, .003, .038), (1.0, .0075, .032), (1.0, .0085, .012), (1.0, .0070, -.008), (1.0, .001, -.012), (.985, -.004, -.006)], 18), 'rib', '#a87526', **H0)]
    rs = np.random.RandomState(3); pc = v(0, 1.800, -.012); U = rs.randn(420, 3); U /= np.linalg.norm(U, axis=1, keepdims=True); k = np.linspace(.25, 1, 4)[None, :, None]; pp = pc + U[:, None] * k * .031 * (1 + .25 * rs.rand(420, 1, 1)); ot.append(ribbons(pp, np.repeat(np.cross(U, rs.randn(420, 3))[:, None], 4, 1), np.full(420, .011), 'fur', haircolors(420, ['#efe6d2', '#d9ccb0', '#c99a45'], 2), 'head', (.6, 1)))
    # blond, two braids to the front
    cols = ['#cf9f60', '#e6c391', '#a4763f', '#dbb177']; tint_scalp(per, hp, '#b18f58', .8); tg = lambda P: np.stack([np.sign(P[:, 0]) * .062, np.full(len(P), 1.580), np.full(len(P), -.045)], 1)
    ot.append(headhair(per, hp, 1700, lambda P, N, t: nrmr(tg(P) - P) * (.25 + t) + v(0, -.15, -1.3 * (1 - t)), lambda R: .035 + .7 * np.linalg.norm(R - tg(R), axis=1), cols, ymax=1.712, lift=(.002, .010), seed=3, curl=.10, extra=lambda c: c[:, 2] < .042)); ot.append(headhair(per, hp, 30, lambda P, N, t: v(0, -1, -.05) + N * .12, .085, cols, ymax=1.70, lift=(.003, .008), seed=9, curl=.12, hug=.8, width=(.002, .004), k=14, extra=lambda c: (c[:, 2] > -.01) * (c[:, 2] < .035) * (np.abs(c[:, 0]) > .062)))
    S1 = merged_bvh(cl); 
    for q in (1, -1):
        pth = [(q * .066, 1.590, -.045), (q * .074, 1.545, -.030), (q * .088, 1.500, .010), (q * .094, 1.450, .070), (q * .088, 1.370, .115), (q * .082, 1.290, .135), (q * .084, 1.215, .140)]; pp = []
        for p in pth: h = S1.find_nearest(Vector(p)); n_ = np.array(h[1]); d = (np.array(p) - np.array(h[0])) @ n_; pp.append(np.array(p) + n_ * max(0, .031 - d) if p[1] < 1.53 else np.array(p))
        ot += braid(pp, .0165, cols, bone=None, seed=6 + q, tie='#a8362c')
    ot += face_hair(per, skins, ['#a07c4c', '#7f5f38'], meta['eyes']['lash'])
    # enamel mug
    c, ax, bn = handle(per, 'R'); pn = per.hand['R'][:3, 2]; ax = v(0, 1, 0); pn = nrm(pn * (1, 0, 1)); m = c + pn * .062 + v(0, -.004, 0); M = T(*m); r, h = .042, .044; col = lambda P: np.where((P[:, 1:2] > h - .004) , hexc('#1d2a38'), hexc('#e8e6de')); 
    ot.append(lathe(densify([(1e-3, -h + .003), (r * .8, -h + .003), (r * .95, -h), (r, -h + .006), (r, 0), (r, h - .004), (r + .002, h), (r - .001, h + .001), (r - .003, h - .004), (r - .003, 0)], 40), 'paint', '#e8e6de', M, 36, bn)); ot[-1].C = col(ot[-1].P - m); ot.append(lathe([(1e-4, h - .012), (r - .003, h - .012)], 'paint', '#2a160c', M, 30, bn)); hd = [m - pn * (r - .002) + v(0, .028, 0), m - pn * (r + .016) + v(0, .030, 0), m - pn * (r + .026) + v(0, .012, 0), m - pn * (r + .025) + v(0, -.014, 0), m - pn * (r + .012) + v(0, -.028, 0), m - pn * (r - .002) + v(0, -.026, 0)]; ot.append(tubep(catmull(hd, 26), .0042, 'paint', '#e8e6de', 8, bn, flat=1.4)); meta['steam'] = [float(x) for x in m + v(0, h, 0)]
    return cl, ot
def loops(b):
    nx = {}; [nx.setdefault(int(i), []).append(int(j)) or nx.setdefault(int(j), []).append(int(i)) for i, j in b]; seen = set(); out = []
    for s in nx:
        if s in seen: continue
        l = [s]; seen.add(s); c = s
        while True:
            n = [k for k in nx[c] if k not in seen]
            if not n: break
            c = n[0]; seen.add(c); l.append(c)
        if len(l) > 20: out.append(np.array(l))
    return out
def hem_band(per, P, Q, mat, color, h=.05):
    ed, b = edge_dist(P, Q, .02); L = [l for l in loops(b) if P[l][:, 1].max() < 1.0 and np.ptp(P[l][:, 0]) > .2]
    if not L: return None
    C = P[L[0]]; c = C.mean(0); a = np.arctan2(C[:, 0] - c[0], C[:, 2] - c[2]); th = np.linspace(-math.pi, math.pi, 72, endpoint=False); o = np.argsort(a); r = np.interp(th, a[o], np.hypot(C[:, 0] - c[0], C[:, 2] - c[2])[o], period=2 * math.pi); y = np.interp(th, a[o], C[o, 1], period=2 * math.pi); r = np.real(np.fft.ifft(np.fft.fft(r) * (np.abs(np.fft.fftfreq(72, 1 / 72)) < 7))); y = np.real(np.fft.ifft(np.fft.fft(y) * (np.abs(np.fft.fftfreq(72, 1 / 72)) < 4))); prof = [(-.004, .012), (.002, .010), (.002, -.01), (-.004, -h * .7), (-.010, -h), (-.016, -h + .004)]
    G = np.stack([np.stack([c[0] + np.sin(th) * (r + q[0]), y + q[1], c[2] + np.cos(th) * (r + q[0])], -1) for q in catmull(np.array([(p[0], p[1], 0) for p in prof]), 14)], 1); uv = np.stack(np.meshgrid((th + math.pi) * .16, np.linspace(0, h, 14), indexing='ij'), -1).reshape(-1, 2); pt = sheet(G, mat, color, .002, closeu=True, uv=uv, wear=.3)
    if np.sum(pt.N * ((pt.P - c) * (1, 0, 1))) < 0: pt.F = pt.F[:, ::-1]; pt.N = -pt.N
    return pt

def mei(per, skins, meta):
    hp = headpart(skins); body = body_collider(per); cl = []; ot = []
    P, Q, f = trousers(per, 'cotton', '#23252c', off=.012, topy=1.02, bot=.085, wide=.022, colliders=[body]); cl.append(f())
    tP, tQ, tf = top(per, 'cotton', '#1f2127', off=.007, tu=.55, hem=.95, neck=(1.415, 1.480), colliders=[body], shrink=-.03, frames=20, target=6000, bend=.8, thick=.0025); cl.append(tf())
    gap = lambda y: np.interp(y, [.90, 1.06, 1.20, 1.40], [.012, .010, .030, .062]); hP, hQ, hf = top(per, 'waves', '#ffffff', off=.020, tf={'L': .30, 'R': .42}, slim=dict(L=.066, R=.064), hem=.80, neck=(1.425, 1.478), gap=gap, colliders=[body, (P, Q), (tP, tQ)], shrink=-.06, frames=50, target=18000, bend=.5, flare=.020, boxy=.010, pinx=lambda p: .35 * (np.abs(p[:, 1] - 1.075) < .02), wear=.35); cinch_cloth(per, hP, 1.078, .036, .020); happi = hf(); cl.append(happi); HT = torso_only(per, hP, tri(hQ), .06)
    # wide black collar band down both fronts
    for q in (1, -1): cl.append(strap(HT, [(0, 1.487, -.105), (q * .045, 1.488, -.085), (q * .072, 1.470, -.030), (q * .078, 1.440, .035), (q * .066, 1.360, .11), (q * .040, 1.22, .13), (q * .020, 1.08, .13), (q * .018, .95, .13), (q * .020, .815, .14)], .046, 'linen', '#191c26', .0095, 80, .004, 6, wear=.5))
    # sash
    a = np.linspace(0, 2 * math.pi, 80, endpoint=False); W = []
    for y, bl in ((1.045, 0), (1.054, 1), (1.066, 1.2), (1.078, .8), (1.090, 1.2), (1.102, 1), (1.110, 0)): W.append((cinch(per, y, a, .0275), bl, y))
    R = np.max([w[0] for w in W], 0); R = np.real(np.fft.ifft(np.fft.fft(R) * (np.abs(np.fft.fftfreq(80, 1 / 80)) < 6))) + .006; G = np.stack([np.stack([np.sin(a) * (R + .005 * bl), y + .004 * np.sin(a * 2 + 1), np.cos(a) * (R + .005 * bl)], -1) for _, bl, y in W], 1); ot.append(sheet(G, 'linen', '#b03a2e', .004, closeu=True, wear=.6)); f0 = v(.045, 1.078, R[int(80 * math.atan2(.045, .12) / 6.283)] + .004)
    kn = Shape().at(T(*f0), 'k'); kn.ell((0, 0, .006), (.022, .018, .013), .0); kn.cone((-.022, .006, .002), (.020, -.008, .012), .010, .009, .006); ot.append(sdfpart(kn, f0 - .05, f0 + .05, .0022, 1400, 'linen', '#b03a2e'))
    for dx, ln in ((-.010, .15), (.014, .19)): C = np.stack([np.linspace(f0[0], f0[0] + dx * 2.4, 14), np.linspace(f0[1] - .008, f0[1] - ln, 14), f0[2] + .008 + .006 * np.sin(np.linspace(0, 5, 14))], 1); w = np.linspace(-.5, .5, 5) * .034; ot.append(sheet(C[:, None] + np.stack([w, w * 0, .004 * np.cos(w * 180)], 1)[None], 'linen', '#b03a2e', .003, wear=.7))
    ot.append(boots(per, 'canvas', '#26282e', sole='#d9d2c2', shaft=.085))
    # hair: black, swept up into a bun, fringe; red cord headband
    cols = ['#17131a', '#241d22', '#100d12', '#2e2529']; tint_scalp(per, hp, '#17131a', .97); top_ = v(0, 1.752, -.070)
    def up(P, N, t): d = nrmr(top_ - P); return d
    ot.append(headhair(per, hp, 1700, up, lambda R: .02 + 1.02 * np.linalg.norm(R - top_, axis=1), cols, lift=(.002, .011), seed=3, curl=.06, k=9, var=.12)); ot.append(headhair(per, hp, 700, up, lambda R: .02 + .9 * np.linalg.norm(R - top_, axis=1), cols, lift=(.008, .014), seed=13, curl=.06, k=9, var=.12))
    ot.append(headhair(per, hp, 150, lambda P, N, t: np.stack([np.sign(P[:, 0] - .012) * .35 + 0 * P[:, 0], -1 + 0 * P[:, 0], .5 - .5 * t + 0 * P[:, 0]], 1) + N * (1.1 - 1.3 * t), .062, cols, k=9, lift=(.005, .012), seed=5, curl=.12, hug=.3, grav=.6, width=(.005, .009), extra=lambda c: (c[:, 2] > .055) * (np.abs(c[:, 0]) < .050) * (c[:, 1] < 1.722))); ot.append(headhair(per, hp, 60, lambda P, N, t: v(0, -1, .05) + N * .2, .125, cols, k=9, lift=(.003, .008), seed=6, curl=.2, hug=.5, width=(.002, .0045), extra=lambda c: (c[:, 2] > .012) * (np.abs(c[:, 0]) > .058) * (c[:, 1] < 1.69)))
    bc = v(0, 1.776, -.074); rs = np.random.RandomState(2); pa = []; Ns = []; MB = (Rx(-.5))[:3, :3]
    t = np.linspace(0, 1, 90); az = t * 6.28 * 2.35; ro = np.interp(t, [0, .45, .8, 1], [.034, .029, .015, .004]); hy = np.interp(t, [0, .45, .8, 1], [-.016, .003, .017, .016]) + .003 * np.sin(az * 1.0); rt = np.interp(t, [0, .06, .45, .85, 1], [.010, .0165, .0165, .0135, .008])     # a rope of hair wound on itself
    q_ = tubep(bc + np.stack([np.sin(az) * ro, hy, np.cos(az) * ro], 1) @ MB.T, rt, 'lock', cols[0], 14, 'head'); q_.C = haircolors(len(q_.P), cols, 7, .25); q_.C = q_.C * .5 + np.median(q_.C, 0) * .5; ot.append(q_)
    for i in range(170): a0, la = rs.rand() * 6.28, (rs.rand() - .35) * 2.0; t = np.linspace(0, 1, 9); az = a0 + t * 1.7; el = la * .75 + .35 * t; n_ = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], 1); pa.append(bc + (n_ * (.051, .036, .051) * (1 + .10 * rs.rand() ** 2)) @ MB.T); Ns.append(n_ @ MB.T)
    ot.append(ribbons(np.stack(pa), np.stack(Ns), np.full(170, .0006), 'lash', haircolors(170, cols, 4, .3), 'head', (.9, .3))); sd = nrm((1, .28, .12)); ot.append(tubep([bc - sd * .085, bc, bc + sd * .080, bc + sd * .092], [.0016, .0026, .0034, .0030], 'paint', '#b5281f', 9, 'head')); ot.append(lathe([(.0072 * math.sin(a) + 1e-4, -.0072 * math.cos(a)) for a in np.linspace(0, math.pi, 12)], 'paint', '#e2b24a', T(*(bc + sd * .096)), 16, 'head'))
    # twisted headband (tenugui)
    th = np.linspace(0, 2 * math.pi, 110, endpoint=False); y = 1.699 - .012 * np.cos(th) * 0 + .010 * np.cos(th) - .010; r = band_r(per, y, th, .013); C = np.stack([np.sin(th) * r, y, -.008 + np.cos(th) * r], 1); tw = th * 9
    for k, c in ((0, '#efe7d6'), (math.pi, '#c23b30')): n_ = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); ot.append(tubep(C + n_ * (np.cos(tw + k) * .0050)[:, None] + v(0, 1, 0) * (np.sin(tw + k) * .0058)[:, None], .0068, 'linen', c, 9, 'head', close=True, caps=False))
    ot += face_hair(per, skins, ['#1b1517', '#2b2224'], meta['eyes']['lash'])
    # fan
    c, ax, bn = handle(per, 'R'); fz = nrm(v(.15, .1, 1) - ax * (v(.15, .1, 1) @ ax)); fx = np.cross(ax, fz); ot.append(tubep([c - ax * .085, c - ax * .02, c + ax * .07, c + ax * .30], [.0062, .0068, .0060, .0022], 'wood', '#c9a565', 9, bn)); e = c + ax * .205; k = np.linspace(0, 1, 14); a = np.linspace(0, 2 * math.pi, 57); G = np.stack([e + (np.sin(a) * .120 * q)[:, None] * fx + (np.cos(a) * .112 * q)[:, None] * ax + fz * (.0025 * np.sin(np.sin(a) * q * 60))[:, None] for q in k], 1); uv = np.stack([.5 + np.sin(a)[:, None] * k * .47, .5 + np.cos(a)[:, None] * k * .47], -1); 
    for s_ in (1, -1): V = (G + fz * .0022 * s_).reshape(-1, 3); Fc = tri(gridfaces(57, 14)); N = vnormals(V, Fc); Fc = Fc if np.sum(N @ fz) * s_ > 0 else Fc[:, ::-1]; ot.append(Part('fan', V, Fc, np.ones(3), None, uv.reshape(-1, 2), bone=bn, ex=0))
    ot.append(tubep(G[:-1, -1], .0032, 'wood', '#a5462f', 7, bn, close=True, caps=False)); return cl, ot

def rua(per, skins, meta):
    hp = headpart(skins); body = body_collider(per); cl = []; ot = []
    P, Q, f = trousers(per, 'canvas', '#a8957168'[:7], off=.014, topy=1.005, bot=.085, wide=.022, colliders=[body], dirt=('#5d4f3a', .4)); cl.append(f())
    sP, sQ, sf = top(per, 'cotton', '#2f4460', off=.013, tu=.78, hem=.965, neck=(1.447, 1.488, .078), gap=lambda y: .048 * np.clip((y - 1.335) / .105, 0, 1) + .006 * (y > 1.335), pinx=lambda p: .8 * (np.abs(p[:, 0]) < .070) * (p[:, 1] > 1.32) * (p[:, 2] > 0), colliders=[body, (P, Q)], shrink=-.075, frames=50, target=18000, bend=.45, tuck=.990, boxy=.010, dirt=('#8c98a4', .25), wear=.9, hemf=None); cinch_cloth(per, sP, .985, .022, .014); cinch_cloth(per, P, .985, .022, .010); cl[0] = f(); cl.append(sf()); ST = torso_only(per, sP, tri(sQ), .09)
    # open-neck placket: cut a V by hiding: drawn as facing + collar
    cl.append(shirt_collar(per, sP, sQ, skins, 'cotton', '#2b3f5a', open_=.66, stand=.022, fall=.050, spread=.65, pts=.026))
    ot.append(patch(ST, lambda u, w: ((u - .5) * .036, .985 + .345 * w), 7, 44, 'cotton', '#2b3f5a', .004, .003, wear=.9)); ot.append(buttons(ST, [(0, y) for y in (1.318, 1.250, 1.185, 1.105, 1.03)], .0062, 'shell', '#d8cfb8', .008))
    for q in (1, -1):
        ot.append(patch(ST, lambda u, w: (q * .092 + (u - .5) * .100, 1.215 + .105 * w), 16, 16, 'cotton', '#2f4460', .004, .003, wear=.9)); ot.append(patch(ST, lambda u, w: (q * .092 + (u - .5) * .106, 1.300 + .034 * w - .010 * (1 - np.abs(u - .5) * 2) * (1 - w)), 16, 8, 'cotton', '#2b3f5a', .0085, .003, wear=.9)); ot.append(buttons(ST, [(q * .092, 1.302)], .0055, 'shell', '#d8cfb8', .0115))
        ot.append(strap(bvh(sP, tri(sQ)), [(q * .108, 1.476, -.012), (q * .130, 1.470, -.012), (q * .166, 1.452, -.012)], .036, 'cotton', '#24354d', .003, 20, .004, 5, wear=.6))
        for k in range(2): a = [(q * (.140 + k * .013), 1.47, z) for z in (-.030, -.012, .006)]; ot.append(strap(bvh(sP, tri(sQ)), a, .0065, 'brass', '#d2a548', .0095, 8, .002, 3, relax=1))
    # belt
    a = np.linspace(0, 2 * math.pi, 90, endpoint=False); r = cinch(per, .985, a, .024); r = np.real(np.fft.ifft(np.fft.fft(r) * (np.abs(np.fft.fftfreq(90, 1 / 90)) < 6))); G = np.stack([np.stack([np.sin(a) * (r + o), np.full(90, .985 + dy), np.cos(a) * (r + o)], -1) for o, dy in ((0, -.020), (.002, -.015), (.0025, 0), (.002, .015), (0, .020))], 1); ot.append(sheet(G, 'leather', '#4a2d1a', .004, closeu=True, wear=1)); z = r[0] + .008; ot.append(tubep([(-.026, .966, z), (.026, .966, z), (.026, 1.004, z), (-.026, 1.004, z)], .0032, 'brass', '#c79a3e', 8, close=True, caps=False)); ot.append(tubep([(-.026, .985, z + .001), (.020, .985, z + .004)], .0024, 'brass', '#c79a3e', 7))
    ot.append(boots(per, 'leather', '#3a2a20', sole='#cfc4ae', shaft=.085))
    # skipper cap
    H0 = dict(y0=1.690, tilt=.006, off=.007); white = lambda V: mix(np.tile(hexc('#ded6c4'), (len(V), 1)), hexc('#a99b7e'), np.clip(sm(.05, .5, fbm(V, 16, 4, 6)) * .7 + .5 * np.exp(-np.maximum(V[:, 1] - 1.725, 0) / .008), 0, 1))
    def cw(P, th, prof): P = P.copy(); y = sm(.03, .07, P[..., 1] - 1.69); P[..., 1] += y * (.014 * np.cos(th) + .004 * np.sin(th * 5 + 1) + .003 * np.sin(th * 9)); P[..., 2] += y * .004; return P
    ot += [hat(per, densify([(.02, 0, .070), (.40, 0, .071), (.80, .004, .070), (1.0, .010, .066), (1.0, .020, .057), (1.0, .018, .046), (1.0, .006, .036), (1.0, .000, .030)], 34), 'canvas', white, wob=cw, **H0), hat(per, densify([(.985, -.003, .034), (1.0, .001, .033), (1.0, .002, .015), (1.0, .002, -.004), (.99, -.001, -.008), (.95, -.002, -.004)], 14), 'linen', '#1b2230', **H0), visor(per, 'leather', '#101114', 1.690, .004, .009, .050, .98, .55, .010, .0035)]
    th = np.linspace(-.98, .98, 50); rr = band_r(per, 1.690 + .006 * np.cos(th), th, .0115)
    for k in (0, math.pi): tw = th * 34; n_ = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); ot.append(tubep(np.stack([np.sin(th) * rr, 1.6955 + .005 * np.cos(th) + .0022 * np.sin(tw + k), -.008 + np.cos(th) * rr], 1) + n_ * (.0018 * np.cos(tw + k))[:, None], .0024, 'brass', '#d2a548', 7, 'head'))
    for q in (1, -1): r1 = band_r(per, np.array([1.694]), np.array([q * .98]), .012)[0]; ot.append(button(v(math.sin(q * .98) * r1, 1.695, -.008 + math.cos(.98) * r1), v(math.sin(q * .98), 0, math.cos(.98)), .0062, 'brass', '#d2a548', 'head'))
    # emblem: a plain leaping fish on the band
    r0 = band_r(per, np.array([1.712]), np.array([0.0]), .0105)[0] - .008; fsh = Shape().at(T(0, 1.7085, r0) @ Rz(.35), 'f'); fsh.ell((0, 0, 0), (.0125, .0055, .0026), 0); fsh.cone((-.010, 0, 0), (-.0185, .0062, 0), .0014, .0012, .003); fsh.cone((-.010, 0, 0), (-.0185, -.0050, 0), .0014, .0012, .003); fsh.cone((0, .004, 0), (-.005, .0085, 0), .0014, .001, .003); ot.append(sdfpart(fsh, v(-.025, 1.692, r0 - .008), v(.025, 1.726, r0 + .008), .0007, 1200, 'brass', '#d8ac50', 'head'))
    # hair, short beard
    cols = ['#1d1815', '#2c2420', '#6d6660', '#a59e96']; tint_scalp(per, hp, '#231d1a', .9); ot.append(headhair(per, hp, 1200, lambda P, N, t: v(0, -.8, -.75) + N * .35, .013, cols, ymax=1.70, k=4, lift=(.002, .005), seed=4, curl=.4, width=(.004, .007), var=.3)); ot.append(beardy(per, hp, ['#1b1613', '#2a221d', '#3a312a', '#241d18'], 3400, .0095, 6, short=True, mustn=700, greyer='#a8a198')); ot += face_hair(per, skins, ['#1a1513', '#2a221e'], meta['eyes']['lash'])
    # carved bone hook on a cord; sunglasses hung from the collar
    C, N = neckcord(skins, [], 1.402, 1.505, 44); ot.append(tubep(C, .0014, 'rope', '#2a201a', 6)); m = C[22] + N[22] * .009; a = np.linspace(-1.2, 3.6, 22); hk = m + v(0, -.020, .002) + np.stack([.0115 * np.sin(a), .0125 * np.cos(a), a * 0], 1); hk = np.vstack([[m + v(-.001, .001, 0)], hk[2:]]); hk = np.vstack([catmull([m, m + v(.011, -.008, .001), m + v(.013, -.024, .002), m + v(.003, -.036, .003), m + v(-.010, -.030, .003), m + v(-.0105, -.019, .003)], 24)]); ot.append(tubep(hk, np.interp(np.linspace(0, 1, 24), [0, .15, .55, .9, 1], [.0022, .0036, .0046, .0026, .0008]), 'shell', '#efe3c8', 9))
    # rolled chart
    c, ax, bn = handle(per, 'R'); d = nrm(ax + v(.25, 0, .1)); L = np.linspace(-.17, .23, 14); th = np.linspace(0, 6.28 * 2.3, 70); rs_ = .0125 + .0022 * th / 6.28; x = nrm(np.cross(d, (0, 0, 1))); z_ = np.cross(d, x); G = np.stack([c + d * l + (rs_ * np.cos(th))[:, None] * x + (rs_ * np.sin(th))[:, None] * z_ for l in L], 1); uv = np.stack(np.meshgrid(th * .017, L, indexing='ij'), -1).reshape(-1, 2); ot.append(sheet(G, 'chart', '#ffffff', .0007, uv=uv, bone=bn, wear=.6)); a = np.linspace(0, 6.28, 25)[:-1]; ot.append(tubep(c + d * .12 + .0186 * (np.cos(a)[:, None] * x + np.sin(a)[:, None] * z_), .0018, 'cotton', '#a53427', 6, bn, close=True, caps=False)); return cl, ot
DRESS = dict(bev=bev, thibodeaux=thibodeaux, sigrun=sigrun, mei=mei, rua=rua)
