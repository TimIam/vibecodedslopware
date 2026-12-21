"""Small beasts, bugs, birds and blobs (see monsters.py)."""
import math
from monlib_a import *

# ------------------------------------------------------------------ mon_rat
# Pantry thief: fat haunches, a hunched back, satellite-dish ears, buck teeth, and the night's takings in a knotted
# flour sack on its back. A bread clip through one ear, because somebody did try to seal it once.

@beast('mon_rat', tris=8600, size=0.6)
def mon_rat(m):
    FUR = C('#8a6a50'); BACK = C('#433230'); BELLY = C('#d3bd9c'); PINK = C('#e59a98'); PINKD = C('#b8646c'); SACK = C('#e9dcbc'); TWINE = C('#a87f45')
    m.keep_col(PINK, PINKD)
    m.bone('body', (0, 0.16, 0.30)); m.bone('chest', (0, -0.06, 0.34), 'body'); m.bone('head', (0, -0.24, 0.38), 'chest')
    m.bone('jaw', (0, -0.4, 0.31), 'head'); m.bone('lids', (0, -0.475, 0.475), 'head')
    m.bone('earL', (0.13, -0.33, 0.53), 'head'); m.bone('earR', (-0.13, -0.33, 0.53), 'head')
    m.bone('sack', (0, 0.12, 0.53), 'body')
    T = [(0, 0.5, 0.25), (0.0, 0.7, 0.16), (0.05, 0.9, 0.11), (0.14, 1.08, 0.12), (0.2, 1.24, 0.2), (0.17, 1.36, 0.3)]
    for i in range(4):
        m.bone('tail%d' % (i + 1), T[i], 'tail%d' % i if i else 'body')
    # ---- trunk: a pear on its side
    m.ell((0, 0.27, 0.31), (0.255, 0.3, 0.255), FUR, 'body', mat='fur', sub=3)
    m.ell((0, 0.05, 0.34), (0.215, 0.27, 0.215), FUR, 'body', mat='fur', sub=3)
    m.ell((0, -0.13, 0.34), (0.18, 0.2, 0.185), FUR, 'chest', mat='fur', sub=3)
    m.cap((0, -0.14, 0.38), (0, -0.32, 0.41), 0.17, 0.165, FUR, 'head', mat='fur')
    # ---- head: broad cheeks, wedge snout with a bump on it
    m.ell((0, -0.37, 0.425), (0.18, 0.17, 0.155), FUR, 'head', mat='fur', sub=3)
    m.cap((0, -0.45, 0.41), (0, -0.66, 0.355), 0.108, 0.052, FUR, 'head', mat='fur')
    for sx in (1, -1):
        m.ell((sx * 0.105, -0.4, 0.36), (0.085, 0.11, 0.085), FUR, 'head', mat='fur')
        m.ell((sx * 0.036, -0.645, 0.335), (0.045, 0.055, 0.04), BELLY, 'head', mat='fur')         # whisker pads
    m.cap((0, -0.42, 0.3), (0, -0.57, 0.275), 0.075, 0.032, BELLY, 'jaw', mat='fur')
    # ---- haunches, arms, paws
    m.leg('legBL', (0.17, 0.3, 0.28), (0.225, 0.13, 0.17), (0.2, 0.31, 0.07)); m.leg('legBR', (-0.17, 0.3, 0.28), (-0.225, 0.13, 0.17), (-0.2, 0.31, 0.07))
    m.leg('legFL', (0.12, -0.12, 0.27), (0.155, -0.02, 0.16), (0.14, -0.14, 0.055), 'chest'); m.leg('legFR', (-0.12, -0.12, 0.27), (-0.155, -0.02, 0.16), (-0.14, -0.14, 0.055), 'chest')
    for sx, nb, nf in ((1, 'legBL', 'legFL'), (-1, 'legBR', 'legFR')):
        m.ell((sx * 0.195, 0.24, 0.245), (0.105, 0.19, 0.17), FUR, nb, mat='fur', rot=(20, 0, 0), sub=3)            # the ham
        m.cap((sx * 0.22, 0.15, 0.16), (sx * 0.2, 0.3, 0.075), 0.055, 0.036, FUR, nb + '2', mat='fur')
        m.cap((sx * 0.2, 0.31, 0.045), (sx * 0.205, 0.12, 0.032), 0.036, 0.042, PINK, nb + '3', mat='skin')          # long hind foot
        m.cap((sx * 0.125, -0.12, 0.26), (sx * 0.15, -0.035, 0.165), 0.062, 0.045, FUR, nf, mat='fur')
        m.cap((sx * 0.152, -0.03, 0.16), (sx * 0.14, -0.13, 0.07), 0.042, 0.03, FUR, nf + '2', mat='fur')
        m.ell((sx * 0.14, -0.17, 0.034), (0.046, 0.06, 0.03), PINK, nf + '3', mat='skin')
        for k in (-1, 0, 1):
            m.claw((sx * 0.205 + k * 0.03, 0.1, 0.034), (k * 0.25, -1, 0.05), 0.075, 0.019, nb + '3', col=PINK, curve=0.45, n=4, mat='skin')
            m.claw((sx * 0.14 + k * 0.028, -0.205, 0.036), (k * 0.35, -1, 0.1), 0.065, 0.016, nf + '3', col=PINK, curve=0.5, n=4, mat='skin')
    # ---- paint
    m.paint((0, 0.14, 0.62), (0.24, 0.66, 0.24), BACK, 1.0, 0.3)
    m.paint((0, -0.45, 0.56), (0.11, 0.24, 0.09), BACK, 0.7, 0.3)
    m.paint((0, 0.08, 0.08), (0.27, 0.5, 0.2), BELLY, 0.95, 0.6)
    m.paint((0, -0.24, 0.2), (0.15, 0.2, 0.13), BELLY, 0.95)
    m.paint((0, -0.62, 0.3), (0.12, 0.17, 0.06), BELLY, 0.9)
    m.fuse_tris = {'a': 2500}
    # ---- coat: lies back along the body, swirls down over the hams
    def flow(p, n):
        side = 0.55 * (1 if p.x > 0 else -1) * min(1.0, abs(p.x) / 0.15)
        return Vector((side * 0.35, 1.0, -0.55 * abs(n.x)))

    def region(p, n):
        if p.y < -0.5 or p.z < 0.12 or (p.z < 0.2 and n.z < -0.2) or (p.y < -0.35 and p.z > 0.5 and abs(p.x) < 0.13):
            return 0
        if abs(p.x) < 0.16 and 0.0 < p.y < 0.3 and p.z > 0.49:       # under the sack
            return 0
        if p.y < -0.3:
            return 0.62
        return 0.8 + 0.45 * smooth01((p.y + 0.2) / 0.5)
    m.coat(region, flow, L=0.155, W=0.0235, H=0.02, gap=0.052, lift=0.13, curl=0.12, tone=(0.42, 0.95, 1.75), bend=0.35, jit=0.28, soft=0.62)
    # a ragged skirt of pale belly fur
    for sx in (1, -1):
        for i in range(6):
            y = -0.1 + 0.075 * i
            m.shard((sx * (0.16 + 0.03 * min(1, i / 3)), y, 0.215), (sx * 0.25, 0.75, -0.75), (sx, 0, 0.2), 0.12, 0.026, 0.016, 'lock', (dark(BELLY, 0.6), BELLY, light(BELLY, 0.35)), 'body', closed=True)
    # cheek and rump tufts, a cowlick between the ears
    for sx in (1, -1):
        for i, (y, z, a) in enumerate(((-0.37, 0.4, 0.2), (-0.35, 0.34, -0.15), (-0.36, 0.29, -0.5))):
            m.shard((sx * 0.155, y, z), (sx * 0.62, 0.7, a), (sx, -0.3, 0.3), 0.13, 0.036, 0.02, 'lock', (dark(FUR, 0.6), FUR, mix(FUR, BELLY, 0.7)), 'head', closed=True, curl=-0.15)
    for x, a in ((0, 0), (0.04, 0.4), (-0.04, -0.4)):
        m.shard((x, -0.36, 0.555), (a, 0.5, 0.75), (0, -1, 0.5), 0.12, 0.026, 0.016, 'lock', (BACK, FUR, light(FUR, 0.2)), 'head', curl=0.35, closed=True)
    # ---- ears: cupped dishes, light coming through the rims
    for sx, eb in ((1, 'earL'), (-1, 'earR')):
        c = V((sx * 0.135, -0.33, 0.53)); out = V((sx * 0.62, 0.12, 0.78)).normalized(); fr = V((sx * 0.25, -0.93, 0.28)); fr = (fr - out * fr.dot(out)).normalized(); sd = out.cross(fr)
        v = []; vc = []; f = []; N = 11
        for i, (rr, dep) in enumerate(((0.0, -0.045), (0.55, -0.035), (0.88, -0.006), (1.0, 0.012), (0.93, -0.012), (0.55, -0.062), (0.0, -0.07))):
            for k in range(N):
                a = math.tau * k / N
                notch = 1 - (0.24 if (sx > 0 and k == 4 and rr > 0.8) else 0)
                q = c + out * 0.105 + (sd * math.cos(a) * 0.108 + out * math.sin(a) * 0.125) * rr * notch + fr * dep
                v.append(q)
                vc.append([PINKD, PINK, light(PINK, 0.12), light(PINK, 0.4), FUR, BACK, BACK][i])
        for i in range(6):
            for k in range(N):
                f.append((i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))
        m.mesh(v, f, vc, eb, 'skin', 180, fix=True, vt=[0.0] * (4 * N) + [1.0] * (3 * N))
        if sx < 0:        # the bread clip
            q = c + out * 0.18 + sd * 0.07 + fr * 0.015
            with m.keep():
                m.box(q, (0.07, 0.014, 0.075), C('#3f86d8'), eb, rot=(12, -28, -14), bevel=0.006, mat='wax')
                m.box(q + V((0, -0.008, 0.004)), (0.042, 0.012, 0.012), C('#f4f0e6'), eb, rot=(12, -28, -14), mat='wax')
    # ---- face
    for sx in (1, -1):
        m.orb((sx * 0.098, -0.478, 0.475), 0.046, (sx * 0.62, -1, 0.42), 'head', iris='#ffb52a', white=C('#2a1a18'), pupil=0.4, iris_r=1.0, glow=True, lid=mix(FUR, BACK, 0.45), lid_open=40, lid_tilt=24, lidbone='lids', n=9)
        for k in range(3):
            b = V((sx * 0.05, -0.655, 0.345 - 0.012 * k)); t = b + V((sx * (0.17 - 0.012 * k), 0.05 + 0.03 * k, 0.055 - 0.05 * k))
            m.ctube([b, b.lerp(t, 0.5) + V((0, 0, 0.018)), t], [0.0055, 0.004, 0.0015], light(BELLY, 0.6), 'head', n=3, sub=1, caps=False, mat='gloss')
        # buck teeth, a gap you could post a coin through
        m.plank((sx * 0.021, -0.655, 0.258), (0.034, 0.022, 0.088), C('#f7edc6'), 'head', rot=(-8, sx * 4, 0), bevel=0.008, cuts=1, rough=0.0, mat='gloss', ends=0.86, tint=0.0)
        m.claw((sx * 0.016, -0.585, 0.285), (0, -0.35, 1), 0.05, 0.012, 'jaw', n=4)
    m.ell((0, -0.7, 0.372), (0.036, 0.03, 0.028), PINKD, 'head', fuse=None, mat='gloss')
    m.ell((0, -0.5, 0.302), (0.045, 0.09, 0.02), C('#8a2f3c'), 'jaw', fuse=None, mat='gloss', rot=(8, 0, 0))
    # ---- tail: ringed, tapering, held off the floor at the tip
    m.ctube(T, [0.058, 0.044, 0.036, 0.028, 0.02, 0.007], [mix(FUR, PINK, 0.5), PINK, PINK, PINK, mix(PINK, PINKD, 0.4), PINKD], bones=['tail1', 'tail2', 'tail3', 'tail4', 'tail4', 'tail4'], n=7, sub=4,
            ridge=lambda u: 1.0 + 0.1 * math.cos(u * math.tau * 10), tint=0.0)
    # ---- the loot: a flour sack, half full, tied with twine, wheat poking out
    with m.keep():
        z0 = 0.51
        prof = [(0.0, 0.0), (0.1, 0.0), (0.142, 0.03), (0.15, 0.075), (0.125, 0.125), (0.07, 0.165), (0.038, 0.185), (0.045, 0.2), (0.085, 0.235), (0.06, 0.232), (0.0, 0.2)]
        pc = m.lathe(prof, SACK, 'sack', base=(0, 0.13, z0 - 0.01), axis=(0.1, 0.22, 1), n=14, mat='canvas', thr=70)
        ctr = V((0, 0.13, z0)); vc = []
        for i, v in enumerate(pc['v']):
            d = v - ctr; a = math.atan2(d.y, d.x); wr = 1 + 0.07 * math.sin(a * 5 + d.z * 14) + 0.05 * math.sin(a * 3 - 1)
            pc['v'][i] = ctr + Vector((d.x * wr, d.y * wr * 1.08, d.z * (1 + 0.05 * math.sin(a * 2)) - 0.02 * abs(d.x) / 0.1))
            vc.append(mix(dark(SACK, 0.62), SACK, smooth01(d.z / 0.11)) if d.z < 0.16 else light(SACK, 0.2))
        pc['vc'] = vc
        m.torus((0.012, 0.168, z0 + 0.172), 0.043, 0.013, TWINE, 'sack', rot=(-12, 5, 0), n=10, m=5, mat='canvas')
        m.ctube([(0.15, 0.0, 0.5), (0.12, -0.1, 0.5), (0.0, -0.15, 0.52), (-0.12, -0.1, 0.5), (-0.15, 0.02, 0.5)], 0.014, TWINE, 'chest', n=5, mat='canvas')     # the strap
        for sx in (1, -1):
            m.ctube([(sx * 0.15, 0.01, 0.5), (sx * 0.2, 0.09, 0.44), (sx * 0.17, 0.2, 0.5)], 0.013, TWINE, 'body', n=5, mat='canvas')
        # a green sprout stamped on the sack (the mill's mark) and two ears of wheat
        for sx in (1, -1):
            m.shard((sx * 0.004, -0.018, z0 + 0.055), (sx * 0.8, -0.12, 0.6), (0, -1, 0.3), 0.062, 0.02, 0.005, 'quill', C('#5f9a3a'), 'sack', mat='canvas', soft=0.8)
        for (x, y, lean) in ((0.02, 0.18, 0.5), (-0.03, 0.2, -0.35)):
            b = V((x, y, z0 + 0.2)); t = b + V((lean * 0.16, 0.05, 0.16))
            m.ctube([b, t], [0.006, 0.005], C('#d9a93c'), 'sack', n=4, sub=1, mat='canvas')
            dd = (t - b).normalized()
            for k in range(4):
                for s2 in (1, -1):
                    m.shard(t - dd * 0.02 + dd * 0.022 * k, dd + V((s2 * 0.6, 0, 0)), (0, -1, 0.4), 0.045, 0.013, 0.01, 'quill', C('#e8b640'), 'sack', mat='canvas', closed=True)
    m.scale_all(1.08)
    # ---------------------------------------------------------------- motion
    F, H = [('legFL', 0.0), ('legFR', 0.12)], [('legBL', 0.52), ('legBR', 0.62)]
    for i in range(4):
        m.spring('tail%d' % (i + 1), V(T[i + 1]) * 1.08, f=2.6 - 0.25 * i, damp=0.28, limit=55)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, (sx * 0.25, -0.3, 0.78), f=6, damp=0.22, limit=40, gain=0.8)
    m.spring('sack', (0.02, 0.22, 0.8), f=4.2, damp=0.2, limit=24)

    def idle(t):
        sniff = pulse(t, 0.12, 0.18, 0.42, 0.5); look = pulse(t, 0.6, 0.66, 0.84, 0.9)
        br = sn(t * 2)
        return merge({'body': P(loc=(0, 0, 0.004 * br), s=(1 + 0.015 * br, 1, 1 + 0.02 * br)), 'chest': P(rot=(-7 * sniff, 0, 0)),
                      'head': P(rot=(-10 * sniff + 2.5 * sn(t * 14) * sniff + 5 * look, 0, 24 * look - 8 * sniff)), 'jaw': P(rot=(3 * sniff * (0.5 + 0.5 * sn(t * 14)), 0, 0)),
                      'earL': P(rot=(0, 9 * bump(t, 0.6, 0.63, 0.68), -14 * look)), 'earR': P(rot=(0, -12 * bump(t, 0.3, 0.33, 0.38), -14 * look)),
                      'tail1': P(rot=(0, 0, 14 * sn(t))), 'tail2': P(rot=(0, 0, 12 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 14 * sn(t, -0.3))), 'tail4': P(rot=(0, 0, 16 * sn(t, -0.45)))},
                     lids(t, 0.08, 0.56, 0.93))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # a scurrying bound: hind feet land past the hands, the back opens and folds
        g = merge(gait(t, F, 0.42, 0.36, 0.09, toe=0.05), gait(t, H, 0.4, 0.4, 0.1, toe=0.08))
        k = sn(t, 0.1)
        return merge(g, {'body': P(loc=(0, 0, 0.03 + 0.03 * sn(t, 0.42)), rot=(-9 * k, 0, 1.5 * sn(t))), 'chest': P(rot=(15 * k, 0, 0)), 'head': P(rot=(-8 * k + 6, 0, 0)),
                         'earL': P(rot=(-16, 0, 0)), 'earR': P(rot=(-16, 0, 0)), 'tail1': P(rot=(14 + 8 * k, 0, 7 * sn(t))), 'tail2': P(rot=(4, 0, 9 * sn(t, -0.2)))})
    m.clip('move', 0.42, move, True)

    def attack(t):          # sits back on its hams, then all teeth
        w = pulse(t, 0.0, 0.16, 0.2, 0.32); k = snap(t, 0.24, 0.36) * (1 - seg(t, 0.55, 1.0)); shake = pulse(t, 0.36, 0.4, 0.55, 0.7)
        return {'body': P(loc=(0, 0.07 * w - 0.2 * k, -0.035 * w - 0.02 * k), rot=(-15 * w + 7 * k, 0, 0)), 'chest': P(rot=(-16 * w + 10 * k, 0, 7 * sn(t * 7) * shake)),
                'head': P(rot=(-12 * w - 8 * k + 14 * pulse(t, 0.3, 0.38, 0.4, 0.6), 0, 14 * sn(t * 7, 0.1) * shake)), 'jaw': P(rot=(12 * w + 38 * bump(t, 0.14, 0.27, 0.36) + 6 * shake, 0, 0)),
                'earL': P(rot=(-30 * (w + k), 0, 0)), 'earR': P(rot=(-30 * (w + k), 0, 0)), 'lids': P(rot=(35 * shake, 0, 0)),
                '#legFL': P(loc=(0.02 * k, 0.03 * w - 0.17 * k, 0.09 * bump(t, 0.1, 0.24, 0.36)), rot=(-12 * w, 0, 0)), '#legFR': P(loc=(-0.02 * k, 0.02 * w - 0.14 * k, 0.07 * bump(t, 0.1, 0.24, 0.36)), rot=(-12 * w, 0, 0)),
                '#legBL': P(rot=(14 * k, 0, 0), loc=(0, 0, 0.018 * k)), '#legBR': P(rot=(14 * k, 0, 0), loc=(0, 0, 0.018 * k)), 'tail1': P(rot=(-12 * w + 16 * k, 0, 0))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0, 0.09 * k, -0.03 * k), rot=(-9 * k, 6 * k, 7 * k)), 'chest': P(rot=(-10 * k, 0, 8 * k)), 'head': P(rot=(-22 * k, 0, 16 * k)), 'jaw': P(rot=(26 * k, 0, 0)), 'lids': P(rot=(75 * k, 0, 0)),
                'earL': P(rot=(-35 * k, 0, 0)), 'earR': P(rot=(-35 * k, 0, 0)), '#legFL': P(loc=(0, 0.03 * k, 0.05 * k))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # pops upright, holds it, goes over on its back like a dropped loaf; one foot has the last word
        up = pulse(t, 0.0, 0.14, 0.24, 0.42); a = seg(t, 0.26, 0.56); b = bump(t, 0.56, 0.63, 0.72); tw = bump(t, 0.76, 0.8, 0.85) + bump(t, 0.86, 0.89, 0.93)
        p = {'body': P(loc=(0.02 * a, 0.02 * up, 0.07 * up - 0.02 * a + 0.03 * b), rot=(-38 * up, 176 * a, 10 * a)), 'chest': P(rot=(-10 * up - 8 * a, 0, 0)), 'head': P(rot=(-10 * up - 16 * a, 0, 14 * a)),
             'jaw': P(rot=(24 * up + 20 * a, 0, 0)), 'lids': P(rot=(80 * a, 0, 0)), 'earL': P(rot=(-20 * a, 0, 0)), 'earR': P(rot=(-20 * a, 0, 0)), 'sack': P(loc=(0.1 * a, 0.06 * a, -0.05 * a), rot=(0, 65 * a, 0), s=(1, 1, 1 - 0.3 * a)),
             'tail1': P(rot=(-20 * up + 6 * a, 0, 20 * a)), 'tail2': P(rot=(0, 0, 25 * a)), 'tail3': P(rot=(0, 0, 25 * a))}
        for nm, sd, fr in (('legFL', 1, 1), ('legFR', -1, 1), ('legBL', 1, 0), ('legBR', -1, 0)):
            k = min(1.0, up + a)
            p['#' + nm] = P(s=(1 - k, 1, 1)); tt = tw * (30 if nm == 'legBR' else 0)
            p[nm] = P(rot=((-35 if fr else 22) * k + tt, 0, 0)); p[nm + '2'] = P(rot=(-30 * a - tt, 0, 0)); p[nm + '3'] = P(rot=((40 if fr else 45) * a, 0, 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_slime
# Jelly blob with a half-digested shopping haul inside its face: wobbly, glossy, drippy.

@model('mon_slime', tris=3000, size=0.75)
def mon_slime(m):
    G = C('#5fd24a'); GD = C('#2f8f3a'); GL = C('#c9f77e')
    m.bone('body', (0, 0, 0.0))
    m.bone('top', (0, 0, 0.42), 'body')
    m.bone('jaw', (0, -0.2, 0.2), 'body')
    m.ell((0, 0, 0.3), (0.46, 0.44, 0.36), G, 'body', mat='gloss')
    m.ell((0, 0, 0.1), (0.52, 0.5, 0.14), G, 'body', mat='gloss')
    m.ell((0, 0.02, 0.56), (0.26, 0.26, 0.2), G, 'top', mat='gloss')
    m.cap((0.05, 0.05, 0.66), (0.1, 0.1, 0.82), 0.09, 0.035, G, 'top', mat='gloss')           # the curl on top
    for a, r, s in ((20, 0.5, 0.11), (95, 0.52, 0.08), (160, 0.5, 0.12), (230, 0.53, 0.09), (300, 0.5, 0.1)):    # puddle lobes
        m.ell((r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 0.05), (s * 1.3, s * 1.3, 0.06), G, 'body', mat='gloss')
    m.paint((0, 0, 0.0), (0.7, 0.7, 0.2), GD, 0.85)
    m.paint((-0.12, -0.2, 0.62), (0.22, 0.22, 0.16), GL, 0.9)
    m.paint((0.25, -0.25, 0.25), (0.12, 0.12, 0.12), GL, 0.5)
    # face
    for sx in (1, -1):
        m.eye((sx * 0.16, -0.36, 0.4), 0.085, (sx * 0.25, -1, 0.15), 'body', iris=C('#1c3a16'), white=C('#f4ffe0'), pupil=0.55)
    m.ell((0, -0.4, 0.2), (0.17, 0.08, 0.075), C('#143416'), 'jaw', fuse=None, mat='gloss')   # mouth
    m.teeth((-0.12, -0.45, 0.25), (0.12, -0.45, 0.25), 4, 0.05, 0.022, (0, -0.1, -1), bone='body')
    # things it ate, poking out
    m.box((0.3, 0.12, 0.33), (0.16, 0.1, 0.2), C('#d8483a'), 'body', rot=(20, 30, 40), bevel=0.015)       # cereal box
    m.cyl((-0.34, 0.1, 0.22), (-0.42, 0.14, 0.38), 0.055, C('#c9ced6'), 'body', n=8, mat='metal')       # tin can
    m.cone((0.02, 0.36, 0.3), (0.06, 0.52, 0.42), 0.035, 0.03, BONE, 'body', n=6)                        # bone
    m.ball((0.07, 0.55, 0.44), 0.05, BONE, 'body', sub=1)
    for i, (x, y, z, r) in enumerate(((0.2, -0.3, 0.55, 0.035), (-0.3, -0.18, 0.5, 0.028), (-0.05, 0.2, 0.76, 0.03), (0.34, 0.2, 0.52, 0.025))):
        m.ball((x, y, z), r, GL, 'top' if z > 0.6 else 'body', mat='gloss', sub=1)                       # bubbles

    def wobble(t):
        return {'top': P(loc=(0.02 * sn(t), 0.02 * sn(t, 0.25), 0), rot=(6 * sn(t, 0.3), 6 * sn(t), 0), s=(1, 1, 1 + 0.08 * sn(t, 0.5)))}
    animate(m, 'hop', jaw='jaw', attack='lunge', death='melt')
    m.layer('idle', wobble); m.layer('move', wobble)
    m.layer('attack', lambda t: {'jaw': P(s=(1 + 0.5 * bump(t, 0.1, 0.4, 0.8), 1, 1 + 1.6 * bump(t, 0.1, 0.4, 0.8))), 'top': P(rot=(40 * bump(t, 0.3, 0.5, 1), 0, 0))})


# ------------------------------------------------------------------ mon_mimic
# Shipping crate that bites: slatted crate, toothy lid, long tongue, eyes in the dark gap, clawed feet.

@model('mon_mimic', tris=4200, size=0.9)
def mon_mimic(m):
    WD = C('#a8773d'); WD2 = C('#7c5028'); IN = C('#2a0f14'); TNG = C('#d84a6a')
    m.bone('body', (0, 0, 0.16))
    m.bone('lid', (0, 0.3, 0.58), 'body')
    m.bone('tongue1', (0, -0.1, 0.5), 'body'); m.bone('tongue2', (0, -0.42, 0.42), 'tongue1')
    m.bone('eyes', (0, 0.02, 0.58), 'body')        # at the rim: squashing it flat tucks the eyes under a closed lid
    for nm, x, y in (('legFL', 0.3, -0.22), ('legFR', -0.3, -0.22), ('legBL', 0.3, 0.24), ('legBR', -0.3, 0.24)):
        m.bone(nm, (x, y, 0.2), 'body')
    W, D, Hh = 0.84, 0.66, 0.42
    z0 = 0.16
    # lower box: panels + corner posts + slats
    m.box((0, 0, z0 + Hh / 2), (W - 0.04, D - 0.04, Hh - 0.02), WD, 'body', bevel=0.012)
    m.box((0, 0, z0 + Hh - 0.005), (W - 0.1, D - 0.1, 0.02), IN, 'body')
    for sx in (1, -1):
        for sy in (1, -1):
            m.box((sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), z0 + Hh / 2), (0.09, 0.09, Hh + 0.02), WD2, 'body', bevel=0.012)
    for k in range(3):
        zz = z0 + 0.07 + k * 0.14
        m.box((0, -D / 2 - 0.005, zz), (W - 0.1, 0.03, 0.1), light(WD, 0.08 + 0.05 * (k % 2)), 'body', bevel=0.008)
        m.box((0, D / 2 + 0.005, zz), (W - 0.1, 0.03, 0.1), WD, 'body', bevel=0.008)
        for sx in (1, -1):
            m.box((sx * (W / 2 + 0.005), 0, zz), (0.03, D - 0.1, 0.1), WD, 'body', bevel=0.008)
    m.box((0.18, -D / 2 - 0.022, z0 + 0.2), (0.2, 0.012, 0.13), C('#e8dcc0'), 'body', rot=(0, -8, 0))          # shipping label
    m.box((0.18, -D / 2 - 0.03, z0 + 0.22), (0.14, 0.008, 0.03), C('#c8281e'), 'body', rot=(0, -8, 0))
    # lid, propped open 33 degrees about its hinge (the eyes sit well forward, so the game camera, 44 degrees up, sees
    # them under the lid's front edge at every point of the idle; at 28 degrees with the eyes mid-box the lid hid them)
    hinge = V((0, D / 2, z0 + Hh)); ang = 33

    def L(p):   # lid-local (y from hinge toward front, z up) -> world
        y, z = -p[1], p[2]
        a = math.radians(ang)
        return (p[0], hinge.y + y * math.cos(a) + z * math.sin(a), hinge.z - y * math.sin(a) + z * math.cos(a))
    m.box(L((0, D / 2, 0.06)), (W, D, 0.1), WD, 'lid', rot=(-ang, 0, 0), bevel=0.014)
    m.box(L((0, D / 2, 0.0)), (W - 0.1, D - 0.1, 0.02), IN, 'lid', rot=(-ang, 0, 0))
    for k in range(4):
        m.box(L((-0.3 + 0.2 * k, D / 2, 0.12)), (0.16, D + 0.02, 0.03), light(WD, 0.06 + 0.05 * (k % 2)), 'lid', rot=(-ang, 0, 0), bevel=0.008)
    for sx in (1, -1):
        m.box(L((sx * (W / 2 - 0.02), D / 2, 0.06)), (0.07, D + 0.03, 0.13), WD2, 'lid', rot=(-ang, 0, 0), bevel=0.01)
    m.box(L((0, D - 0.01, 0.06)), (W + 0.02, 0.06, 0.13), WD2, 'lid', rot=(-ang, 0, 0), bevel=0.01)
    # teeth: lid row points down, box row points up
    la = L((-W / 2 + 0.07, D - 0.03, 0.0)); lb = L((W / 2 - 0.07, D - 0.03, 0.0))
    m.teeth(la, lb, 7, 0.13, 0.042, (0, 0.25, -1), bone='lid', jitter=0.35)
    m.teeth((-W / 2 + 0.07, -D / 2 + 0.03, z0 + Hh), (W / 2 - 0.07, -D / 2 + 0.03, z0 + Hh), 6, 0.1, 0.04, (0, -0.15, 1), bone='body', jitter=0.35)
    for sx in (1, -1):
        m.teeth((sx * (W / 2 - 0.04), -D / 2 + 0.1, z0 + Hh), (sx * (W / 2 - 0.04), 0.1, z0 + Hh), 3, 0.07, 0.035, (0, 0, 1), bone='body', jitter=0.3)
        m.eye((sx * 0.21, -0.11, z0 + Hh + 0.1), 0.078, (sx * 0.1, -1, 0.25), 'eyes', glow='#ffb020')
    m.ell((0, 0.05, z0 + Hh + 0.02), (0.36, 0.26, 0.1), IN, 'eyes', fuse=None)
    # tongue
    m.tube([(0, 0.05, z0 + Hh + 0.02), (0, -0.2, z0 + Hh + 0.07), (0.03, -0.42, z0 + Hh - 0.02), (0.08, -0.6, z0 + 0.22), (0.1, -0.7, z0 + 0.2)],
           [0.09, 0.1, 0.095, 0.08, 0.05], TNG, bones=['tongue1', 'tongue1', 'tongue2', 'tongue2'], fuse='t', mat='gloss')
    # feet
    for nm, x, y in (('legFL', 0.3, -0.22), ('legFR', -0.3, -0.22), ('legBL', 0.3, 0.24), ('legBR', -0.3, 0.24)):
        m.cap((x, y, 0.2), (x * 1.15, y - 0.04, 0.06), 0.075, 0.07, WD2, nm, fuse='f')
        m.ell((x * 1.15, y - 0.1, 0.045), (0.085, 0.12, 0.045), WD2, nm, fuse='f')
        for k in (-1, 0, 1):
            m.cone((x * 1.15 + k * 0.05, y - 0.18, 0.04), (x * 1.15 + k * 0.065, y - 0.27, 0.01), 0.022, 0, TOOTH, nm, n=4)
    animate(m, 'quad', jaw=None, legs=[('legFL', 0), ('legFR', 0.5), ('legBL', 0.5), ('legBR', 0)], attack='lunge', death='fall',
            stride=30, dur_move=0.5, fall_drop=0.0, bob=0.06)
    chomp = lambda t: {'lid': P(rot=(-20 * (0.5 + 0.5 * sn(t * 2)), 0, 0))}
    m.layer('idle', lambda t: {'lid': P(rot=(-6 * (0.5 + 0.5 * sn(t)), 0, 0)), 'tongue1': P(rot=(0, 0, 10 * sn(t))), 'tongue2': P(rot=(6 * sn(t, 0.2), 0, 14 * sn(t, 0.3)))})
    m.layer('move', lambda t: merge(chomp(t), {'tongue1': P(rot=(8 * sn(t * 2), 0, 12 * sn(t))), 'tongue2': P(rot=(0, 0, 20 * sn(t, 0.3)))}))
    duck = lambda k: {'eyes': P(loc=(0, 0, -0.03 * k), s=(1, 1, 1 - 0.93 * k))}     # k = 1: flat under the shut lid
    m.layer('attack', lambda t: {'lid': P(rot=(-45 * bump(t, 0.0, 0.3, 0.5) + 31 * bump(t, 0.4, 0.5, 0.9), 0, 0)),
                                 **duck(bump(t, 0.36, 0.46, 0.92)),
                                 'tongue1': P(rot=(-25 * bump(t, 0.1, 0.4, 0.9), 0, 0), s=(1, 1 + 0.5 * bump(t, 0.25, 0.45, 0.8), 1))})
    m.layer('hit', lambda t: {'lid': P(rot=(-30 * bump(t, 0, 0.3, 1), 0, 0))})
    m.clip('death', 1.1, lambda t: {'body': P(loc=(0, 0, -0.1 * seg(t, 0.2, 0.5)), rot=(0, 0, 8 * seg(t, 0.1, 0.5)), s=(1, 1, 1 - 0.1 * bump(t, 0.4, 0.5, 0.7))),
                                    'lid': P(rot=(-60 * bump(t, 0, 0.2, 0.5) + 32 * seg(t, 0.35, 0.55), 0, 0)),
                                    **duck(seg(t, 0.3, 0.46)),               # the eyes go out and sink before the lid lands on them
                                    'tongue1': P(rot=(18 * seg(t, 0.3, 0.7), 0, 25 * seg(t, 0.2, 0.7)), loc=(0, 0, -0.05 * seg(t, 0.3, 0.5)), s=(1, 1, 1 - 0.5 * seg(t, 0.3, 0.5))),
                                    'tongue2': P(rot=(10 * seg(t, 0.3, 0.8), 0, 30 * seg(t, 0.3, 0.8))),
                                    **{b: P(rot=(0, sd * 60 * seg(t, 0.2, 0.5), 0), loc=(0, 0, 0.06 * seg(t, 0.2, 0.5))) for b, sd in (('legFL', -1), ('legFR', 1), ('legBL', -1), ('legBR', 1))}}, False)
