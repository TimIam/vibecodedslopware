"""yeti: a cheerful man in a rented yeti costume. Foam horns (one taped), an eye hanging by its thread, a belly zip,
and a mouth hole that he looks out of. The fur is the team colour; hands, feet and patches the accent."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rig, base_body as bb
from rig import smooth, extra_bone
from base_body import curve, wobble, rgb, TAU
cd = __import__('char-d'); su, ss, smax, bump, ell, ball, cap = cd.su, cd.ss, cd.smax, cd.bump, cd.ell, cd.ball, cd.cap
rig.reset(); CREAM = '#efe0c0'; FOAM = '#e8c27c'; DARK = '#2c2a33'
def solid(name, how, *a, uvk=1., **k): return cd.uv_scale(rig.skin(cd.sculpt(name, *a, **k), how), uvk)

# ---- the man inside
H = cd.Face(skin='#e9a884', width=1.10, height=.98, depth=1.02, jaw=1.10, chin=.9, cheeks=1.55, nose=1.28, nose_len=.95, nose_up=.002, brow=.7, eye=1.02, eye_gap=.98, blush=1., lips=.8, age=.25,
            open=.024, mw=.046, curl=.017, lid_up=.66, lid_lo=.54, slant=-.10, eye_y=.004, eye_w=1.10, puffy=.5); C = H.C
HOLE = np.array([0, 1.562, 0]); HX, HY = .130, .114
hole = lambda p: (np.sqrt((p[:, 0] / HX) ** 2 + ((p[:, 1] - HOLE[1]) / HY) ** 2) - 1) * HY       # < 0 inside the mouth of the costume
P = cd.head(H, 850, lambda p: (hole(p + C) > .016) | (p[:, 2] < .045), ao=.5) + cd.eyes(H, '#5a3d22', hair='srf_fur', S=12) + cd.brows(H, '#3a2114', 1.5, .050, .9, -.55, .85, mat='srf_fur', raise_=(.006, -.002))
P += cd.teeth(H, '####', .0135, .0125) + cd.tongue(H)
def lip(x, dy, off): return np.array([x, H.mouth_y + dy, float(H.front(x, H.mouth_y + dy, off))]) + C
mo = [cd.uv_scale(o, 1.6) for o in cd.locks([(np.array([lip(k * a, b, c) for a, b, c in ((-.006, .022, .006), (.024, .020, .013), (.050, .008, .014), (.074, .020, .010))]), .019) for k in (1, -1)], '#4a2a18', 'srf_fur', segs=6, n=6, flat=.8, tip='#7a4a2a')]; P += mo

# ---- the suit: one baggy skin with a pot belly and sagging knees
BODY = [(.50, .10), (.56, .170), (.64, .210), (.76, .246), (.88, .260), (1.02, .246), (1.14, .218), (1.24, .192), (1.33, .184), (1.40, .172), (1.46, .156)]
def suit(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; th = np.arctan2(z, x); a = curve(BODY, y); belly = .062 * bump(y, .87, .17) * smooth(-.02, .12, z)
    q = ((x / a) ** 2.2 + (np.abs(z - belly * .5) / (a * (.82 + .14 * smooth(1.18, 1.36, y)) + belly * .5)) ** 2.2) ** (1 / 2.2); d = (q - 1) * a * .86; d = np.maximum(d, np.maximum(y - 1.46, .56 - y))
    d = d - .007 * np.sin(y * 40 + np.sin(th * 2 + 1) * 1.5) * bump(y, .68, .10)                        # it sags where a stomach should be
    cx = .110; ang = np.arctan2(z, x - cx); r = curve([(.05, .082), (.12, .100), (.20, .104), (.32, .098), (.47, .106), (.62, .118), (.80, .12)], y); d = su(d, np.maximum(np.hypot(x - cx, z - .012 * bump(y, .47, .10)) - r - .006 * np.sin(y * 46 + np.sin(ang * 2 + p[:, 0] * 9) * 1.4) * bump(y, .26, .12), np.maximum(.045 - y, y - .84)), .045)
    d = smax(d, .017 - .06 * smooth(.56, .64, y) - x, .008)                  # daylight between the legs, or the mesh webs them together
    y0 = 1.33 - .036 * smooth(.32, .10, x); r = curve([(.10, .055), (.18, .074), (.28, .088), (.42, .087), (.56, .092), (.66, .084), (.72, .06)], x)
    s = np.hypot(y - y0 + .014 * smooth(.25, .4, x), z) - r - .005 * np.sin(x * 48 + np.sin(np.arctan2(p[:, 1] - y0, z) * 2) * 1.4) * bump(x, .50, .14); d = su(d, np.maximum(s, x - .700), .045)
    return d + .005 * bump(x, .175, .04) * bump(y, 1.20, .05)
def furcol(Q): return np.ones((len(Q), 3)) * (.70 + .22 * smooth(.05, .9, Q[:, 1]) + .06 * wobble(Q[:, 0] * 14, Q[:, 1] * 11, Q[:, 2] * 14, seed=3.))[:, None]
P.append(solid('suit', 'auto', suit, (-.74, .04, -.29), (.74, 1.48, .34), .007, 1390, 'team_fur', furcol, cut=lambda Q: (Q[:, 1] > 1.44) | (np.abs(Q[:, 0]) > .690) | (Q[:, 1] < .055)))

# ---- cream belly with the zip
def belly(Q): return np.sqrt((Q[:, 0] / .148) ** 2 + ((Q[:, 1] - .955) / .285) ** 2.0) - 1
def bellyf(p): return smax(smax(suit(p) - .012, belly(p) * .16, .014), .02 - p[:, 2], .01)
B = solid('belly', 'auto', bellyf, (-.17, .64, .0), (.17, 1.27, .36), .006, 200, 'srf_fur', lambda Q: rgb(CREAM) * (.80 + .20 * smooth(.62, 1.1, Q[:, 1]))[:, None], cut=lambda Q: suit(Q) < .004, uvk=1.3); P.append(B)
P += cd.zipper(bellyf, .725, 1.165, tape='#7a5b40', teeth_='#ffc95c', n=11, w=.019, pull=1.5, how='auto', ob=B)

# ---- the head: a foam pear with fur on
def shell(p):
    d = ell(p, (0, 1.715, -.012), (.190, .205, .190)); d = su(d, ell(p, (0, 1.548, .008), (.216, .172, .196)), .07); return d - .004 * np.sin(p[:, 1] * 30 + p[:, 0] * 11)
def headf(p): return smax(smax(shell(p), -smax(hole(p), .035 - p[:, 2], .01), .012), 1.385 - p[:, 1], .02)
def headcol(Q): inside = (hole(Q) < .004) & (shell(Q) < -.006); return furcol(Q) * np.where(inside, .22, 1)[:, None]
P.append(solid('head', 'head', headf, (-.24, 1.36, -.23), (.24, 1.94, .24), .006, 620, 'team_fur', headcol, cut=lambda Q: (Q[:, 1] < 1.395) | (hole(Q) < -.02) & (Q[:, 2] < .05) & (shell(Q) < -.03)))
# cream muzzle round the hole, soft and fat
def muz(p):
    q = np.stack([p[:, 0], p[:, 1], p[:, 2]], 1); m = hole(q); z0 = np.maximum(np.sqrt(np.clip(1 - (p[:, 0] / .235) ** 2 - ((p[:, 1] - 1.57) / .235) ** 2, .02, 1)) * .200, .02); return np.hypot(m - .024, (p[:, 2] - z0 + .004) * .9) - .030 - .004 * np.sin(np.arctan2(p[:, 0], p[:, 1] - 1.56) * 7)
P.append(solid('muzzle', 'head', muz, (-.20, 1.38, .02), (.20, 1.74, .26), .0055, 380, 'srf_fur', lambda Q: rgb(CREAM) * (.55 + .45 * smooth(-.008, .010, hole(Q)))[:, None], cut=lambda Q: (shell(Q) < -.012) & (hole(Q) > .012), uvk=1.4))
def muzfront(x, y): x, y = np.atleast_1d(x), np.atleast_1d(y); return cd.cast(muz, np.stack([x, y, 0 * x], 1), np.tile([0, 0, 1.], (len(x), 1)), .35)[:, 2]
# foam teeth hang in the opening
def tooth(a, r, h, down=1, tw=0.):
    x, y = (HX - .004) * np.sin(a), HOLE[1] + (HY - .004) * np.cos(a) ; z = .178 - .30 * x * x / .13; d = np.array([-.25 * np.sin(a) + tw, -down, .10]); d /= np.linalg.norm(d); p0 = np.array([x, y + .014 * down, z]); t = np.array([0, .55, 1.])
    return rig.skin(bb.tube('fang', p0 + d * (h * t)[:, None], r * np.array([1., .74, .06]), r * .7 * np.array([1., .74, .06]), 6, 'srf_plastic', lambda Q: rgb('#fff3d4') * (.72 + .28 * smooth(0, h * .5, np.linalg.norm(Q - p0, axis=1)))[:, None], (0, 0, 1), cap=(False, False)), 'head')
P += [tooth(a, r, h) for a, r, h in ((-.92, .017, .050), (-.52, .015, .036), (-.17, .014, .031), (.17, .014, .033), (.52, .015, .036), (.92, .017, .050))] + [tooth(np.pi + a, .017, .046, -1) for a in (-.72, .72)]
# nose button
nz = cd.cast(shell, np.array([[0, 1.735, 0]]), np.array([[0, 0, 1.]]))[0]; P.append(rig.skin(bb.blob('nose', nz + [0, -.004, .012], (.036, .024, .024), 'srf_plastic', rgb(DARK), 9, 5), 'head'))

# ---- costume eyes: ping-pong balls. His right one has come off and swings on its thread
def pingpong(c, r, look, bone):
    look = np.array(look, float); look /= np.linalg.norm(look); u = np.cross((0, 1, 0), look); u /= np.linalg.norm(u); w = np.cross(look, u); th = np.arange(12) / 12 * TAU; a = np.array([.0, .50, .56, 1.15, 1.95, 3.0]); col = np.repeat(np.array([rgb('#121118')] * 2 + [rgb('#fbf6ea')] * 3 + [rgb('#e6dcc6')]), 12, 0)
    G = np.array([look * np.cos(q) + np.sin(q) * (np.cos(th)[:, None] * u + np.sin(th)[:, None] * w) for q in a]) * r + c; o = bb.loft('pingpong', G, 'srf_plastic', col); cd.set_normals(o, (rig.verts_of(o) - c) / r); out = [rig.skin(o, bone)]
    h = look + u * .25 + np.array([0, .30, 0]); h /= np.linalg.norm(h); hu = np.cross((0, 1, 0), h); hu /= np.linalg.norm(hu); hw = np.cross(h, hu); g = np.array([h * 1. + q * (np.cos(th[::2])[:, None] * hu + np.sin(th[::2])[:, None] * hw) for q in (.16, .001)]); g = g / np.linalg.norm(g, axis=2, keepdims=True) * r * 1.02 + c; o = bb.loft('pingglint', g, 'srf_plastic', (1, 1, 1)); o['ao'] = 0.; return out + [rig.skin(o, bone)]
def socket(x, y): s = cd.cast(shell, np.array([[0, y, 0.]]), np.array([[x, 0, .16]]) / np.hypot(x, .16))[0]; return s, cd.normals(shell, s[None], .01)[0]
s, n = socket(.082, 1.800); P += pingpong(s + n * .018, .055, (.10, .16, 1.), 'head')
s, n = socket(-.082, 1.800); T = cd.np.cross((0, 1, 0), n); T /= np.linalg.norm(T); B2 = np.cross(n, T); th = np.arange(12) / 12 * TAU
P.append(rig.skin(bb.loft('socket', np.array([s + n * h + r * (np.cos(th)[:, None] * T + np.sin(th)[:, None] * B2) for r, h in ((.050, -.012), (.046, .008), (.034, .006), (.004, .005))]), 'srf_fur', lambda Q: rgb('#3a2f2c') * (.4 + .6 * smooth(.02, .045, np.linalg.norm(Q - s, axis=1)))[:, None]), 'head'))
e0 = s + n * .012 + [0, -.016, 0]; ec = np.array([-.178, 1.640, .225]); extra_bone('jig_eye', 'head', e0, .55, .55)
P += [rig.skin(bb.tube('thread', np.array([e0, e0 + [-.030, -.030, .035], ec + [.020, .080, -.006], ec + [0, .046, 0]]), .0042, None, 5, 'srf_plastic', rgb('#c4302a'), cap=(False, False)), 'jig_eye')] + pingpong(ec, .052, (-.25, -.35, 1.), 'jig_eye')
for a in (.6, 2.3, 4.4):                                                  # broken stitches
    q = s + (np.cos(a) * T + np.sin(a) * B2) * .036; P.append(rig.skin(bb.tube('thread', np.array([q + n * .002, q + n * .016 + (np.cos(a) * T + np.sin(a) * B2) * .012, q + n * .014 + (np.cos(a) * T + np.sin(a) * B2) * .030]), .0036, None, 4, 'srf_plastic', rgb('#c4302a'), cap=(False, False)), 'head'))
# ---- foam horns, one snapped and taped
def horn(k, pts, rad, seg=7):
    pts = np.array(pts, float); t = np.linspace(0, 1, len(pts)); TT = np.linspace(0, 1, seg); path = np.stack([curve(list(zip(t, pts[:, i])), TT) for i in range(3)], 1); r = rad * np.array([1.12, .98, .88, .74, .56, .34, .08]) * (1 + .05 * np.cos(np.arange(seg) * np.pi)); path[:, 0] *= k
    return rig.skin(bb.tube('horn', path, r, None, 9, 'srf_plastic', lambda Q: rgb(FOAM) * (.62 + .5 * smooth(1.82, 2.03, Q[:, 1]))[:, None], (0, 0, 1), cap=(False, True)), 'head')
P.append(horn(1, [(.115, 1.850, -.015), (.185, 1.915, -.015), (.225, 1.985, -.005), (.205, 2.075, .020)], .047))
P.append(horn(-1, [(.115, 1.850, -.015), (.190, 1.915, -.015), (.232, 1.965, -.010), (.300, 1.945, .015)], .047))
P.append(rig.skin(bb.tube('tape', np.array([(-.196, 1.920, -.015), (-.212, 1.940, -.014), (-.228, 1.955, -.012), (-.246, 1.962, -.008)]), .0465, .0455, 9, 'srf_plastic', lambda Q: rgb('#b9c0c6') * (.8 + .2 * np.sin(Q[:, 1] * 300))[:, None], cap=(False, False)), 'head'))

# ---- paws and feet in the accent colour
def paw(k):
    def f(p):
        x, y, z = p[:, 0] * k - .672, p[:, 1] - 1.33, p[:, 2]; q = np.stack([x, y, z], 1); d = ell(q, (.055, -.004, 0), (.066, .042, .058))
        for zz, L, sp in ((.036, .150, .044), (.0, .166, .0), (-.036, .148, -.046)): d = su(d, cd.path(q, np.array([(.08, -.004, zz * .9), (.08 + (L - .08) * .55, -.010, (zz + sp) / 2), (L, -.030, sp)]), [.025, .0245, .0225]), .010)
        d = su(d, cd.path(q, np.array([(.030, -.008, .035), (.058, -.018, .070), (.088, -.030, .088)]), [.024, .025, .022]), .012); d = su(d, np.maximum(np.hypot(y, z) - .052, np.maximum(-.035 - x, x - .04)), .02); return ss(d, ball(q, (.088, -.080, .010), .048), .014)
    pad = lambda Q: np.where(((Q[:, 1] < 1.318 - .012) & (np.abs(Q[:, 0]) > .70))[:, None], .55, 1.) * (np.ones((len(Q), 3)))
    out = [rig.skin(cd.sculpt('paw', f, (min(k * .62, k * .88), 1.23, -.12), (max(k * .62, k * .88), 1.42, .135), .0045, 345, 'team2_fur', pad, cut=lambda Q: np.abs(Q[:, 0]) < .650), 'hand.L' if k > 0 else 'hand.R')]
    for a, b in (((.158, -.018, .044), (.197, -.052, .047)), ((.174, -.018, 0), (.215, -.054, 0)), ((.156, -.018, -.046), (.194, -.052, -.050)), ((.094, -.024, .096), (.122, -.050, .120))):
        a, b = (np.array([(.672 + v[0]) * k, 1.33 + v[1], v[2]]) for v in (a, b)); m = (a + b) / 2 + [0, .008, 0]; out.append(rig.skin(bb.tube('claw', np.array([a, m, b]), np.array([.0135, .0105, .002]), None, 4, 'srf_plastic', lambda Q: rgb('#fff3d4') * .92, cap=(False, False)), 'hand.L' if k > 0 else 'hand.R'))
    return out
def foot(k):
    cx = .114 * k; bone = 'boot.L' if k > 0 else 'boot.R'
    def f(p):
        x, y, z = (p[:, 0] - cx) * k, p[:, 1], p[:, 2]; q = np.stack([x, y, z], 1); d = ell(q, (0, .052, .045), (.088, .074, .145)); d = su(d, np.maximum(np.hypot(x, z) - .080, np.maximum(.03 - y, y - .13)), .04)
        for xx, zz, r in ((-.052, .168, .034), (.004, .188, .038), (.058, .164, .033)): d = su(d, ell(q, (xx, .040, zz), (r, r * 1.05, r * 1.25)), .012)
        return smax(d, .002 - y, .006)
    out = [rig.skin(cd.sculpt('foot', f, (cx - .13, -.01, -.13), (cx + .13, .14, .26), .006, 260, 'team2_fur', lambda Q: np.ones((len(Q), 3)) * (.62 + .38 * smooth(.0, .06, Q[:, 1]))[:, None], cut=lambda Q: Q[:, 1] > .118), bone)]
    for xx, zz in ((-.052, .205), (.004, .230), (.058, .200)):
        a = np.array([cx + xx * k, .040, zz]); out.append(rig.skin(bb.tube('claw', np.array([a, a + [0, .002, .022], a + [0, -.016, .040]]), np.array([.0165, .013, .002]), None, 4, 'srf_plastic', lambda Q: rgb('#fff3d4') * .92, cap=(False, False)), bone))
    return out
for k in (1, -1): P += paw(k) + foot(k)

# ---- what is behind him: a stub tail, a patch, the care label nobody read
extra_bone('jig_tail', 'hips', (0, .80, -.200), .9, 0.)
P.append(rig.skin(bb.blob('tail', (0, .815, -.248), (.060, .066, .062), 'team2_fur', lambda Q: furcol(Q) * 1.15, 8, 5), 'jig_tail'))
su_ = P[[o.name for o in P].index('suit')]
P += bb.patch(su_, 'patch', -.080, 1.075, .072, .066, 'team2_fur', (1, 1, 1), .016, front=False, nx=5, ny=4, how='auto')
zb = float(bb.on_surface(su_, .055, .742, False)); lab = np.array([(.055, .752, zb + .004), (.055, .735, zb - .020), (.057, .705, zb - .030), (.060, .672, zb - .026)]); P.append(rig.skin(bb.tube('label', lab, .024, .0022, 6, 'srf_plastic', rgb('#fbf8ef'), (0, 0, 1), 4.), 'hips'))

# ---- fur locks: where the outline shows. Rows run round each limb; every lock lies the way the pile is combed
def ring(n, a0=0., a1=TAU, jit=.12, seed=0): r = np.random.default_rng(seed); return np.linspace(a0, a1, n, endpoint=a1 - a0 < TAU - .01) + r.normal(0, jit, n) * (a1 - a0) / n
loc = []; side = 0
R0 = np.random.default_rng(77)
def ok(R):                                                             # none under the patch, none on the wrong leg
    b = (np.abs(R[:, 0] + .080) < .085) & (R[:, 1] > 1.02) & (R[:, 1] < 1.26) & (R[:, 2] < 0) & (np.abs(R[:, 0]) < .2); return ~b & (R[:, 0] * side > -1 if side == 0 else R[:, 0] * side > .035)
def rows(f, items, how, length, width, lift, flow, name, seed): R = np.concatenate(items); R = R[ok(R) & (np.abs(f(R)) < .006)]; loc.append(cd.tufts(name, f, R, flow, length, width, lift, 'team_fur', lambda q: furcol(q) * 1.12, how, seed))
B_ = lambda y, n, a0, a1, sd: cd.ringroots(suit, (0, y, 0), np.stack([np.sin(ring(n, a0, a1, seed=sd)), R0.normal(0, .10, n), np.cos(ring(n, a0, a1, seed=sd))], 1), .5)
front = .78                                                              # leave the cream belly free
rows(suit, [B_(y, n, front, TAU - front, i) for i, (y, n) in enumerate(((1.17, 9), (1.03, 11), (.89, 12), (.75, 12)))], 'auto', .150, .080, .030, (0, -1, 0), 'locksT', 1)
def limb(k, xs, n, sd): return [q[np.abs(q[:, 0]) > x - .06] for x, q in zip(xs, limb_(k, xs, n, sd))]
def limb_(k, xs, n, sd): return [cd.cast(suit, np.tile([x * k, 1.325, 0], (n, 1)), np.stack([R0.normal(0, .22, n), np.sin(ring(n, seed=sd + i)), np.cos(ring(n, seed=sd + i))], 1), .3) for i, x in enumerate(xs)]
rows(suit, [B_(1.355, 12, 0., TAU, 31)], 'auto', .150, .088, .040, (0, -1, 0), 'mane', 33)      # a ruff, so the head has no neck to sit on
for k in (1, -1):
    side = k
    rows(suit, limb(k, (.27, .385, .50, .605), 6, 7 + k), 'arm', .135, .076, .030, (k, -.25, 0), 'locksA', 5 + k)
    def leg(y, n, sd): a = ring(n, seed=sd); return cd.cast(suit, np.tile([.112 * k, y, 0], (n, 1)), np.stack([np.sin(a), R0.normal(0, .22, n), np.cos(a)], 1), .3)
    rows(suit, [leg(y, n, i + 3 + k) for i, (y, n) in enumerate(((.50, 6), (.36, 7), (.225, 8)))], 'leg.L' if k > 0 else 'leg.R', .145, .078, .028, (0, -1, 0), 'locksL', 9 + k)
side = 0
def hd(y, n, a0, a1, sd): a = ring(n, a0, a1, seed=sd); return cd.cast(shell, np.tile([0, y, -.005], (n, 1)), np.stack([np.sin(a), R0.normal(0, .10, n), np.cos(a)], 1), .4)
rows(shell, [hd(1.80, 9, 1.0, TAU - 1.0, 1), hd(1.68, 10, 1.05, TAU - 1.05, 2), hd(1.555, 11, 1.12, TAU - 1.12, 3), hd(1.44, 12, .9, TAU - .9, 4)], 'head', .140, .078, .032, (0, -1, 0), 'locksH', 21)
a = ring(7, seed=6); rows(shell, [cd.cast(shell, np.tile([0, 1.70, -.01], (7, 1)), np.stack([np.sin(a) * .38, np.ones(7), np.cos(a) * .38], 1) / np.hypot(1, .38), .4)], 'head', .16, .078, .06, (.45, .15, 1.), 'locksC', 23)
P += loc
if __name__ == '__main__': rig.export('yeti', P, path=os.environ.get('CHAR_OUT'), tri_limit=int(os.environ.get('TRI', 9000)))
