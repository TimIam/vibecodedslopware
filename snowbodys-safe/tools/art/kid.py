"""kid: standard height, looks small: a very big head, no neck, stubby legs and a jacket two sizes too full."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rig, base_body as bb
from rig import smooth
from base_body import curve, wobble, rgb, TAU
cd = __import__('char-d'); su, ss, bump = cd.su, cd.ss, cd.bump
rig.reset(); FUR = '#f4e8d2'; HAIR = 'srf_fur'
def solid(name, bone, *a, uvk=1., **k): return cd.uv_scale(rig.skin(cd.sculpt(name, *a, **k), bone), uvk)

# ---- the face
H = cd.Face(skin='#f3bb98', width=1.27, height=1.10, depth=1.06, jaw=.92, chin=.62, cheeks=1.75, nose=.84, nose_len=.74, nose_up=.002, brow=.15, eye=1.17, eye_gap=1.0, blush=1., lips=.62,
            open=.030, mw=.056, curl=.021, lid_up=.72, lid_lo=.62, slant=.06, eye_y=-.004, eye_z=.004, eye_w=1.08, mouth_up=.004); C = H.C
hidden = lambda p: (p[:, 1] > .125) | ((p[:, 2] < -.035) & (p[:, 1] > -.075)) | (np.abs(p[:, 0]) > .150) & (p[:, 2] < .03) & (p[:, 1] > -.05) | (p[:, 1] < -.150) & (p[:, 2] < .03)
P = cd.head(H, 1300, hidden) + cd.eyes(H, '#4f9a3e', size=.92, hair=HAIR, S=14, look=(0, .04)) + cd.brows(H, '#b5541f', 1.35, .044, .9, -.25, .85, mat=HAIR, raise_=(.005, 0))
P += cd.teeth(H, '##.##', .0148, .0145, grow={1: 1.15, 3: 1.1}) + cd.tongue(H) + bb.freckles(H, 12, '#c9764a')

# ---- jacket: body and arms are one skin, a bell that ends at the hips
CH = bb.CHANNEL
def puff(s, amt): t = np.abs(((s / CH) % 1) * 2 - 1); return amt * (1 - t ** 3.0)      # soft swells between seams on multiples of 13 cm
BODY = [(.60, .226), (.64, .246), (.74, .262), (.90, .254), (1.02, .240), (1.14, .214), (1.24, .186), (1.31, .160), (1.37, .125), (1.42, .098)]
def coat(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; th = np.arctan2(z, x); n = wobble(th * 2.2, np.floor(y / CH) * 1.9, seed=.7)
    a = curve(BODY, y); belly = .034 * bump(y, .90, .15) * smooth(-.02, .12, z); q = ((x / a) ** 2.3 + (np.abs(z - belly * .5) / (a * .84 + belly * .5)) ** 2.3) ** (1 / 2.3)
    d = (q - 1) * a * .86 - puff(y, .022) * (1 + .35 * n) * smooth(1.42, 1.30, y); d = cd.smax(d, .630 + .008 * np.sin(th * 5) - y, .022); d = np.maximum(d, y - 1.425)
    d = ss(d, np.maximum(q - .82, y - .67) * .2, .012)                    # hollow under the hem
    y0 = 1.33 - .034 * smooth(.32, .10, x); na = wobble(np.arctan2(p[:, 1] - y0, z) * 2, np.floor(x / CH) * 1.7 + np.sign(p[:, 0]), seed=4.); r = curve([(.10, .050), (.18, .066), (.27, .083), (.40, .090), (.53, .087), (.59, .076), (.635, .050), (.69, .046)], x)
    s = np.hypot(y - y0 + .010 * smooth(.25, .4, x), z) - r - puff(x, .016) * smooth(.12, .24, x) * smooth(.645, .59, x) * (1 + .4 * na); d = su(d, np.maximum(s, x - .685), .040)
    return d + .006 * bump(x, .175, .04) * bump(y, 1.21, .05)
def yoke(Q): return np.ones((len(Q), 3)) * (.84 + .16 * smooth(.62, .90, Q[:, 1]))[:, None]
P.append(solid('jacket', 'auto', coat, (-.71, .60, -.31), (.71, 1.45, .35), .0065, 1650, 'team_puffer', yoke, cut=lambda P: (P[:, 1] > 1.40) & (np.abs(P[:, 0]) < .13) | (np.abs(P[:, 0]) > .672)))

# ---- padded snow trousers in a deeper shade, stuffed into the boots
def trousers(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; cx = .112; th = np.arctan2(z, x - cx); n = wobble(th * 2, y * 14, seed=2. + np.sign(p[:, 0]))
    r = curve([(.20, .078), (.235, .094), (.285, .116), (.36, .114), (.45, .110), (.60, .120), (.86, .116)], y); d = np.hypot(x - cx, z - .010 * bump(y, .47, .09)) - r - .007 * n - .005 * np.sin(y * 58 + 1.4 * np.sin(th * 2 + 1)) * bump(y, .30, .10)
    d = np.maximum(d, np.maximum(.21 - y, y - .86)); d = su(d, cd.ell(p, (0, .72, -.004), (.215, .190, .185)), .05)
    return cd.smax(d, .014 - .06 * smooth(.57, .64, y) - x, .006)           # a gap, or the legs web together
P.append(solid('trousers', 'leg', trousers, (-.26, .20, -.22), (.26, .88, .23), .006, 560, 'team', lambda Q: np.ones((len(Q), 3)) * (.34 + .22 * smooth(.2, .6, Q[:, 1]))[:, None], cut=lambda P: (P[:, 1] > .70) | (P[:, 1] < .222)))
tr_ = P[-1]
for k in (1, -1):                                                         # knee patches: weights as the trousers under them
    q = bb.patch(tr_, 'knee', k * .112, .455, .054, .064, 'team2_knit', (1, 1, 1), .010, nx=5, ny=5, how='leg'); P += q
j = P[[o.name for o in P].index('jacket')]
P += cd.zipper(coat, .655, 1.33, tape=FUR, teeth_='#ffffff', n=20, ob=j, how='auto')
P += bb.patch(j, 'pocket', .130, .845, .046, .050, 'team2_knit', (1, 1, 1), .010, nx=4, ny=4, how='auto')

# ---- hood thrown back, a fleece-lined heap behind the neck: what you see of him from behind
def hood(p):
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; o = cd.ell(p, (0, 1.375, -.135), (.170, .088, .092)); o = su(o, cd.ell(p, (0, 1.290, -.185), (.100, .085, .055)), .05); return ss(o, cd.ell(p, (0, 1.450, -.105), (.134, .075, .078)), .015) - .004 * np.sin(x * 40 + y * 25)
P.append(solid('hood', 'torso', hood, (-.21, 1.16, -.28), (.21, 1.48, .0), .0055, 290, 'team_puffer', lambda Q: np.ones((len(Q), 3)) * np.where(cd.ell(Q, (0, 1.450, -.105), (.134, .075, .078)) < .006, .40, .92)[:, None], cut=lambda P: P[:, 2] > -.045))
a = np.linspace(-1.75, 1.75, 16); rim = np.stack([.148 * np.sin(a), 1.427 + .012 * np.cos(a), -.120 - .086 * np.cos(a)], 1)
P.append(cd.uv_scale(rig.skin(bb.tube('ruff', rim, .028 * (1 + .16 * np.sin(np.arange(16) * 2.4)), None, 6, 'srf_fur', rgb(FUR), cap=(True, True)), 'torso'), 1.8))

# ---- boots, mittens on strings, scarf
for k in (1, -1): P += cd.boot(k, 'srf_plastic', '#5a4438', '#ecdcb8', .245, .98, 1.10, 220, 1.12, fur=FUR, flare=.012) + cd.mitten(k, size=1.16, cuff=1.18, cuff_in=.622)
for k in (1, -1): P += cd.ribbon('string', [(k * .600, 1.255, .02), (k * .635, 1.212, .03), (k * .672, 1.215, .03), (k * .700, 1.262, .02)], .0045, .0045, 'team2_knit', '#ffffff', 'arm', n=5, segs=3)
def wrap(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]; a = np.arctan2(x, z); r = np.hypot(x / 1.06, z); yc = 1.408 - .012 * np.cos(a); v = (y - yc) / .052; fold = .007 * np.sin(v * 5.5 + np.sin(a + .6) * 1.6 + 1) + .004 * np.sin(a * 6 + v * 2)
    return np.sqrt(((r - .108 + .012 * v) / .040) ** 2 + v ** 2) * .040 - .040 - fold
P.append(solid('scarf', 'neck', wrap, (-.19, 1.32, -.19), (.19, 1.50, .19), .0055, 340, 'team2_knit', cut=lambda P: np.hypot(P[:, 0], P[:, 2]) < .088))
t = np.linspace(0, 1, 7); py = 1.40 - .24 * t; tail = np.stack([.052 + .018 * t, py, cd.cast(coat, np.stack([.052 + .018 * t, py, 0 * t], 1), np.tile([0, 0, 1.], (7, 1)))[:, 2] + .020], 1); tail[0, 2] = .130; tail[1, 2] = max(tail[1, 2], .165)
rig.extra_bone('jig_scarf1', 'chest', tail[1], .8, .8); rig.extra_bone('jig_scarf2', 'jig_scarf1', tail[4], .6, .8)
sc = lambda Q: np.ones((len(Q), 3)) * np.where((Q[:, 1] < 1.225) & (Q[:, 1] > 1.185), .55, 1)[:, None]
P.append(rig.skin_chain(bb.tube('scarftail', tail, np.array([.034, .042, .044, .046, .048, .050, .050]), .014, 8, 'team2_knit', sc, (0, 0, 1), 3., cap=(False, True)), ['jig_scarf1', 'jig_scarf2'], tail[-1], 'chest'))

# ---- hair and a knitted hat with ear flaps, cords and a silly pom-pom
def lockz(pts, r): return ([(x, y, float(H.front(x, y, (.004, .013, .013)[i]))) + C for i, (x, y) in enumerate(pts)], r)
P += [cd.uv_scale(o, 1.5) for o in cd.locks([lockz(q, r) for q, r in (([(-.092, .118), (-.112, .090), (-.138, .058)], .024), ([(-.030, .126), (-.044, .100), (-.082, .078)], .027), ([(.030, .126), (.050, .098), (.030, .072)], .025), ([(.088, .116), (.112, .090), (.136, .050)], .024))], '#a8481a', HAIR, segs=5, n=5, tip='#d9742c')]
def nape(p): q = p - C; a = np.arctan2(q[:, 0], -q[:, 2]); return cd.smax(H.sdf(q) - .022 - .004 * np.sin(a * 15), np.maximum(q[:, 1] - .06, np.maximum(-.095 - q[:, 1] - .012 * np.sin(a * 7.5), q[:, 2])), .008)
P.append(solid('nape', 'head', nape, C - [.23, .13, .21], C + [.23, .07, .02], .005, 180, HAIR, lambda Q: rgb('#a8481a') * (.6 + .5 * smooth(-.10, .02, Q[:, 1] - C[1]))[:, None], cut=lambda P: H.sdf(P - C) < .010, uvk=1.5))
brim = lambda ph: .098 - .034 * (1 - np.cos(ph)) / 2 - .165 * np.exp(-((np.abs(ph) - 1.62) / .38) ** 4)
base = lambda q: H.base(np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1))
def hat(p):
    q = p - C; w = q.copy(); w[:, 1] = w[:, 1] / (1 + .17 * smooth(.06, .26, w[:, 1])); ph = np.arctan2(q[:, 0], q[:, 2]); d0 = base(w)
    return cd.smax(cd.smax(d0 - .027 - .003 * np.cos(ph * 7 + q[:, 1] * 12), (brim(ph) * smooth(.02, .08, np.hypot(q[:, 0], q[:, 2])) - q[:, 1]) * .55, .010), -(d0 - .010), .006)
P.append(solid('hat', 'head', hat, C - [.25, .16, .23], C + [.25, .29, .24], .0055, 560, 'team_knit', lambda Q: np.ones((len(Q), 3)) * (.86 + .14 * smooth(.05, .16, Q[:, 1] - C[1]))[:, None], cut=lambda P: base(P - C) < .018))
n = 30; ph = np.linspace(-np.pi, np.pi, n + 1)[:-1]; ph = ph + .16 * np.sin(ph * 2) * -1; b = brim(ph) + .004; dirs = np.stack([np.sin(ph), 0 * ph, np.cos(ph)], 1)
edge = cd.cast(lambda p: base(p) - .025, np.stack([0 * b, b, 0 * b], 1), dirs, .30) + C; R = []; rng = np.arange(n)
for a in np.linspace(0, TAU, 6)[:-1]: k = 1 + .13 * np.sin(rng * 2.4 + a * 2); R.append(edge + dirs * (.022 * np.cos(a) * k)[:, None] + np.array([0, 1, 0]) * (.025 * np.sin(a) * k)[:, None])
R = np.array(R + [R[0]]); tr = bb.loft('trim', np.transpose(R, (1, 0, 2))[np.r_[0:n, 0]], 'srf_fur', rgb(FUR), closed=False); bb._outward(tr, C, ring=True); P.append(cd.uv_scale(rig.skin(tr, 'head'), 1.8))
top = C + [0, .252, -.020]; pm = bb.pom(top, .068, 'jig_pom', color=FUR, stiff=1.0); P += [cd.uv_scale(pm[0], 1.8)]
for sd, k in (('L', 1), ('R', -1)):                                       # cords from the flaps
    f0 = C + [k * .200, -.090, .012]; nm = 'jig_cord' + sd; rig.extra_bone(nm, 'head', f0, .8, .7); t = np.linspace(0, 1, 5)
    P.append(rig.skin(bb.tube('cord', np.stack([f0[0] + k * .010 * t, f0[1] - .120 * t, f0[2] + .012 * t], 1), .0095, None, 5, 'team2_knit', (1, 1, 1), (0, 0, 1), cap=(False, False)), nm)); P.append(rig.skin(bb.blob('tassel', f0 + [k * .010, -.135, .012], (.021, .030, .021), 'team2_knit', (1, 1, 1), 6, 4), nm))
if __name__ == '__main__': rig.export('kid', P, path=os.environ.get('CHAR_OUT'), tri_limit=int(os.environ.get('TRI', 9000)))
