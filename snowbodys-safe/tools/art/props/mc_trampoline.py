# A garden trampoline up to its springs in snow. Round and solid, radius 1.85, 1.12 high. Somebody took one step on it and thought better of it.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_trampoline', seed=17)
C, Ru = 'srfw_canvas', 'srf_rust'
def polar(x, y): return math.hypot(x, y), math.degrees(math.atan2(x, -y))     # 0 deg = front, + towards +X
near = lambda a, c, w: math.exp(-((((a - c + 180) % 360) - 180) / w) ** 2)
# --- padded ring: twelve cushions, sun-bleached on top
for k in range(12):
    a0, a1 = k * 30 + 1.0, k * 30 + 29.0; V, F, T = [], [], []; n = 5; droop = {1: .05, 7: .035}.get(k, 0)
    prof = [(1.47, .82), (1.45, .90), (1.52, .965), (1.66, .985), (1.80, .955), (1.848, .88), (1.82, .79)]
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); e = abs(2 * i / n - 1) ** 4
        for j, (r, z) in enumerate(prof): V.append(Vector((math.sin(a) * r, -math.cos(a) * r, z - (.030 * e if 0 < j < 6 else 0) - droop * (r - 1.45) * 2 + .008 * math.sin(i * 2.4 + j)))); T.append((.72 if e == 1 else 1.0,) * 3)
    m = len(prof)
    for i in range(n):
        for j in range(m - 1): F.append((i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j))
    F = [f[::-1] for f in F]; F += [tuple(range(m)), tuple(n * m + j for j in range(m))[::-1]]
    blue = k % 2 == 0
    p.mesh(V, F, C, '#3f78c4' if blue else '#e9b73a', tint=T, smooth=60, wear=0, dirt=0, vary=.10, top='#a3bfe0' if blue else '#f6e2a6', bottom='#2d5fa6' if blue else '#cf9a28')
# --- the bit that slipped: mat, springs, frame. Front right.
S = 32
mat = p.mesh([Vector((math.sin(math.radians(a)) * r, -math.cos(math.radians(a)) * r, .84)) for a in range(-25, 96, 15) for r in (.7, 1.26)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(8)], C, '#23262c', wear=0, dirt=0)
p.tube([(math.sin(math.radians(a)) * 1.265, -math.cos(math.radians(a)) * 1.265, .845) for a in range(-25, 96, 12)], .016, C, '#3a3f49', seg=4, caps=False, wear=0, dirt=0)
for i in range(8):
    a = math.radians(-14 + i * 13 + p.rnd.uniform(-1, 1)); d = Vector((math.sin(a), -math.cos(a), 0)); w = Vector((math.cos(a), math.sin(a), 0)); pts = []
    # a spring: a zigzag of coils, cheap and readable
    for k in range(8): pts.append(d * (1.262 + .23 * k / 7) + Vector((0, 0, .885)) + (w * .7 + Vector((0, 0, 1))) * (.020 if k % 2 else -.020))
    p.tube(pts, [.013] + [.021] * 6 + [.013], Ru, '#c4622c', seg=3, caps=False, wear=0, dirt=0, vary=.25, smooth=60)
# --- one leg foot
p.tube([(-1.62, .80, .62), (-1.70, .86, .30), (-1.68, .88, .10), (-1.52, 1.12, .05), (-1.36, 1.30, .10), (-1.30, 1.30, .40)], .034, Ru, '#8d8f94', seg=7, dirt=.1, wear=.2, vary=.2, bottom='#b5602c')
# --- snow on top: a pillow that dips, slid back from the springs, with one boot hole
HX, HY, HA = -.42, -.62, math.radians(24)
def boot(x, y):
    u, v = (x - HX) * math.cos(HA) + (y - HY) * math.sin(HA), -(x - HX) * math.sin(HA) + (y - HY) * math.cos(HA)
    w = .075 + .018 * math.cos((v + .05) * 14); return math.hypot(u / w, max(0, abs(v) - .11) / w * 1.0)      # < 1 inside a boot, toe to the front
def top(x, y):
    r, a = polar(x, y); slip = near(a, S, 34); R = 1.60 + .07 * nz((x, y, 0), 1.6, 3) + .10 * near(a, 190, 30) + .06 * near(a, -80, 20) - .66 * slip
    if r > R: return None
    e = (R - r) / .20; k = math.sqrt(max(0, 1 - (1 - min(1, e)) ** 2)); z = .86 + k * (.235 + .02 * nz((x, y, 2), 1.3, 3) - .13 * math.exp(-(r / .75) ** 2))
    b = boot(x, y); z -= .34 * float(1 - sm(.75, 1.12, b)); z += .035 * math.exp(-((b - 1.45) / .35) ** 2)
    return max(.74, z)
heap(p, -1.8, 1.8, -1.8, 1.8, top, h=.032, bot=lambda x, y: .66, tris=1000)
# --- and all round, down to the ground: nobody sees or throws underneath
def skirt(x, y):
    r, a = polar(x, y); R = 1.775 + .03 * nz((x, y, 0), 2.2, 9) + .05 * near(a, 25, 40); 
    if r > R + .26: return None
    if r > R: return .16 * (1 - (r - R) / .26) ** 1.5 - .04
    return .835 + .02 * nz((x, y, 5), 2, 9) - .10 * near(a, 60, 12) - .06 * near(a, 215, 14)
heap(p, -2.1, 2.1, -2.1, 2.1, lambda x, y: skirt(x, y) if math.hypot(x, y) > 1.45 else None, h=.042, tris=600)
# --- somebody's mitten
m = Vector((.62, .52, 1.10))
p.blob(.075, 'srfw_knit', '#c8372d', at=m, rot=(8, -6, 35), scale=(1.15, 1.6, .5), sub=1, amp=.08, smooth=80, dirt=0, wear=0)
p.blob(.034, 'srfw_knit', '#c8372d', at=m + Vector((.085, .0, .004)), rot=(0, 0, -25), scale=(1, 1.6, .6), sub=1, amp=.05, smooth=80, dirt=0, wear=0)
p.tube([m + Vector((-.055, .075, 0)), m + Vector((-.085, .118, .0))], [.060, .064], 'srfw_knit', '#f1e8d6', seg=8, smooth=60, dirt=0, wear=0); 
p.finish(); reach(p, [(1.85, .3, 1.3), (1.85, -.2, .3)], 'trampoline')
