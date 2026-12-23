"""goth and goalie, plus the building blocks they needed beyond base_body.py.

    blender --background --factory-startup --python tools/art/char-c.py -- goth goalie      (no names: both)
"""
import math, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rig, base_body as bb
from rig import smooth, skin, set_weights, weights, extra_bone, mesh
from base_body import rgb, lerp, curve, loft, blob, tube, TAU
def rad(v): return v * math.pi / 180
def A(*v): return np.array(v, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ------------------------------------------------------------------ tools
def weld(ob):
    """Smooth shading across vertices that share a place: hides the joins where a stripe or panel starts."""
    P = rig.verts_of(ob); me = ob.data; key = [tuple(k) for k in np.round(P, 5)]; acc = {}
    for f in me.polygons:
        n = np.array(f.normal) * f.area
        for v in f.vertices: acc[key[v]] = acc.get(key[v], 0) + n
    me.normals_split_custom_set([tuple(unit(acc[key[l.vertex_index]])) for l in me.loops]); return ob

def turn(ob, ref):
    """Flip the part when most of it looks at the point `ref` (or, for a function, against ref(centres))."""
    me = ob.data; C = rig.to_game(np.array([f.center for f in me.polygons])); N = rig.to_game(np.array([f.normal for f in me.polygons])); a = np.array([f.area for f in me.polygons])
    D = ref(C) if callable(ref) else C - np.asarray(ref, float)
    if np.sum(np.sum(N * D, 1) * a) < 0: me.flip_normals()
    return ob

def bands(name, G, ids, colors, mat, ref, closed=True):
    """Rows of rings (R,S,3) with crisp stripes: ids[r] is the colour number of the strip between ring r and r+1.
    colors: rgb, or (material, rgb) where a stripe is made of something else."""
    colors = [c if isinstance(c, tuple) and isinstance(c[0], str) else (mat, c) for c in colors]; M = []
    G = np.asarray(G, float); R, S = G.shape[:2]; V, F, C, uv = [], [], [], []; cols = S if closed else S - 1
    nx = np.roll(G, -1, 1); U = np.concatenate([[0], np.cumsum(np.linalg.norm(nx - G, axis=2)[:, :cols].mean(0))]); W = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    r = 0; n = 0
    while r < R - 1:
        e = r
        while e + 1 < R - 1 and ids[e + 1] == ids[r]: e += 1
        for q in range(r, e + 2): V += list(G[q]); C += [rgb(colors[ids[r]][1])] * S
        for q in range(e + 1 - r):
            for s in range(cols): a, b = n + q * S + s, n + q * S + (s + 1) % S; F.append((a, b, b + S, a + S)); M.append(colors[ids[r]][0]); uv += [(U[s], W[r + q]), (U[s + 1], W[r + q]), (U[s + 1], W[r + q + 1]), (U[s], W[r + q + 1])]
        n = len(V); r = e + 1
    o = mesh(name, V, F, M[0], np.array(C), uv); slots = [M[0]]
    for p, m in zip(o.data.polygons, M):
        if m not in slots: slots.append(m); o.data.materials.append(rig.material(m))
        p.material_index = slots.index(m)
    return weld(turn(o, ref))

def move(ob, fn):
    """Push the vertices of a finished part around: fn(points) -> points, game space. Weights stay."""
    Q = rig.to_blender(fn(rig.verts_of(ob))); ob.data.vertices.foreach_set('co', Q.ravel()); ob.data.update(); return ob

def shade(ob, fn):
    """Multiply the colour of a finished part by fn(points): painted light and dark for folds."""
    a = ob.data.color_attributes['Col']; c = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, :3] *= np.asarray(fn(rig.verts_of(ob)))[:, None]; a.data.foreach_set('color', c.ravel()); return ob

def slope(parts, keys=((.08, .20), (.20, .46), (.30, .84), (.37, 1))):
    """Flatten the top of a T-pose sleeve near the neck, so that a hanging arm has a shoulder and not a peak."""
    for o in parts:
        def f(Q): Q = Q.copy(); k = curve(keys, np.abs(Q[:, 0])); up = Q[:, 1] > 1.315; Q[up, 1] = 1.315 + (Q[up, 1] - 1.315) * k[up]; return Q
        move(o, f)
    return parts

def soft_face(parts, H, ao=.55):
    """Shade face and eye rims with the normals of the sculpted form itself: the rim melts into the cheek."""
    for o in parts:
        nm = o.name.split('.')[0]
        if nm not in ('face', 'eyerim'): continue
        Q = rig.verts_of(o); n = rig.to_blender(H.normal(Q - H.C, .003)); o.data.normals_split_custom_set_from_vertices([tuple(v) for v in n]); o['ao'] = ao if nm == 'face' else .35
    return parts

def lock(pts, nrm, w, t, mat, color, tip=None, n=6, how='head', shape=((0, .5), (.35, 1), (.75, .75), (1, .04)), name='lock'):
    """A thick lock of hair lying on a surface: pts and outward normals, half width w, thickness t. 10*(n-1) tris."""
    pts, nrm = np.asarray(pts, float), np.asarray(nrm, float); u = np.linspace(0, 1, len(pts)); T = np.linspace(0, 1, n)
    P = np.stack([curve(list(zip(u, pts[:, i])), T) for i in range(3)], 1); N = unit(np.stack([np.interp(T, u, nrm[:, i]) for i in range(3)], 1)); D = unit(np.gradient(P, axis=0)); B = unit(np.cross(N, D)); N = np.cross(D, B)
    ww = w * curve(shape, T); tt = t * np.clip(curve(shape, T) * 1.1, 0, 1); sec = A((-1, -.1), (-.45, .8), (.45, .8), (1, -.1), (0, -.6))
    R = P[:, None] + B[:, None] * (ww[:, None] * sec[:, 0])[..., None] + N[:, None] * (tt[:, None] * sec[:, 1])[..., None]; c = rgb(color); e = c if tip is None else rgb(tip)
    col = np.concatenate([np.broadcast_to((c + (e - c) * float(smooth(.35, .95, k))) * (.72 + .28 * float(smooth(0, .4, k))), (5, 3)) * A(.8, 1.12, 1.12, .8, .6)[:, None] for k in T])
    return skin(loft(name, R, mat, col), how)

def wrist(ob, sd):
    """A cuff stays on the forearm and only its far end follows the hand (joint at x .68), so a bent wrist never shows the hole."""
    h = smooth(.640, .705, np.abs(rig.verts_of(ob)[:, 0])); return set_weights(ob, {'forearm.' + sd: 1 - h, 'hand.' + sd: h})

def hands(mat, color, tip_mat=None, tip=None, nail=None, size=1., cuff=None, thick=1., sides='LR'):
    """Gloves with real fingers, curled round a snowball in the palm. tip: bare fingertips in another material. ~420 tris a hand."""
    out = []; c = rgb(color)
    for sd, k in (('L', 1), ('R', -1)):
        if sd not in sides: continue
        t = np.linspace(0, 1, 5); x = lerp(.655, .772, t); W = A(.032, .035, .043, .047, .043) * size; Hh = A(.029, .027, .025, .024, .019) * size * thick
        o = tube('palm', np.stack([x * k, 1.331 - .004 * t, .002 + 0 * t], 1), W, Hh, 12, mat, lambda P: c * (.8 + .2 * smooth(1.30, 1.335, P[:, 1]))[:, None], (0, 1, 0), 2.6, cap=(False, True)); out.append(skin(o, 'hand.' + sd))
        def finger(pts, r0, r1, split, nm):
            pts = np.asarray(pts, float) * A(k, 1, 1); u = np.linspace(0, 1, len(pts)); T = A(0, .3, .62, .88, 1); Q = np.stack([curve(list(zip(u, pts[:, i])), T) for i in range(3)], 1); rr = lerp(r0, r1, T) * A(1, 1.02, 1, .86, .45)
            d = [k * .2, 1, 0]
            if tip_mat is None: out.append(skin(tube(nm, Q, rr, None, 6, mat, c, d, cap=(False, True)), 'hand.' + sd)); return
            out.append(skin(tube(nm, Q[:3], rr[:3] * A(1.05, 1.1, 1.10), None, 6, mat, c, d, cap=(False, False)), 'hand.' + sd))
            sk = rgb(tip); end = Q[-1]; out.append(skin(tube(nm + 'tip', Q[2:], rr[2:], None, 6, tip_mat, lambda P: np.where((np.linalg.norm(P - end, axis=1) < .0125)[:, None] & (nail is not None), rgb(nail or '#000'), sk), d, cap=(False, True)), 'hand.' + sd))
        for z, L, dr in ((.033, .070, 0), (.0115, .078, .0006), (-.011, .073, 0), (-.0325, .058, -.0016)):
            z *= size; L *= size; r = (.0128 + dr) * size * thick; finger([(.757, 1.328, z), (.757 + L * .52, 1.323, z * 1.05), (.757 + L * .92, 1.300, z * 1.02), (.757 + L * 1.02, 1.272, z * .98)], r, r * .86, .6, 'finger')
        finger([(.690, 1.324, .022 * size), (.716, 1.314, .050 * size), (.748, 1.300, .066 * size), (.772, 1.284, .068 * size)], .0165 * size * thick, .0125 * size * thick, .6, 'thumb')
        if cuff: out += [wrist(tube('cuff', np.stack([A(.622, .632, .655, .672, .677) * k, A(1, 1, 1, 1, 1) * 1.33, np.zeros(5)], 1), A(.040, .049, .048, .044, .034) * cuff[2], None, 10, cuff[0], rgb(cuff[1]), cap=(False, False)), sd)]
    return out

def brow_pair(H, color, L, R, y=.050, length=1., thick=1.):
    """Two brows that do not match: L, R = (arch, angle, lift)."""
    out = []; c = rgb(color)
    for sd, k, (arch, ang, up) in (('L', 1, L), ('R', -1, R)):
        x0, x1 = .022, .022 + .064 * length * H.eye_gap; extra_bone('brow.' + sd, 'head', H.C + A(k * (x0 + x1) / 2, y + up, .12 * H.depth))
        line = lambda t: (k * lerp(x0, x1, t), y + up + arch * .020 * math.sin(math.pi * (t * .8 + .12)) + ang * .020 * (t - .5) * 2)
        out += bb.decal('brow', H, line, lambda t: .0066 * thick * (1 - .75 * t ** 2) * min(1, .5 + t * 3), 'srf_hair', c, 8, .001, .006 * thick, 'brow.' + sd)
    return out


# ------------------------------------------------------------------ goth
class GothHead(bb.Head):
    """Pale, with smudged eye shadow and dark lips."""
    def tint(s, P):
        c = super().tint(P); p = P - s.C; x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; e = s.eye_c
        k = np.exp(-(((x - e[0] - .006) / .040) ** 4 + ((y - e[1] - .006) / .030) ** 4)) * smooth(.03, .08, z) * .62; c = c + (rgb('#4b2a45') - c) * k[:, None]
        l = np.exp(-((x / .026) ** 4 + ((y - s.mouth_y + .004) / .0125) ** 4)) * smooth(.09, .11, z) * .85; return c + (rgb('#5e2140') - c) * l[:, None]

def hair_at(a, y, off=0.):
    """A point of the hair volume: a = degrees from the front (+ = her left), y = height from the head centre. Returns point, normal."""
    a = rad(a); u = (y - .025) / .178; s = math.sqrt(max(0, 1 - u * u)) if u > 0 else 1 - .10 * min(1, (-u / 1.0) ** 2); n = unit(A(math.sin(a) / .150 * s, max(u, 0) / .178, math.cos(a) / .165 * s))
    return A(math.sin(a) * .150 * s, y, math.cos(a) * .165 * s - .020) + n * off, n

BLACK = .020
def goth():
    rig.reset(); C = A(0, 1.585, 0)
    H = GothHead(skin='#f0d5c9', width=.99, height=1.0, depth=1., jaw=.84, chin=.86, cheeks=1.05, nose=.80, nose_len=.86, nose_up=.004, brow=.25, eye=1.13, eye_gap=1.02, blush=.62, smile=-.35, lips=1.0, ears=0)
    P = bb.head(H, 28, 21, back=1.60, neck=False) + [skin(tube('neck', A((0, 1.36, -.012), (0, 1.48, -.012)), .058, None, 9, 'srf_skin', rgb('#b99a90'), (0, 0, 1), cap=(False, False)), 'neck')] + bb.eyes(H, '#8d9aa6', lid=.55, lower=.24, slant=.06, lid_color='#6b4562') + brow_pair(H, '#1c1720', (.30, .10, -.005), (.50, -.05, .011), y=.050, thick=.95) + bb.mouth(H, 'frown', .80, color='#33101f')
    for k in (1, -1):                                                   # winged liner
        e = H.eye_c; P += bb.decal('liner', H, lambda t: (k * (e[0] + .034 + .020 * t), e[1] + .004 + .013 * t), lambda t: .0036 * (1 - t) + .0003, 'srf_skin', (.012, .008, .012), 5, .0022)
    soft_face(P, H)
    # ---- hair: a full cap, a choppy bob, a fringe in team colour swept over one eye
    ink, tip = '#17131d', '#3a3048'; hairs = []
    cap = bb.shell('hair', H, lambda v, p: .016, lambda p: float(.122 * smooth(1.35, .7, abs(p)) - .11 * smooth(.9, 1.6, abs(p))), 'srf_hair', lambda Q: rgb(ink) * (.7 + .5 * smooth(.0, .16, Q[:, 1] - 1.585))[:, None], 16, 6); hairs += cap
    rng = np.random.default_rng(5)
    def lk(path, w, t, mat='srf_hair', c=ink, tp=tip, n=6, how='head', **kw):
        q = [hair_at(*p) for p in path]; hairs.append(lock([C + a for a, _ in q], [b for _, b in q], w, t, mat, c, tp, n, how, **kw)); return hairs[-1]
    top = (-28, .200)
    for i, a in enumerate(np.linspace(52, 308, 13)):                    # the bob: from the parting down, ends flick out
        L = -.135 - .022 * (i % 2) + rng.uniform(-.012, .012); j = rng.uniform(-5, 5); lk([(a * .6 - 14 if a < 180 else a + (332 - a) * .4, .186, .004), (a + j * .4, .100, .012 + .004 * (i % 2)), (a + j, -.03, .012 + .006 * (i % 2)), (a + j * 1.8, L, .022 + .010 * (i % 2))], .046, .017)
    for a, L in ((74, -.235), (-72, -.215)):                            # long face-framing pieces
        s = 'L' if a > 0 else 'R'; q = hair_at(a, -.10, .012)[0] + C; extra_bone('jig_lock' + s, 'head', q, 1.4, .3)
        o = lk([(a * .8, .15, .010), (a, .04, .018), (a * .96, -.08, .016), (a * .90, L, .004)], .026, .015, tp='#4a3d5c', n=7); g = smooth(q[1] + .04, q[1] - .05, rig.verts_of(o)[:, 1]); set_weights(o, {'head': 1 - g, 'jig_lock' + s: g})
    for i, (a1, y1, a2, y2, w) in enumerate(((-34, .085, -40, .012, .024), (-14, .100, -21, .040, .026), (8, .108, 8, .030, .030), (24, .098, 32, .000, .032), (38, .085, 50, -.045, .034), (54, .070, 64, -.075, .030))):
        lk([top + (.008,), (a1 * .55 - 8, .165, .016), (a1, y1, .017 + .003 * (i % 2)), (a2, y2, .008)], w, .015, 'team_hair', (.80, .80, .80), (1, 1, 1), 6)
    P += hairs
    # ---- the coat: ink at the shoulders, dipped in team colour
    dye = lambda Q: np.ones((len(Q), 3)) * (BLACK + (1 - BLACK) * smooth(.92, .70, Q[:, 1] + .018 * np.sin(np.arctan2(Q[:, 0], Q[:, 2]) * 5)) ** 1.6)[:, None]
    P += coat(dye)
    slv = lambda Q: np.ones((len(Q), 3)) * (BLACK + (1 - BLACK) * smooth(.40, .56, np.abs(Q[:, 0])) ** 1.5)[:, None]
    P += slope(bb.sleeves((.034, .068, .064, .050), None, .012, 'team_puffer', slv, segs=12, per=3, end=.665))
    # ---- striped tights, heavy boots, half gloves
    for k in (1, -1):
        y = np.linspace(.70, .27, 10); R = bb.tube_rings(np.stack([k * (.104 + .006 * smooth(.8, .4, y)), y, .006 * np.exp(-((y - .46) / .08) ** 2) - .004], 1), curve([(-.8, .070), (-.62, .066), (-.45, .056), (-.36, .058), (-.27, .050)], -y), None, 10, (0, 0, 1))
        o = bands('tights', R, [i % 2 for i in range(9)], [(BLACK,) * 3, (.85,) * 3], 'team_knit', lambda c, k=k: c - np.stack([c[:, 0] * 0 + k * .108, c[:, 1], c[:, 2] * 0], 1)); P.append(skin(o, 'leg.' + ('L' if k > 0 else 'R')))
    P += buckle_boots()
    P += hands('team_knit', (BLACK,) * 3, 'srf_skin', '#f0cfc2', '#120d14', cuff=('team_knit', (1, 1, 1), 1.12))
    P += stripe_scarf()
    P += bat_pack()
    rig.export('goth', P)

def buckle_boots(color='#211e28', sole='#0e0d11', metal='#c9ccd6', top=.315, S=12):
    """Platform boots with two buckled straps."""
    out = []; ys = A(.045, .070, .100, .125, .150, .200, .262, top); th = (np.arange(S) + .5) / S * TAU; c = rgb(color)
    zf = curve([(.03, .205), (.07, .213), (.10, .196), (.125, .150), (.15, .112), (.20, .090), (.262, .088), (.32, .098)], ys); zb = curve([(.03, .088), (.07, .092), (.15, .080), (.22, .082), (.32, .094)], ys); w = curve([(.03, .072), (.07, .077), (.12, .072), (.17, .074), (.25, .080), (.32, .090)], ys)
    def ring(zf, zb, w, y, x, p): s, q = np.cos(th), np.sin(th); k = (np.abs(s) ** p + np.abs(q) ** p) ** (-1 / p); m, h = (zf - zb) / 2, (zf + zb) / 2; return np.stack([x + w * s * k * (1 - .10 * np.exp(-((q * k * h + m - .02) / .05) ** 2) * (h > .13)), y + .010 * q * (y > .3), m + h * q * k], 1)
    at = lambda y, a: (np.interp(y, ys, zf) + a, np.interp(y, ys, zb) + a, np.interp(y, ys, w) + a)
    for sd, k in (('L', 1), ('R', -1)):
        x = .113 * k; bone = 'boot.' + sd; G = [ring(*at(y, 0), y, x, 2.7 if y < .12 else 2.15) for y in ys] + [ring(*at(top, -.004), top + .010, x, 2.15), ring(*at(top, -.046), top - .022, x, 2.15)]
        out.append(skin(loft('boot', G, 'srf_rubber', lambda P: c * (.62 + .6 * smooth(.05, .16, P[:, 1]))[:, None]), bone))
        s0 = [ring(*at(.07, a), y, x, 2.8) for y, a in ((0, -.004), (.006, .008), (.050, .011), (.058, -.012))]; out.append(skin(loft('sole', s0, 'srf_rubber', rgb(sole), cap=(True, False)), bone))
        for y, t in ((.158, .0), (.232, .008)):
            tl = lambda q, dy: ring(*at(y + dy, q), y + dy, x, 2.15) + np.stack([0 * th, .016 * np.sin(th) * (1 if y < .2 else .3), 0 * th], 1); out.append(skin(loft('bstrap', [tl(.005, -.018), tl(.010, 0), tl(.005, .018)], 'srf_rubber', c * 2.3), bone))
            q = x + k * (np.interp(y, ys, w) + .008); b = tube('buckle', A((q, y + .001, -.018), (q, y + .001, .026)), .007, .025, 4, 'srf_plastic', rgb(metal), (0, 1, 0), 2, cap=(True, True)); out.append(skin(b, bone))
    return out

def coat_w(Q, left=None, split=.76):
    """Skirt weights: below the split each front panel belongs to its own leg."""
    x, y = Q[:, 0], Q[:, 1]; W = weights(Q, 'torso', 0); L = smooth(-.05, .05, x)
    if left is not None: L = lerp(L, 1. if left else 0., smooth(split, split - .13, y))
    th = smooth(.93, .66, y) * .93; h = W['hips']; W['hips'] = h * (1 - th); W['thigh.L'] = h * th * L; W['thigh.R'] = h * th * (1 - L); return W

def coat(color, split=.78, hem=.43):
    prof = [(.43, .205), (.52, .200), (.65, .188), (.78, .172), (.91, .156), (1.04, .152), (1.17, .166), (1.26, .168), (1.32, .150), (1.37, .106), (1.41, .088)]; out = []; puff = .017
    def ring(y, h, a, inset=0.):
        w = curve(prof, y); s, c = np.sin(a), np.cos(a); p = 2.3; k = (np.abs(s) ** p + np.abs(c) ** p) ** (-1 / p); n = bb.wobble(a * 2, np.full(len(a), y * 14.6), seed=.7) * .24
        return np.stack([(w * k + h * (1 + n) - inset) * s, np.full(len(a), y) + n * h * .3, (w * .80 * k + h * (1 + n) - inset) * c - .004], 1)
    S = 24; a = np.arange(S) / S * TAU; y, h = bb.baffles(bb.channels(split, 1.41), puff, 3); o = loft('coat', np.array([ring(v, q, a) for v, q in zip(y, h)]), 'team_puffer', color); set_weights(o, coat_w(rig.verts_of(o))); out.append(o)
    y, h = bb.baffles(np.array([hem, .52, .65, split]), puff * 1.15, 3); y, h = y[::-1], h[::-1]
    for left in (True, False):
        G = []
        for v, q in list(zip(y, h)) + [(hem + .004, 0)]:
            f = float(smooth(split, hem, v)); a0, a1 = .02 + .17 * f, -.02 * f; a = np.linspace(a0, math.pi - a1, 13); b = np.linspace(math.pi - a1, a0, 4); g = np.concatenate([ring(v, q, a), ring(v, 0, b, .014)]); G.append(g if left else g * A(-1, 1, 1))
        for i in range(13): G[-1][i] = (G[-1][i] + (G[-1][13 + round((12 - i) / 12 * 3)])) / 2 - A(0, .008, 0)
        lin = lambda Q, n=len(G): np.where((np.tile(np.arange(17) >= 13, n))[:, None], .55, color(Q)); o = loft('skirt', np.array(G), 'team_puffer', lin)
        m = [f.index for f in o.data.polygons if all(v % 17 < 13 for v in f.vertices)]; cen = rig.to_game(np.array([o.data.polygons[i].center for i in m])); nn = rig.to_game(np.array([o.data.polygons[i].normal for i in m]))
        if np.sum(nn * cen * A(1, 0, 1)) < 0: o.data.flip_normals()
        set_weights(o, coat_w(rig.verts_of(o), left, split)); out.append(o)
    out += [set_weights(z, coat_w(rig.verts_of(z))) for z in bb.zip_line(out[0], .80, 1.38, 'srf_plastic', '#b9b6c4', .0085)]
    return out

def stripe_scarf():
    out = []; ink = (BLACK,) * 3; S = 24; th = np.linspace(0, TAU, S + 1)
    for j, (y, dr, r, tl) in enumerate(((1.398, .010, .036, .012), (1.440, -.004, .033, -.012))):
        R = []
        for a in np.linspace(0, TAU, 7)[:-1]:
            q = r * (1 + .10 * np.sin(th * 5 + j * 2 + a)); d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1); p = d * A(.092 + dr, 0, .090 + dr) + d * (q * math.cos(a))[:, None]; p[:, 1] = y + q * .86 * math.sin(a) + tl * np.sin(th + j) - .016 * np.cos(th); R.append(p)
        G = np.transpose(np.array(R), (1, 0, 2)); G[-1] = G[0]; mid = lambda c, y=y, dr=dr: c - (unit(c * A(1, 0, 1)) * A(.092 + dr, 0, .090 + dr) + A(0, y, 0))
        o = bands('scarf', G, [((i + j) // 2) % 2 for i in range(S)], [(1, 1, 1), ink], 'team_knit', mid); out.append(skin(o, 'neck'))
    for k, T, nm in ((1, .40, 'a'), (-1, .24, 'b')):
        s = np.linspace(0, 1, 11); py = 1.400 - s * T; z = curve([(0, .120), (.07, .172), (.16, .186), (.30, .176), (.42, .170)], s * T); path = np.stack([k * (.040 + .020 * s), py, z], 1); n1, n2 = 'jig_scarf' + nm + '1', 'jig_scarf' + nm + '2'
        extra_bone(n1, 'chest', path[3], .8, .8); extra_bone(n2, n1, path[6], .7, .8); G = bb.tube_rings(path, A(.034, .042, .045, .046, .047, .048, .048, .049, .049, .050, .049), .0125, 6, (0, 0, 1), 3.)
        o = bands('scarftail', G, [(i // (2 if k > 0 else 2)) % 2 for i in range(10)], [(1, 1, 1), ink], 'team_knit', lambda c, path=path: c - np.stack([np.interp(-c[:, 1], -path[:, 1], path[:, i]) for i in range(3)], 1)); out.append(rig.skin_chain(o, [n1, n2], path[-1], 'chest'))
        for q in np.linspace(-.038, .038, 5): e = path[-1]; out.append(skin(tube('fringe', A((e[0] + q, e[1] + .006, e[2]), (e[0] + q * 1.06, e[1] - .020, e[2] + .002), (e[0] + q * 1.14, e[1] - .046, e[2])), [.0085, .0095, .003], None, 4, 'team_knit', (1, 1, 1), (0, 0, 1), cap=(False, False)), n2))
    return out

def bat_pack():
    """A plush bat for a backpack: face, ears, one fang, wings that flap."""
    out = []; c = A(0, 1.150, -.232); ink = (BLACK * 1.3,) * 3
    o = blob('pack', c, A(.118, .128, .085), 'team_knit', lambda Q: np.ones((len(Q), 3)) * (.78 + .22 * smooth(1.05, 1.22, Q[:, 1]))[:, None], 14, 8, lambda d: (np.abs(d[:, 0]) ** 2.8 + np.abs(d[:, 1]) ** 2.8 + np.abs(d[:, 2]) ** 2.8) ** (-1 / 2.8)); out.append(skin(o, 'chest'))
    back = lambda x, y: c[2] - .085 * max(0., 1 - abs(x / .118) ** 2.8 - abs((y - c[1]) / .128) ** 2.8) ** (1 / 2.8)
    for k in (1, -1):
        out.append(skin(blob('ear', c + A(k * .066, .142, .004), A(.034, .056, .020), 'team_knit', (1, 1, 1), 7, 5, lambda d: 1 - .35 * smooth(.2, 1, d[:, 1])), 'chest'))
        x, y = k * .044, c[1] + .020; e = A(x, y, back(x, y) - .002); out.append(skin(blob('button', e, A(.021, .021, .009), 'srf_plastic', lambda Q, e=e: rgb('#120f16'), 8, 3), 'chest'))
        x = k * .018; y = c[1] - .037; z = back(x, y); out.append(turn(mesh('fang', A((x - .010, y + .004, z - .003), (x + .010, y + .004, z - .003), (x, y - .026, z - .004), (x, y, z - .012)), [(0, 1, 3), (1, 2, 3), (2, 0, 3)], 'srf_plastic', rgb('#f4f0e6'), None), lambda q: np.tile(A(0, 0, -1), (len(q), 1)))); skin(rig.box_uv(out[-1]), 'chest')
        # wing: arm, three finger bones, scalloped skin between them
        s = 'L' if k > 0 else 'R'; root = c + A(k * .100, .030, .015); extra_bone('jig_wing' + s, 'chest', root, 2.2, 0.)
        def pt(u, v, w=0.): return root + A(k * u * .90, v, -u * .34 + w)
        wrist, tips = (.090, .105), [(.235, .078), (.196, -.030), (.112, -.066), (.0, -.058)]; edge = [tips[0]]
        for p, q in zip(tips[:-1], tips[1:]): m = [(p[i] + q[i]) / 2 + (wrist[i] - (p[i] + q[i]) / 2) * .34 for i in (0, 1)]; edge += [tuple(m), q]
        edge += [(0., .035)]; V = [pt(*wrist)] + [pt(u, v, .012 * (i % 2)) for i, (u, v) in enumerate(edge)]; n = len(edge)
        for d in (1, -1):
            f = [(0, i + 1, i + 2) for i in range(n - 1)]; o = mesh('wing', [np.array(v) + A(0, 0, .0025 * d) for v in V], f, 'team_knit', np.array([[.55] * 3] + [[1. if i % 2 == 0 else .75] * 3 for i in range(n)])); turn(o, lambda q, d=d: np.tile(A(0, 0, d), (len(q), 1))); out.append(skin(rig.box_uv(o), 'jig_wing' + s))
        for q in [(0., .035)] + tips[:3]: out.append(skin(tube('bone', [pt(*wrist), (pt(*wrist) + pt(*q)) / 2 + A(0, .004, 0), pt(*q)], [.0085, .0075, .003] if q[0] else [.0085, .011, .012], None, 4, 'team_knit', ink, (0, 0, 1), cap=(False, True)), 'jig_wing' + s))
    for k in (1, -1):                                                   # straps over the shoulders
        t = np.linspace(0, 1, 9); y = curve([(0, 1.25), (.2, 1.365), (.36, 1.385), (.52, 1.33), (.72, 1.18), (.86, 1.09), (1, 1.05)], t); z = curve([(0, -.185), (.2, -.085), (.36, .0), (.52, .105), (.72, .156), (.86, .120), (1, -.02)], t); x = curve([(0, .080), (.36, .100), (.72, .114), (.86, .148), (1, .160)], t)
        o = tube('strap', np.stack([k * x, y, z], 1), .016, .007, 5, 'srf_rubber', rgb('#3b3545'), unit(np.stack([k * smooth(.7, 1, t), smooth(.62, .36, t) + .15, np.clip(z * 9, -1, 1) * (1 - smooth(.7, 1, t))], 1)), 4., cap=(False, False)); out.append(skin(o, 'torso'))
    return out

# ------------------------------------------------------------------ goalie
INK, WHITE, STEEL = '#1b1e26', '#ece7da', '#c3cad4'
def fan(name, pts, mat, color, ref, how):
    """A flat patch from an outline."""
    P = np.vstack([pts, np.mean(pts, 0)]); n = len(pts); o = turn(mesh(name, P, [(i, (i + 1) % n, n) for i in range(n)], mat, rgb(color)), ref); return skin(rig.box_uv(o), how)

def on_cloth(ob, name, loops, mat, color, off, front=True, how='torso'):
    """Lay concentric 2D loops [(n,2), ...] on a finished jersey: crests, numbers."""
    G = []
    for L in loops: L = np.asarray(L, float); G.append(np.stack([L[:, 0], L[:, 1], bb.on_surface(ob, L[:, 0], L[:, 1], front, off)], 1))
    return [skin(turn(loft(name, np.array(G), mat, rgb(color)), lambda q: np.tile(A(0, 0, 1 if front else -1), (len(q), 1))), how)]

def oval(x, y, a, b, n=16, p=2.): t = np.arange(n) / n * TAU; c, s = np.cos(t), np.sin(t); k = (np.abs(c) ** p + np.abs(s) ** p) ** (-1 / p); return np.stack([x + a * c * k, y + b * s * k], 1)

def goalie():
    rig.reset(); C = A(0, 1.585, 0)
    H = bb.Head(skin='#b0693f', width=1.05, height=1.0, depth=1.0, jaw=1.10, chin=1.12, cheeks=1.30, nose=1.12, nose_len=.92, nose_up=.004, brow=.5, eye=1.06, eye_gap=1.02, blush=.55, smile=1.25, lips=.35, ears=0)
    P = bb.head(H, 28, 21, back=1.62, neck=False) + [skin(tube('neck', A((0, 1.36, -.012), (0, 1.48, -.012)), .060, None, 9, 'srf_skin', rgb(H.skin) * .75, (0, 0, 1), cap=(False, False)), 'neck')] + bb.eyes(H, '#7a4a1e', lid=.27, lower=.22, slant=.05, lid_color='#a25c38') + brow_pair(H, '#120d0c', (.55, .30, .004), (.70, .05, .007), y=.045, thick=1.25) + bb.mouth(H, 'grin', 1.12)
    soft_face(P, H)
    for k in (1, -1):
        e = H.cast(unit(A((k, .0, -.02)))[None])[0]; dent = lambda d, k=k: 1 - .42 * np.exp(-((d[:, 0] * k - 1) ** 2 + d[:, 1] ** 2 * 1.5 + (d[:, 2] - .2) ** 2 * 2.5) * 3)
        P.append(skin(blob('ear', C + e + A(k * .008, -.010, -.004), A(.017, .036, .023), 'srf_skin', rgb(H.skin) * A(1, .74, .70), 7, 5, dent), 'head'))
    x = H.mouth_y - .003; P += bb.decal('gap', H, lambda t: (.012 + .010 * t, x + .0002), lambda t: .0058, 'srf_skin', (.03, .008, .008), 3, .0034)      # one tooth stayed on the ice
    P += bb.decal('plaster', H, lambda t: (lerp(-.019, .019, t), -.010 + .006 * (t - .5)), lambda t: .0085, 'srf_plastic', rgb('#e9c9a0'), 5, .0026, .001)
    P += bb.shell('hair', H, lambda v, p: .010 + .004 * math.sin(p * 11) * v, lambda p: float(.098 * smooth(1.2, .7, abs(p)) + .016 * smooth(.8, 1.4, abs(p)) * smooth(2.0, 1.5, abs(p)) - .105 * smooth(1.7, 2.2, abs(p))), 'srf_hair', lambda Q: rgb('#1a1211') * (.8 + .5 * smooth(.0, .16, Q[:, 1] - 1.585))[:, None], 18, 6)
    P += braids() + mask()
    J = jersey(); P += J + badge(J[0])
    # ---- breezers, socks, pads, skates
    for k in (1, -1):
        s = 'L' if k > 0 else 'R'; y = A(.88, .76, .62, .545, .505, .510); r = A(.080, .102, .112, .115, .114, .070); G = bb.tube_rings(np.stack([k * (.100 + .010 * smooth(.85, .6, y)), y, 0 * y - .006], 1), r, r * .97, 14, (0, 0, 1), 2.3)
        G[1:4] += (unit((G - G.mean(1, keepdims=True)))[1:4] * (.006 * np.sin(np.arange(14) * 2.1 + np.arange(1, 4)[:, None] * 1.9))[..., None]); axis = lambda c, k=k: c - np.stack([0 * c[:, 0] + k * .108, c[:, 1], 0 * c[:, 2]], 1)
        P.append(skin(bands('breezers', G, [0, 0, 0, 1, 1], [rgb(INK) * 1.5, ('team2_cloth', (1, 1, 1))], 'team_cloth', axis), 'leg.' + s))
        y = A(.60, .47, .40, .345, .29, .235); r = A(.074, .070, .070, .073, .072, .066); G = bb.tube_rings(np.stack([k * .112 + 0 * y, y, .004 * np.exp(-((y - .46) / .08) ** 2) - .010], 1), r, None, 10, (0, 0, 1))
        P.append(skin(bands('sock', G, [0, 0, 1, 2, 1], [(1, 1, 1), rgb(INK), ('team2_cloth', (1, 1, 1))], 'team_cloth', axis), 'leg.' + s)); P += pad(k) + skate(k)
    P += hands('srf_leather', '#2b2f3a', size=1.10, thick=1.12, sides='R') + blocker() + trapper()
    rig.export('goalie', P)

def jersey():
    prof = [(.64, .240), (.74, .238), (.86, .218), (1.0, .210), (1.12, .222), (1.22, .228), (1.29, .212), (1.34, .165), (1.38, .122), (1.42, .100)]; S = 27; a = np.arange(S) / S * TAU; out = []
    def ring(y, w=None, g=0.):
        w = curve(prof, y) if w is None else w; s, c = np.sin(a), np.cos(a); p = 2.5; k = (np.abs(s) ** p + np.abs(c) ** p) ** (-1 / p); f = float(smooth(1.28, .70, y)); n = (.013 * f * np.sin(a * 6 + y * 9) + .006 * np.sin(a * 3 - y * 26 + 1.) * smooth(1.3, 1.1, y) * smooth(.62, .8, y)) * (1 - g)
        z = w * .78 * k * c; return np.stack([(w * k + n) * s, np.full(S, y) + .008 * f * np.sin(a * 3 + 1) * (y < .70), z + n * c + np.where(c > 0, .014 * math.exp(-((y - .95) / .16) ** 2), 0) - .004], 1)
    ys = [.655, .660, .690, .705, .755, .770, .86, .95, 1.04, 1.13, 1.21, 1.28, 1.335, 1.37, 1.395, 1.425]; G = [ring(.70, .09, 1), ring(.665, .20, 1)] + [ring(y) for y in ys] + [ring(1.402, .056, 1)]
    ids = [1, 1, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2]; pal = [(1, 1, 1), rgb(INK), ('team2_cloth', (1, 1, 1))]
    o = bands('jersey', G, ids, pal, 'team_cloth', lambda c: c * A(1, 0, 1)); shade(o, lambda Q: 1 - .30 * smooth(.1, -1, np.sin(np.arctan2(Q[:, 0], Q[:, 2]) * 6 + Q[:, 1] * 9)) * smooth(1.28, .75, Q[:, 1]) - .22 * smooth(.2, -1, np.sin(np.arctan2(Q[:, 0], Q[:, 2]) * 3 - Q[:, 1] * 26 + 1)) * smooth(1.32, 1.15, Q[:, 1])); out.append(skin(o, 'torso', .85))
    s = A(.085, .15, .21, .275, .335, .350, .395, .410, .45, .485, .525, .59, .614, .608); r = A(.045, .074, .092, .100, .099, .099, .097, .097, .088, .096, .086, .092, .080, .046); ii = [0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 1, 1]; seg = 12
    for k in (1, -1):
        path = np.stack([s * k, 1.33 - .022 * smooth(.30, .09, s) - .008 * smooth(.40, .6, s), 0 * s], 1); G = bb.tube_rings(path, 1., 1., seg, (0, 1, 0)); th = np.arange(seg) / seg * TAU; w = r[:, None] * (1 + .055 * np.sin(th * 3 + s[:, None] * 34 + k) * smooth(.2, .3, s)[:, None]); G = path[:, None] + (G - path[:, None]) * w[..., None] * A(1, 1, .95)
        o = bands('sleeve', G, ii, pal, 'team_cloth', lambda c: c - np.stack([c[:, 0], 0 * c[:, 0] + 1.32, 0 * c[:, 0]], 1)); shade(o, lambda Q, k=k: 1 - .26 * smooth(.2, -1, np.sin(np.arctan2(Q[:, 1] - 1.32, Q[:, 2]) * 3 + np.abs(Q[:, 0]) * 34))); out += slope([skin(o, 'arm')], ((.08, .20), (.20, .58), (.29, .90), (.36, 1)))
    return out

def badge(J):
    """Crest: a snowball that takes this personally. Back: number 00."""
    y = 1.105; out = on_cloth(J, 'crest', [oval(0, y, .098, .098), oval(0, y, .086, .086)], 'team_cloth', INK, .005) + on_cloth(J, 'crest', [oval(0, y, .087, .087), oval(0, y, .048, .048), oval(0, y, .001, .001)], 'srf_plastic', WHITE, .0065)
    for k in (1, -1):
        out += on_cloth(J, 'crest', [oval(k * .032, y + .012, .0135, .016, 8), oval(k * .032, y + .012, .001, .001, 8)], 'team_cloth', INK, .0095)
        b = A((k * .010, y + .028), (k * .058, y + .054), (k * .063, y + .042), (k * .012, y + .013)); out += on_cloth(J, 'crest', [b, b * .02 + b.mean(0) * .98], 'team_cloth', INK, .0105)
    b = A((-.040, y - .038), (0, y - .029), (.040, y - .038), (.036, y - .050), (0, y - .041), (-.036, y - .050)); out += on_cloth(J, 'crest', [b, b * .5 + A(0, y - .040) * .5], 'team_cloth', INK, .0095); b = A((-.014, y + .005), (.014, y + .005), (.004, y - .021)); out += on_cloth(J, 'crest', [b, b * .02 + b.mean(0) * .98], 'srf_plastic', '#e8792b', .0125)
    for k in (1, -1):
        x, y = k * .072, 1.115
        for a, b, off, m, c in ((.064, .024, .005, 'team_cloth', INK), (.054, .034, .008, 'srf_plastic', WHITE)): h = .046; out += on_cloth(J, 'number', [oval(x, y, a, a + h, 14, 3.), oval(x, y, b, b + h, 14, 3.)], m, c, off, False)
    return out

def braids():
    out = []
    for k in (1, -1):
        s = 'L' if k > 0 else 'R'; path = A((.110, 1.535, -.075), (.142, 1.475, -.050), (.150, 1.415, .010), (.140, 1.360, .092), (.132, 1.290, .160), (.126, 1.210, .198), (.122, 1.135, .210)) * A(k, 1, 1); n = 16; T = np.linspace(0, 1, n); u = np.linspace(0, 1, len(path)); Q = np.stack([curve(list(zip(u, path[:, i])), T) for i in range(3)], 1); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); b1, b2 = 'jig_braid1' + s, 'jig_braid2' + s
        extra_bone(b1, 'head', Q[4], 3., .1); extra_bone(b2, b1, Q[9], 2.6, .2)
        bulge = lambda q, th: 1 + .26 * np.cos(th) * np.cos(q * TAU / .078); r = .027 * curve([(0, .8), (.15, 1.05), (.8, .9), (1, .62)], T)
        o = tube('braid', Q, r, r * .82, 7, 'srf_hair', lambda P: rgb('#241816') * (.8 + .5 * np.abs(np.sin(P[:, 1] * TAU / .078)))[:, None], (0, 0, 1), 2., bulge, cap=(True, True)); out.append(rig.skin_chain(o, [b1, b2], Q[-1], 'head'))
        e = Q[-1]; d = unit(Q[-1] - Q[-2]); o = tube('tie', [e - d * .014, e - d * .010, e + d * .008, e + d * .012], A(.016, .024, .024, .016), None, 8, 'team2_cloth', (1, 1, 1), (0, 0, 1), cap=(False, False)); out.append(skin(o, b2)); o = tube('tuft', [e + d * .004, e + d * .028, e + d * .060], A(.014, .023, .004), None, 6, 'srf_hair', rgb('#33221e'), (0, 0, 1), cap=(False, True)); out.append(skin(o, b2))
    return out

def mask(tilt=40, up=.126, back=-.032):
    """A cage mask painted as something with teeth, shoved up on the forehead."""
    out = []; a = rad(tilt); C = A(0, 1.585, 0)
    def put(q): q = np.asarray(q, float); y, z = q[..., 1], q[..., 2]; return np.stack([q[..., 0], y * math.cos(a) + z * math.sin(a) + up, z * math.cos(a) - y * math.sin(a) + back], -1) + C
    def loc(f, y, off=0.): f, y = np.broadcast_arrays(np.asarray(f, float), np.asarray(y, float)); c = np.sqrt(np.clip(1 - (np.abs(y) / .205) ** 2.6, .02, 1)); return np.stack([np.sin(f) * (.160 * c + off), y + off * y / .2, np.cos(f) * (.182 * c + off) + .022 * np.exp(-((y + .125) / .045) ** 2) * np.cos(f) ** 2 * (np.cos(f) > 0)], -1)
    S = 26; th = np.arange(S) / S * TAU; c, s = np.cos(th), np.sin(th); pw = lambda v, p: np.sign(v) * np.abs(v) ** p
    hf, hy = rad(50) * pw(c, .75), -.004 + .064 * pw(s, .75); of, oy = rad(112) * pw(c, .8), np.where(s > 0, .160, .172) * pw(s, .85)
    row = lambda k, off: put(loc(lerp(hf, of, k), lerp(hy, oy, k), off)); mid = put(A(0, 0, 0)); ref = lambda q: q - mid
    G = [row(.0, -.010), row(0, .006), row(.07, .009), row(.26, .003), row(.5, .002), row(.76, .002), row(.90, .002), row(.93, .008), row(1, .007), row(1.0, -.006)]
    out.append(skin(bands('mask', G, [0, 0, 1, 1, 1, 1, 2, 2, 2], [('srf_plastic', rgb('#7d1220')), (1, 1, 1), ('srf_plastic', rgb(INK))], 'team_plastic', ref), 'head'))
    G = [row(1.0, -.006), row(.5, -.012), row(0, -.010)]; o = turn(loft('lining', np.array(G), 'srf_plastic', rgb('#24262e')), lambda q: mid - q); out.append(skin(o, 'head'))
    for i in range(7):                                                  # teeth all round the opening
        for top in (1, -1):
            f = rad(-42 + 14 * i); big = 1.35 if i in (1, 5) else 1.; yy = -.004 + top * .064 * (1 - min(1, abs(f) / rad(50)) ** 2.7) ** .37; w = rad(6.6); t = (loc(f - w, yy + top * .006, .011), loc(f + w, yy + top * .006, .011), loc(f, yy - top * .025 * big, .016), loc(f, yy + top * .001, .019)); o = mesh('tooth', put(t), [(0, 3, 2), (3, 1, 2), (0, 1, 3)], 'srf_plastic', rgb('#f3eedd')); out.append(skin(rig.box_uv(turn(o, ref)), 'head'))
    for k in (1, -1):                                                   # angry painted eyes
        e = [(7, .093), (20, .128), (33, .140), (37, .118), (26, .096)]; out.append(fan('meye', put(np.array([loc(rad(k * f), y, .0065) for f, y in e])), 'srf_plastic', '#f7e27a', ref, 'head')); e = [(17, .098), (18, .121), (24, .125), (26, .100)]; out.append(fan('meye', put(np.array([loc(rad(k * f), y, .0095) for f, y in e])), 'srf_plastic', '#15161c', ref, 'head'))
        for i in range(3): f0 = 58 + 11 * i; out.append(fan('slash', put(np.array([loc(rad(k * f), y, .0065) for f, y in ((f0, -.066 + .012 * i), (f0 + 6, -.020 + .010 * i), (f0 + 9, .040), (f0 + 1, -.016 + .010 * i))])), 'srf_plastic', INK, ref, 'head'))
    bar = lambda f, y: out.append(skin(tube('bar', put(loc(f, y, .004 + .012 * np.cos(np.linspace(-1.3, 1.3, len(f))))), .0042, None, 4, 'srf_plastic', rgb(STEEL), (.3, 1, .2), cap=(False, False)), 'head'))
    for y, w in ((-.040, 46), (-.004, 50), (.032, 47)): bar(rad(np.linspace(-w, w, 6)), np.full(6, y))
    for f in (-32, -11, 11, 32): h = .064 * (1 - (abs(f) / 50) ** 2.7) ** .37; bar(np.full(5, rad(f)), np.linspace(-.004 - h, -.004 + h, 5))
    # back plate and its straps
    hp = lambda f, y, o: H_back(f, y, o) + C; fs = np.linspace(-46, 46, 7); G = [hp(fs * .55, .135, .004), hp(fs * .60, .130, .022), hp(fs, .085, .026), hp(fs, .040, .026), hp(fs * .62, .002, .022), hp(fs * .55, -.004, .004)]
    out.append(skin(turn(loft('plate', np.array(G), 'team_plastic', (1, 1, 1), closed=False), mid + A(0, -.1, .05)), 'head'))
    for k in (1, -1):
        for f0, y0, y1 in ((97, .060, .105), (100, -.040, .045)): q = [put(loc(rad(k * f0), y0, -.010)), hp(np.array([k * -78.]), (y1 + .0) * .9, .018)[0], hp(np.array([k * -38.]), y1, .030)[0]]; out.append(skin(tube('mstrap', q, .012, .004, 4, 'srf_plastic', rgb(INK), unit(np.array(q) - mid - A(0, 0, -.05)), 4., cap=(False, False)), 'head'))
    return out

def H_back(f, y, off):
    """Points round the back of the hair. f: degrees from straight back, + = her right."""
    f = rad(np.asarray(f, float)); u = max(0., (y - .02) / .172); c = math.sqrt(max(.05, 1 - u * u)); return np.stack([-np.sin(f) * (.150 * c + off), 0 * f + y, -np.cos(f) * (.166 * c + off) - .012], -1)

def pad(k):
    """Leg pad: rigid on the shin, taller than the knee, exactly as awkward as the real thing."""
    s = 'L' if k > 0 else 'R'; y = A(.078, .092, .140, .210, .226, .242, .345, .361, .377, .455, .471, .487, .575, .592); z0 = curve([(.07, .168), (.13, .122), (.21, .064), (.35, .050), (.47, .070), (.60, .094)], y); w = curve([(.07, .102), (.14, .112), (.4, .110), (.60, .102)], y); d = .082 * A(.62, .95, 1, 1, .74, 1, 1, .74, 1, 1.12, .84, 1.12, 1.0, .6)
    uz = [(-.80, -.02), (-1., .20), (-1.02, .75), (-.84, 1.14), (-.64, .98), (-.58, .74), (-.52, .92), (0, 1.02), (.52, .92), (.58, .74), (.64, .98), (.84, 1.14), (1.02, .75), (1., .20), (.80, -.02), (-.80, -.02)]; G = np.array([np.stack([k * .119 + w * u, y, z0 + d * v], 1) for u, v in uz])
    ids = [1, 0, 0, 0, 1, 1, 2, 2, 1, 1, 0, 0, 0, 1, 1]; c = A(k * .119, 0, .09); pal = [('srf_plastic', rgb(WHITE)), ('srf_plastic', rgb(INK)), (1, 1, 1)]; o = bands('pad', G, ids, pal, 'team_plastic', lambda q: (q - c) * A(1, 0, 1), closed=False); out = [skin(o, 'shin.' + s)]
    for e, dy in ((0, -1), (-1, 1)): out.append(fan('padcap', G[:-1, e], 'srf_plastic', INK, lambda q, dy=dy: np.tile(A(0, dy, 0), (len(q), 1)), 'shin.' + s))
    for yy in (.20, .40):                                          # straps round the calf
        t = np.linspace(-1.75, 1.75, 6) + math.pi; out.append(skin(tube('padstrap', np.stack([k * .117 + .086 * np.sin(t), yy + 0 * t, -.004 + .086 * np.cos(t)], 1), .013, .0045, 4, 'srf_plastic', rgb('#3a3f4c'), np.stack([np.sin(t), 0 * t, np.cos(t)], 1), 4., cap=(False, False)), 'shin.' + s))
    return out

def skate(k):
    s = 'L' if k > 0 else 'R'; S = 10; th = (np.arange(S) + .5) / S * TAU; x = k * .113; bone = 'boot.' + s; ys = A(.050, .080, .110, .135, .170, .225, .27); zf = curve([(.05, .168), (.08, .172), (.11, .148), (.135, .116), (.17, .095), (.27, .088)], ys); zb = curve([(.05, .086), (.12, .082), (.2, .080), (.27, .090)], ys); w = curve([(.05, .056), (.08, .062), (.13, .061), (.2, .066), (.27, .078)], ys)
    def ring(i, a, y): f, b, h = zf[i] + a, zb[i] + a, w[i] + a; p = 2.5; q, r = np.sin(th), np.cos(th); m = (np.abs(q) ** p + np.abs(r) ** p) ** (-1 / p); return np.stack([x + h * q * m, 0 * th + y, (f - b) / 2 + (f + b) / 2 * r * m], 1)
    out = [skin(loft('skate', [ring(i, 0, ys[i]) for i in range(7)] + [ring(6, -.03, .262)], 'srf_leather', rgb(INK) * 1.6, cap=(True, False)), bone)]
    out.append(skin(loft('cowl', [ring(0, -.004, .040), ring(0, .009, .046), ring(1, .009, .086), ring(1, .001, .100)], 'srf_plastic', rgb(WHITE), cap=(True, False)), bone))
    g = tube('guard', A((x, .024, -.102), (x, .022, -.085), (x, .022, .150), (x, .034, .180)), A(.012, .021, .021, .014), A(.018, .0225, .0225, .014), 6, 'team2_cloth', (1, 1, 1), (0, 1, 0), 4., cap=(True, True)); return out + [skin(g, bone)]

def blocker():
    x = A(.630, .640, .72, .83, .888, .900); y = 1.33 + A(.066, .066, .060, .062, .074, .078); out = [tube('blocker', np.stack([-x, y, 0 * x + .002], 1), A(.080, .094, .100, .100, .094, .080), A(.012, .024, .026, .026, .024, .012), 12, 'team_plastic', (1, 1, 1), (0, 1, 0), 5., cap=(True, True))]
    xb = A(.654, .656, .690, .728, .870, .876); G = bb.tube_rings(np.stack([-xb, np.interp(xb, x, y) + .020, 0 * xb + .002], 1), A(.066, .074, .076, .076, .074, .066), A(.004, .013, .014, .014, .013, .004), 10, (0, 1, 0), 5.); mid = lambda q: q - np.stack([q[:, 0], np.interp(-q[:, 0], x, y) + .015, 0 * q[:, 0]], 1)
    out += [bands('board', G, [0, 0, 1, 0, 0], [rgb(WHITE), rgb(INK)], 'srf_plastic', mid)] + [fan('bcap', G[e], 'srf_plastic', WHITE, lambda q, d=d: np.tile(A(d, 0, 0), (len(q), 1)), 'hand.R') for e, d in ((0, 1), (-1, -1))]
    out.append(tube('gcuff', A((-.590, 1.33, 0), (-.615, 1.33, 0), (-.668, 1.33, 0), (-.692, 1.33, 0)), A(.050, .064, .058, .040), None, 12, 'srf_leather', rgb(INK) * 1.3, cap=(False, False))); return [wrist(o, 'R') if o.name.startswith('gcuff') else skin(o, 'hand.R') for o in out]

def trapper():
    """The catching glove she is not allowed to use."""
    c = A(.782, 1.322, .010); out = []
    def back(d): return 1 + .05 * np.cos(np.arctan2(d[:, 2], d[:, 0]) * 9) * smooth(.1, .5, d[:, 1]) * smooth(.95, .5, d[:, 1])
    o = blob('trapper', c, A(.112, .046, .118), 'team_plastic', (1, 1, 1), 16, 6, back)
    def cup(Q): Q = Q.copy(); r = np.linalg.norm((Q - c)[:, [0, 2]] / A(.112, .118), axis=1); low = Q[:, 1] < c[1] - .004; Q[low, 1] = c[1] - .020 + .034 * (1 - np.clip(r[low], 0, 1) ** 2); Q[:, 1] -= .030 * smooth(.02, .115, Q[:, 0] - c[0]); return Q
    out.append(move(o, cup)); rig.paint(o, lambda Q: np.where((Q[:, 1] < c[1] - .001 - .030 * smooth(.02, .115, Q[:, 0] - c[0]))[:, None], .06, 1.) * np.ones((len(Q), 3)))
    t = np.linspace(0, TAU, 17); R = []
    for a in np.linspace(0, TAU, 6)[:-1]: q = np.stack([c[0] + np.cos(t) * (.110 + .015 * math.cos(a)), c[1] - .008 + .015 * math.sin(a) - .030 * smooth(.02, .115, np.cos(t) * .11), c[2] + np.sin(t) * (.116 + .015 * math.cos(a))], 1); R.append(q)
    G = np.array(R + [R[0]]); mid = lambda q: q - np.stack([c[0] + unit(q - c)[:, 0] * .11, 0 * q[:, 0] + c[1] - .008 - .030 * smooth(.02, .115, q[:, 0] - c[0]), c[2] + unit(q - c)[:, 2] * .116], 1); out.append(turn(loft('rim', np.transpose(G, (1, 0, 2)), 'srf_plastic', rgb(WHITE), closed=False), mid))
    for i, z in enumerate((.066, .024, -.020, -.062)):                    # finger stalls stitched on the back
        e = (.862, .884, .882, .856)[i]; X = A(.700, .775, .835, e); Y = c[1] + .046 * np.sqrt(np.clip(1 - ((X - c[0]) / .125) ** 2 - ((z * lerp(.7, 1, (X - .7) / .18) - c[2] * .3) / .128) ** 2, .02, 1)) - .030 * smooth(.02, .115, X - c[0]) + .002
        out.append(tube('stall', np.stack([X, Y, .010 + z * lerp(.72, 1.05, (X - .7) / .18)], 1), A(.013, .017, .0175, .012), A(.007, .012, .012, .007), 5, 'srf_plastic', rgb(INK), (0, 1, 0), cap=(False, True)))
    out.append(tube('web', A((.735, 1.316, .112), (.765, 1.300, .150), (.815, 1.290, .150), (.850, 1.296, .098)), A(.016, .024, .024, .016), .012, 6, 'srf_plastic', rgb(INK), (0, 1, 0), 3., cap=(True, True)))
    out.append(tube('gcuff', A((.592, 1.33, 0), (.602, 1.33, 0), (.676, 1.336, 0), (.690, 1.336, 0)), A(.060, .080, .074, .055), A(.052, .070, .060, .040), 12, 'srf_plastic', rgb(WHITE), (0, 1, 0), 2.6, cap=(True, False))); return [wrist(o, 'L') if o.name.startswith('gcuff') else skin(o, 'hand.L') for o in out]


ALL = {'goth': goth, 'goalie': goalie}
if __name__ == '__main__':
    for n in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else list(ALL)): ALL[n]()
