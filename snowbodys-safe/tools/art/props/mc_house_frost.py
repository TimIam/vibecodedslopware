# The Frost family house: immaculate, symmetrical where it can be, lit to the millimetre. Backdrop, seen from the front and sides. 17 x 9.5 x 10.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_house_frost', kind='hero', seed=3)
P, WARM, COOL = 'srf_paint', 'glow_ffd08a', 'glow_a9ecff'
wall, white, navy, roofc = '#7b9dbf', '#ffffff', '#304e74', '#4a5058'
def bx(x0, x1, y0, y1, z0, z1, c, mat=P, bevel=0, **kw):
    kw.setdefault('wear', .1); kw.setdefault('dirt', 0)
    return p.box((x1 - x0, y1 - y0, z1 - z0), mat, c, at=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), bevel=bevel, **kw)

def clap(o, r, width, z0, z1, gable=None, step=.25, c=wall):
    """Real clapboards: each course leans out at its foot. o = left end as seen from outside, r = direction to the right.
    gable(z) -> (left, right) limits."""
    o, r = Vector(o), Vector(r); n = Vector((r.y, -r.x, 0)); V, F, T = [], [], []; z = z0; k = 0
    while z < z1 - .02:
        h = min(step, z1 - z); a, b = gable(z + h * .5) if gable else (0, width)
        if b - a > .1:
            m = max(1, int((b - a) / 3)); j = p.rnd.uniform(.93, 1.05)
            for i in range(m):
                xs = (a + (b - a) * i / m, a + (b - a) * (i + 1) / m); q = len(V)
                for x in xs: V += [o + r * x + Vector((0, 0, z)), o + r * x + n * .045 + Vector((0, 0, z)), o + r * x + n * .006 + Vector((0, 0, z + h))]
                T += [(.55,) * 3, (1.08 * j,) * 3, (.86 * j,) * 3] * 2; F += [(q + 1, q + 4, q + 5, q + 2), (q, q + 3, q + 4, q + 1)]
        z += h; k += 1
    return p.mesh(V, F, P, c, tint=T, smooth=20, wear=0, dirt=.25, vary=.04, top='#8badcc')

def window(x, z, w, h, y, cols=2, rows=2, shutters=True, curtain=True, sill=True):
    """Centre x, foot z, on a wall at y facing the front."""
    t = .10; g = p.mesh([(x - w / 2, y - .065, z), (x + w / 2, y - .065, z), (x + w / 2, y - .065, z + h), (x - w / 2, y - .065, z + h)], [(0, 1, 2, 3)], WARM, '#ffd08a')
    bx(x - w / 2 - t, x + w / 2 + t, y - .13, y + .02, z + h, z + h + .16, white, bevel=.02); bx(x - w / 2 - t, x - w / 2, y - .115, y + .02, z, z + h, white); bx(x + w / 2, x + w / 2 + t, y - .115, y + .02, z, z + h, white)
    if sill: sills.append(bx(x - w / 2 - .16, x + w / 2 + .16, y - .20, y + .02, z - .10, z, white, bevel=.02))
    if curtain:                   # two drawn-back curtains, warm against the light
        for s in (-1, 1): p.mesh([(x + s * w * .5, y - .075, z + .02), (x + s * w * .5, y - .075, z + h), (x + s * w * .16, y - .075, z + h), (x + s * w * .30, y - .075, z + h * .55), (x + s * w * .42, y - .075, z + h * .30), (x + s * w * .38, y - .075, z + .02)], [(0, 1, 2, 3, 4, 5) if s > 0 else (5, 4, 3, 2, 1, 0)], P, '#c98f4e', wear=0, dirt=0, ao=.3, bottom='#a86d35')
    for i in range(1, cols): bx(x - w / 2 + w * i / cols - .022, x - w / 2 + w * i / cols + .022, y - .11, y - .065, z, z + h, white, ao=.4)
    for i in range(1, rows): bx(x - w / 2, x + w / 2, y - .11, y - .065, z + h * i / rows - .022, z + h * i / rows + .022, white, ao=.4)
    if shutters:
        for s in (-1, 1):
            a = x + s * (w / 2 + t + .24); bx(a - .22, a + .22, y - .085, y + .02, z - .04, z + h + .06, navy, bevel=.02)
sills, lights = [], []
def string(a, b, step=.53):       # perfectly even, of course
    a, b = Vector(a), Vector(b); n = max(2, round((b - a).length / step)); lights.extend(a.lerp(b, i / n) for i in range(n + 1))

# --- walls
Y0, Y1, X0, X1, EA, RI = -4.0, 5.0, -3.4, 8.3, 5.75, 8.95; YM = (Y0 + Y1) / 2
clap((X0, Y0, 0), (1, 0, 0), X1 - X0, .35, EA)
side = lambda z: (0, Y1 - Y0) if z < EA else ((z - EA) / (RI - EA) * (Y1 - Y0) / 2, (Y1 - Y0) - (z - EA) / (RI - EA) * (Y1 - Y0) / 2)
clap((X1, Y0, 0), (0, 1, 0), 0, .35, RI - .1, gable=side); clap((X0, Y1, 0), (0, -1, 0), 0, .35, RI - .1, gable=side)
bx(X0 - .05, X1 + .05, Y0 - .06, Y1, -.3, .36, '#8b929a')                                                       # footing
for x in (X0, X1): bx(x - .10, x + .10, Y0 - .10, Y0 + .10, .3, EA, white, bevel=.02)                          # corner boards
bx(X0, X1, Y0 - .09, Y0, 3.02, 3.20, white, bevel=.02)                                                          # belt between the storeys
# garage wing, gable to the street
GX0, GX1, GY, GE, GR = -8.45, X0, -4.65, 3.0, 5.55; GM = (GX0 + GX1) / 2
gab = lambda z: (0, GX1 - GX0) if z < GE else ((z - GE) / (GR - GE) * (GX1 - GX0) / 2, (GX1 - GX0) * (1 - (z - GE) / (GR - GE) / 2))
clap((GX0, GY, 0), (1, 0, 0), 0, .35, GR - .1, gable=gab); clap((GX0, 3.6, 0), (0, -1, 0), 3.6 - GY, .35, GE); clap((GX1, GY, 0), (0, 1, 0), Y0 - GY, .35, GE)
bx(GX0 - .05, GX1 + .05, GY - .06, 3.6, -.3, .36, '#8b929a')
for x in (GX0, GX1): bx(x - .10, x + .10, GY - .10, GY + .10, .3, GE, white, bevel=.02)
# garage door: four rows of panels, the top one lit
bx(GM - 1.75, GM + 1.75, GY - .10, GY + .02, 2.42, 2.62, white, bevel=.02)
for s in (-1, 1): bx(GM + s * 1.66 - .10, GM + s * 1.66 + .10, GY - .10, GY + .02, 0, 2.42, white)
for r_ in range(4):
    z = .02 + r_ * .60; bx(GM - 1.56, GM + 1.56, GY - .05, GY + .02, z, z + .585, '#dfe5ea', bevel=.015)
    for c in range(4):
        x = GM - 1.17 + c * .78
        if r_ == 3: p.mesh([(x - .29, GY - .062, z + .11), (x + .29, GY - .062, z + .11), (x + .29, GY - .062, z + .48), (x - .29, GY - .062, z + .48)], [(0, 1, 2, 3)], WARM, '#ffd08a')
        else: bx(x - .31, x + .31, GY - .075, GY - .04, z + .10, z + .49, '#cfd8e0', bevel=.02)
# the banner. Printed, hemmed, level.
V = [(GM - 2.05 + 4.1 * i / 8, GY - .10 - .035 * math.sin(math.pi * i / 8 * 2) ** 2, 2.80 + .62 * j - .035 * math.sin(math.pi * i / 8) * (1 if j else .6)) for i in range(9) for j in (0, 1)]
p.mesh(V, [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(8)], P, '#f2f5f8', smooth=60, wear=0, dirt=0, vary=0, ao=.4)
text(p, 'WE WILL FINISH IT', 3.70, P, '#1c3f78', at=(GM, GY - .150, 3.085), depth=.004, bold=.022, height=.34, vary=0, ao=0)
for s in (-1, 1): p.tube([(GM + s * 2.05, GY - .10, 3.40), (GM + s * 2.28, GY - .06, 3.42)], .015, P, '#c9d2da', seg=4, dirt=0, wear=0)

# --- roofs: slabs with a white fascia
def slab(a, b, c, d, th=.16, col=roofc):          # a b = eave left to right, c d = ridge right to left (seen from outside)
    a, b, c, d = map(Vector, (a, b, c, d)); n = (b - a).cross(d - a).normalized() * th; V = [a, b, c, d, a - n, b - n, c - n, d - n]
    return p.mesh(V, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (3, 2, 6, 7), (0, 3, 7, 4)], P, col, wear=0, dirt=0)
ov, k = .45, (RI - EA) / (YM - Y0); ze = EA - ov * k + .12; zr = RI + .12
roofs = [slab((X0 - .3, Y0 - ov, ze), (X1 + .35, Y0 - ov, ze), (X1 + .35, YM, zr), (X0 - .3, YM, zr)), slab((X1 + .35, Y1 + ov, ze), (X0 - .3, Y1 + ov, ze), (X0 - .3, YM, zr), (X1 + .35, YM, zr))]
bx(X0 - .3, X1 + .35, Y0 - ov - .05, Y0 - ov + .03, ze - .26, ze + .01, white, bevel=.02)
for s, x in ((1, X1 + .35), (-1, X0 - .3)):        # barge boards
    for y0 in (Y0 - ov, Y1 + ov): p.mesh([(x + s * .04, y0, ze - .27), (x + s * .04, y0, ze + .02), (x + s * .04, YM, zr + .02), (x + s * .04, YM, zr - .27)], [(0, 1, 2, 3) if (s > 0) != (y0 < 0) else (3, 2, 1, 0)], P, white, wear=0, dirt=0)
gk = (GR - GE) / (GM - GX0); gz = GE - .35 * gk + .12; gt = GR + .12; gy = GY - .45
roofs += [slab((GX0 - .35, 3.7, gz), (GX0 - .35, gy, gz), (GM, gy, gt), (GM, 3.7, gt)), slab((GX1 + .30, gy, gz + .05 * gk), (GX1 + .30, 3.7, gz + .05 * gk), (GM, 3.7, gt), (GM, gy, gt))]
for s in (-1, 1):
    e = GM + s * (GM - GX0 + .35); q = [(e, gy - .04, gz - .24), (GM, gy - .04, gt - .24), (GM, gy - .04, gt + .02), (e, gy - .04, gz + .02)]; p.mesh(q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], P, white, wear=0, dirt=0)
    string((e, gy - .10, gz - .20), (GM, gy - .10, gt - .20))
# front gable over the bay
DX, DW, DE, DR, DY = 5.45, 1.95, 5.75, 8.0, -4.55
clap((DX - DW, DY, 0), (1, 0, 0), 0, 3.35, DR - .1, gable=lambda z: (0, 2 * DW) if z < DE else ((z - DE) / (DR - DE) * DW, 2 * DW - (z - DE) / (DR - DE) * DW))
clap((DX - DW, Y0, 0), (0, -1, 0), Y0 - DY, 3.35, DE); clap((DX + DW, DY, 0), (0, 1, 0), Y0 - DY, 3.35, DE)
bx(DX - DW, DX + DW, DY, Y0, 3.20, 3.36, white)
for s in (-1, 1): bx(DX + s * DW - .09, DX + s * DW + .09, DY - .09, DY + .09, 3.25, DE, white)
dk = (DR - DE) / DW; dz = DE - .32 * dk + .12; dt = DR + .12; dy = DY - .40
roofs += [slab((DX - DW - .32, -1.2, dz), (DX - DW - .32, dy, dz), (DX, dy, dt), (DX, -1.2, dt)), slab((DX + DW + .32, dy, dz), (DX + DW + .32, -1.2, dz), (DX, -1.2, dt), (DX, dy, dt))]
for s in (-1, 1):
    e = DX + s * (DW + .32); q = [(e, dy - .04, dz - .24), (DX, dy - .04, dt - .24), (DX, dy - .04, dt + .02), (e, dy - .04, dz + .02)]; p.mesh(q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], P, white, wear=0, dirt=0)
    string((e, dy - .10, dz - .20), (DX, dy - .10, dt - .20))
# --- bay window
BY, BO = Y0, .85; pts = [(DX - 1.75, BY), (DX - 1.05, BY - BO), (DX + 1.05, BY - BO), (DX + 1.75, BY)]
for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
    r_ = Vector((xb - xa, yb - ya, 0)); L = r_.length; r_ /= L; n = Vector((r_.y, -r_.x, 0)); o = Vector((xa, ya, 0)); f = lambda u, z, d=0: o + r_ * u + n * d + Vector((0, 0, z))
    clap(o, r_, L, .3, 1.02); p.mesh([f(.08, 1.12, .0), f(L - .08, 1.12, .0), f(L - .08, 2.72, .0), f(.08, 2.72, .0)], [(0, 1, 2, 3)], WARM, '#ffd08a')
    an = math.degrees(math.atan2(r_.y, r_.x)); mid = lambda z: f(L / 2, z)
    for z, h, d in ((1.06, .14, .16), (2.80, .22, .12)): b = p.box((L + .04, d, h), P, white, at=mid(z), rot=(0, 0, an), bevel=.02, dirt=0); sills.append(b) if z < 2 else None
    for u in ([.05, L - .05] + ([L / 3, 2 * L / 3] if L > 1.5 else [L / 2])): p.box((.07 if u in (.05, L - .05) else .045, .08, 1.6), P, white, at=f(u, 1.92, .02), rot=(0, 0, an), bevel=0, dirt=0, wear=0)
    p.box((L - .1, .05, .045), P, white, at=f(L / 2, 2.22, .02), rot=(0, 0, an), bevel=0, dirt=0, wear=0); string(f(0, 2.86, .16), f(L, 2.86, .16), .35)
bay = p.mesh([(x * 1.0 + (.12 if x > DX else -.12), y - .12, 2.92) for x, y in pts] + [(DX - 1.5, BY, 3.30), (DX + 1.5, BY, 3.30)], [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5)], P, roofc, wear=0, dirt=0)
# a tidy tree in the bay: warm on warm
p.mesh([(DX - .02, BY - BO - .012, 2.55), (DX - .48, BY - BO - .012, 1.25), (DX + .44, BY - BO - .012, 1.25)], [(0, 1, 2)], P, '#3f6a4c', wear=0, dirt=0, ao=0)
# --- upper windows; the middle one is open for science
for x in (-2.35, 2.55): window(x, 3.85, .95, 1.40, Y0)
window(.1, 3.85, 1.05, 1.40, Y0, cols=1, rows=1, shutters=True, curtain=False)
for x in (DX - .72, DX + .72): window(x, 3.95, .95, 1.45, DY, shutters=False)
p.cyl(.30, .07, P, white, at=(DX, DY - .04, 6.72), rot=(90, 0, 0), seg=16, dirt=0); p.cyl(.23, .02, WARM, '#ffd08a', at=(DX, DY - .085, 6.72), rot=(90, 0, 0), seg=16, bevel=0)
window(2.95, 1.05, .70, 1.35, Y0, cols=1); 
# telescope and the shape of the man behind it
p.tube([(.22, -3.95, 4.42), (.20, -4.55, 4.46), (.18, -5.05, 4.49)], [.075, .085, .085], P, '#1d2733', seg=10, dirt=0, wear=0); p.tube([(.18, -5.02, 4.488), (.175, -5.16, 4.497)], [.115, .125], P, '#d8a641', seg=12, dirt=0, wear=0); p.tube([(.205, -4.30, 4.45), (.203, -4.38, 4.455)], [.10, .10], P, '#d8a641', seg=10, dirt=0, wear=0)
q = [(-.30, 3.86), (-.28, 4.25), (-.14, 4.42), (-.12, 4.50), (-.17, 4.62), (-.12, 4.80), (.02, 4.86), (.14, 4.80), (.18, 4.64), (.13, 4.50), (.16, 4.42), (.38, 4.30), (.44, 3.86)]
p.mesh([(x - .02, Y0 - .080, z) for x, z in q], [tuple(range(len(q)))[::-1]], P, '#4a2f22', wear=0, dirt=0, ao=0, vary=0)
# --- porch
PX, PY = 2.55, -5.75; pr = p.box((PX * 2, 1.95, .14), P, '#59616b', at=(0, (PY + Y0) / 2 + .02, 3.06), rot=(5, 0, 0), bevel=.02, dirt=0)
bx(-PX, PX, PY - .04, PY + .14, 2.76, 2.98, white, bevel=.02); bx(-PX, PX, PY, Y0, -.2, .42, '#9aa1a8', bevel=.03); string((-PX, PY - .10, 2.80), (PX, PY - .10, 2.80))
for s in (-1, 1): string((s * (PX + .04), PY, 2.80), (s * (PX + .04), Y0, 2.80)); bx(s * (PX - .02) - .06, s * (PX - .02) + .06, PY, Y0, 2.78, 2.98, white)
for x in (-2.35, -.95, .95, 2.35):
    p.cyl(.095, 2.1, P, white, at=(x, PY + .12, 1.75), r2=.08, seg=10, dirt=0); bx(x - .15, x + .15, PY - .03, PY + .27, .42, .78, white, bevel=.02); bx(x - .13, x + .13, PY - .01, PY + .25, 2.66, 2.78, white)
for s in (-1, 1):
    bx(min(s * .95, s * 2.35), max(s * .95, s * 2.35), PY + .09, PY + .15, 1.12, 1.18, white)
    for i in range(6): x = s * (1.10 + .22 * i); bx(x - .02, x + .02, PY + .10, PY + .14, .42, 1.12, white, ao=.5)
bx(-.62, .62, PY - .75, PY, -.2, .16, '#aab0b6', bevel=.03); bx(-.62, .62, PY - .38, PY, -.2, .30, '#a3a9b0', bevel=.03)
bx(-.62, .62, Y0 - .10, Y0, .42, 2.72, white, bevel=.02); bx(-.47, .47, Y0 - .14, Y0 - .05, .44, 2.55, '#c03a2b', bevel=.02)                                        # one red door, their only weakness
p.mesh([(-.30, Y0 - .15, 1.85), (.30, Y0 - .15, 1.85), (.30, Y0 - .15, 2.38), (-.30, Y0 - .15, 2.38)], [(0, 1, 2, 3)], WARM, '#ffd08a'); p.blob(.035, P, '#e0b04a', at=(.36, Y0 - .18, 1.42), sub=1, amp=0, dirt=0)
wr = [Vector((math.cos(t) * .23, Y0 - .20, 1.55 + math.sin(t) * .23)) for t in np.linspace(0, 2 * math.pi, 13)]; p.tube(wr, .055, P, '#2f5a3c', seg=5, caps=False, dirt=0, wear=0)
for s in (-1, 1):
    window(s * 1.55, 1.05, .75, 1.35, Y0, shutters=False)
    p.cyl(.20, .42, P, '#e3e7ea', at=(s * .82, PY + .55, .62), r2=.25, seg=10, dirt=0)
    for z, r_ in ((1.02, .27), (1.42, .20), (1.72, .13)): p.blob(r_, P, '#35603f', at=(s * .82, PY + .55, z), sub=1, amp=.05, smooth=80, dirt=0, wear=0)
# --- the collection, in strict order of height
base, yy = 3.18, -4.95
def nyl(x, z, r, c, **kw): kw.setdefault('lobes', 6); kw.setdefault('rings', 7); kw.setdefault('sub', 3); return puff(p, (x, yy, base + z), r, P, c, pinch=.07, dirt=0, **kw)
nyl(-2.0, .42, (.27, .25, .44), '#232d3d'); p.blob(.20, P, '#eef2f5', at=(-2.0, yy - .12, base + .38), scale=(.95, .75, 1.6), sub=1, amp=0, smooth=80, dirt=0, wear=0); p.mesh([(-2.07, yy - .22, base + .70), (-1.93, yy - .22, base + .70), (-2.0, yy - .22, base + .77), (-2.0, yy - .40, base + .69)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], P, '#f0a02c', dirt=0, wear=0)
for s in (-1, 1): p.blob(.03, P, '#ffffff', at=(-2.0 + s * .09, yy - .215, base + .78), sub=1, amp=0, dirt=0, wear=0); p.blob(.10, P, '#232d3d', at=(-2.0 + s * .27, yy, base + .45), scale=(.4, .8, 2.2), rot=(0, s * -14, 0), sub=1, amp=0, smooth=80, dirt=0, wear=0); p.blob(.10, P, '#f0a02c', at=(-2.0 + s * .12, yy - .16, base + .03), scale=(1, 1.4, .4), sub=1, amp=0, smooth=80, dirt=0, wear=0)
skin(p, [(-1.05, yy, base + .12), (-.80, yy, base + .22), (-.62, yy - .02, base + .52), (-.62, yy - .04, base + .86), (-.68, yy - .10, base + 1.10), (-.70, yy - .13, base + 1.19)], [.05, .24, .27, .20, .17, .03], P, '#8d9cab', lobes=6, sub=3, rings=12, pinch=.06, dirt=0)
p.blob(.09, P, '#c9d3dc', at=(-.71, yy - .27, base + 1.02), scale=(1.2, .8, .7), sub=1, amp=0, smooth=80, dirt=0, wear=0); p.blob(.13, P, '#d8432f', at=(-.70, yy - .11, base + 1.32), sub=2, amp=0, dirt=0, wear=0)
for s in (-1, 1): p.blob(.028, P, '#14171c', at=(-.70 + s * .085, yy - .245, base + 1.12), sub=1, amp=0, dirt=0, wear=0); p.blob(.13, P, '#7b8a99', at=(-.62 + s * .28, yy - .08, base + .32), rot=(0, s * 50, 0), scale=(.45, .8, 1.7), sub=1, amp=0, smooth=80, dirt=0, wear=0)
c = Vector((.72, yy, base + .86))
for i in range(6):
    a = math.radians(i * 60 + 30); d = Vector((math.cos(a), 0, math.sin(a))); p.tube([c, c + d * .4, c + d * .74], [.085, .075, .055], P, '#dff1fb', seg=6, dirt=0, wear=0)
    for s in (-1, 1): b = math.radians(i * 60 + 30 + s * 48); p.tube([c + d * .42, c + d * .42 + Vector((math.cos(b), 0, math.sin(b))) * .24], [.055, .045], P, '#bfe2f4', seg=5, dirt=0, wear=0)
p.cyl(.17, .20, P, '#bfe2f4', at=c, rot=(90, 0, 0), seg=10, dirt=0)
for i in range(4): p.lathe([(.36 - .045 * i, 0), (.375 - .045 * i, .08), (.355 - .045 * i, .30), (.315 - .045 * i, .36)], P, '#e9eef2' if i % 2 else '#c93a2e', at=(2.02, yy, base + .36 * i), seg=12, smooth=60, dirt=0, wear=0)
p.cyl(.27, .06, P, '#28405e', at=(2.02, yy, base + 1.47), seg=14, dirt=0); p.cyl(.15, .30, WARM, '#ffd08a', at=(2.02, yy, base + 1.64), seg=10, bevel=0); p.lathe([(.22, 0), (.20, .05), (.10, .20), (.001, .26)], P, '#c93a2e', at=(2.02, yy, base + 1.79), seg=14, smooth=60, dirt=0, wear=0)
# --- chimney
ch = bx(1.2, 2.1, .9, 1.7, 7.8, 10.0 - .62, '#8b5a4c', bevel=.03); bx(1.12, 2.18, .82, 1.78, 9.30, 9.42, '#a9a29a', bevel=.02)
# --- lights along every edge
string((X0 + .2, Y0 - ov - .10, ze - .20), (DX - DW - .5, Y0 - ov - .10, ze - .20)); string((DX + DW + .5, Y0 - ov - .10, ze - .20), (X1 + .35, Y0 - ov - .10, ze - .20))
for x in (X1 + .43, X0 - .38): string((x, Y0 - ov, ze - .20), (x, YM, zr - .20)); 
string((X1 + .43, YM, zr - .20), (X1 + .43, Y1 + ov, ze - .20)); string((GX0 - .42, gy, gz - .15), (GX0 - .42, 3.5, gz - .15))
for x in (X0 + .16, X1 + .14): string((x, Y0 - .15, .5), (x, Y0 - .15, EA - .5))
V, F = [], []
for q in lights:
    b = len(V); V += [q + Vector((0, 0, .055)), q - Vector((0, 0, .075))] + [q + Vector((math.cos(t) * .05, math.sin(t) * .05, 0)) for t in (0, 2.094, 4.189)]
    for i in range(3): m, n = b + 2 + i, b + 2 + (i + 1) % 3; F += [(b, m, n), (b + 1, n, m)]
p.mesh(V, F, COOL, '#a9ecff', smooth=80)
# --- a foot of snow, brushed straight
p.snow_cap(roofs + [ch], depth=.30, overhang=.35, angle=66, tris=720, smooth=1.5)
p.snow_cap([pr], depth=.13, overhang=.35, tris=240); p.snow_cap(bay, depth=.14, overhang=.3, angle=66, tris=140); p.snow_cap(sills, depth=.07, overhang=.25, tris=230)
def yard(x, y):                   # level drifts round the walls, one ruler-straight path to the door, one clean drive
    d = min(math.hypot(max(X0 - x, 0, x - X1), max(Y0 - .9 - y, 0)), math.hypot(max(GX0 - x, 0, x - GX1), max(GY - .2 - y, 0)))
    if d > 1.9 or (GX0 + .5 < x < X1 - .5 and y > Y0 + .4): return None
    z = .36 * (1 - d / 1.9) ** 1.3 + .05 * nz((x, y, 0), .8, 2) * (1 - d / 1.9) - .02
    if abs(x) < 1.0 and y < PY + .1: z -= .30 * float(1 - sm(.75, 1.0, abs(x)))
    if abs(x - GM) < 1.95 and y < GY + .1: z -= .36 * float(1 - sm(1.6, 1.95, abs(x - GM)))
    return z if z > .0 else None
heap(p, -10.3, 10.2, -6.9, 4.6, yard, h=.095, tris=470)
census(p); p.finish(off_centre=True); V = _k._tris(p.parts)[0]; print(V.min(0), V.max(0), len(lights), 'lights')
