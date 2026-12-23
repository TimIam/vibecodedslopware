# A garden gnome who has seen things. One mitten shades his eyes; the other hides a snowball behind his back. .45 m, front +Z.
from kit import *
exec(open(HERE + '/maple-court_2.py', encoding='utf8').read())
p = Prop('mc_gnome', kind='repeat', seed=5)
M, red, blue, beard, skin_, moss = 'srfw_paint', '#c3271c', '#2f5688', '#ece7db', '#d99a78', '#5d6b45'
kw = dict(dirt=0, wear=0, vary=.06)
p.lathe([(.001, -.01), (.118, -.01), (.124, .012), (.112, .034), (.001, .036)], 'srfw_stone', '#7d8274', seg=11, wobble=.10, dirt=.3, wear=0, vary=.2, bottom=moss)                    # mossy base
for s in (-1, 1):
    p.blob(.034, M, '#3a2c25', at=(s * .036, -.050, .048), scale=(.92, 1.35, .75), sub=1, amp=0, **kw)
coat = p.lathe([(.082, .045), (.092, .062), (.088, .12), (.072, .175), (.055, .215), (.001, .22)], M, blue, seg=12, smooth=60, bottom='#223f66', top='#3f6ba3', **kw)
p.bend(coat, lambda v: Vector((v.x * 1.08, v.y * .95, v.z)))
p.lathe([(.090, 0), (.0945, .010), (.0905, .021)], M, '#3b2a20', at=(0, 0, .108), seg=12, smooth=60, **kw)                                             # belt
p.box((.030, .010, .026), M, '#d8a83a', at=(0, -.089, .118), bevel=.004, **kw)
# head, scowl, nose
p.lathe([(.001, -.055), (.045, -.04), (.063, -.008), (.0635, .02), (.045, .045), (.001, .056)], M, skin_, at=(0, -.004, .238), seg=12, smooth=80, **kw)
p.blob(.0165, M, '#c96f58', at=(.0, -.070, .232), sub=1, amp=0, smooth=80, **kw)
for s in (-1, 1):
    p.blob(.0095, M, '#f2efe6', at=(s * .0235, -.0600, .2560), scale=(1.25, .5, .62), sub=1, amp=0, **kw)
    p.blob(.0052, M, '#14161a', at=(s * .0225, -.0655, .2560), scale=(1, .5, .85), sub=1, amp=0, **kw)
    p.box((.034, .014, .011), M, beard, at=(s * .025, -.066, .2690), rot=(0, s * 20, s * -14), bevel=.004, **kw)                                        # brows, down in the middle
# beard: one carved slab, three locks, with an icicle on the end
V = []; F = []; n = 9; rows = [(.238, .066, .000), (.222, .070, .012), (.198, .066, .020), (.165, .048, .026), (.138, .022, .026)]
for j, (z, w, d) in enumerate(rows):
    for i in range(n):
        a = math.pi * (i / (n - 1) - .5); g = .006 * (1 if i % 2 else -1) * (j > 0)
        V.append(Vector((math.sin(a) * w, -(math.cos(a) * (.062 + d * .5 + g) + d * .5) if 0 < i < n - 1 else -.012 - d, z - .010 * abs(math.sin(a)) * (j < 1) - (.012 if i % 2 and j == 4 else 0) + (.004 if j == 0 and i == 4 else 0))))
V.append(Vector((.004, -.070, .108)))
for j in range(len(rows) - 1):
    for i in range(n - 1): F.append((j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1))
k = (len(rows) - 1) * n; F += [(k + i, len(V) - 1, k + i + 1) for i in range(n - 1)]
F += [tuple(range(n))]
p.mesh(V, F, M, beard, smooth=55, bottom='#d8d3c6', **kw)
p.tube([(-.020, -.082, .232), (-.045, -.080, .222), (-.066, -.060, .230)], [.011, .010, .002], M, '#f6f2e8', seg=5, caps=False, smooth=80, **kw)
p.tube([(.020, -.082, .232), (.045, -.080, .222), (.066, -.060, .230)], [.011, .010, .002], M, '#f6f2e8', seg=5, caps=False, smooth=80, **kw)
p.tube([(.004, -.078, .125), (.005, -.079, .098), (.004, -.080, .070)], [.0085, .0055, .0005], 'srfw_snow', '#bfe0f2', seg=5, caps=False, smooth=80, **kw)
# hat: tall, bent, chipped
hat = p.lathe([(.074, .0), (.081, .008), (.076, .022), (.056, .070), (.034, .115), (.014, .150), (.001, .162)], M, red, at=(0, .006, .275), rot=(5, 0, 0), seg=12, smooth=70, wobble=.05, top='#d94230', bottom='#97190f', **kw)
p.bend(hat, lambda v: v + Vector((.9 * max(0, v.z - .32) ** 1.6, .5 * max(0, v.z - .32) ** 1.5, 0)))
p.lathe([(.078, 0), (.0835, .009), (.078, .018)], M, '#e8d9b8', at=(0, .005, .275), rot=(5, 0, 0), seg=12, smooth=80, **kw)
for a, z, r, R in ((38, .292, .015, .073), (205, .330, .014, .057), (52, .085, .016, .097), (150, .16, .013, .081)):              # chips show the concrete
    c, q = math.sin(math.radians(a)), -math.cos(math.radians(a)); p.nails([(c * R, q * R, z)], r=r, normal=(c, q, .3 if z > .2 else .1), mat='srfw_stone', color='#c4bfb2')
# saluting arm (his right, -X): a visor against the low sun
p.tube([(-.066, .004, .190), (-.104, -.018, .196), (-.110, -.040, .238), (-.074, -.078, .280)], [.024, .026, .022, .017], M, blue, seg=6, smooth=70, top='#3f6ba3', **kw)
p.blob(.024, M, '#e8d9b8', at=(-.040, -.090, .290), rot=(0, 12, 25), scale=(1.6, .85, .42), sub=1, amp=0, smooth=80, **kw)
# the other one goes behind his back, with the evidence
p.tube([(.066, .004, .190), (.102, .020, .170), (.098, .062, .130), (.045, .092, .120)], [.024, .027, .023, .018], M, blue, seg=6, smooth=70, **kw)
p.blob(.021, M, '#e8d9b8', at=(.034, .092, .122), sub=1, amp=0, smooth=80, **kw)
p.blob(.027, SNOW, '#f4f8ff', at=(.012, .098, .140), sub=1, amp=.08, **kw)
p.snow_cap(hat, depth=.030, overhang=.3, angle=78, zmin=.355, tris=76, res=1.2)
census(p); p.finish(dirt_height=.05, ao_reach=.12); reach(p, [(.13, 0, .5)], 'gnome')
