"""Small beasts, bugs, birds and blobs (see monsters.py)."""
import math
from monlib_a import *

# ------------------------------------------------------------------ mon_rat
# Pantry thief: fat haunches, a hunched back, satellite-dish ears, buck teeth, and the night's takings in a knotted
# flour sack on its back. A bread clip through one ear, because somebody did try to seal it once.

@beast('mon_rat', tris=8600, size=0.6)
def mon_rat(m):
    FUR = C('#94694a'); BACK = C('#4a3230'); BELLY = C('#d3bd9c'); PINK = C('#e59a98'); PINKD = C('#b8646c'); SACK = C('#e9dcbc'); TWINE = C('#a87f45')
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
    m.coat(region, flow, L=0.17, W=0.031, H=0.022, gap=0.064, lift=0.12, curl=0.12, tone=(0.55, 1.0, 1.4), bend=0.35, jit=0.16, soft=0.8)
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
        g = merge(gait(t, F, 0.42, 0.36, 0.09, arm=(0.05, 0.05)), gait(t, H, 0.4, 0.4, 0.1, arm=(0.17, 0.05)))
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
             'jaw': P(rot=(24 * up + 20 * a, 0, 0)), 'lids': P(rot=(112 * a, 0, 0)), 'earL': P(rot=(-20 * a, 0, 0)), 'earR': P(rot=(-20 * a, 0, 0)), 'sack': P(loc=(0.1 * a, 0.06 * a, -0.05 * a), rot=(0, 65 * a, 0), s=(1, 1, 1 - 0.3 * a)),
             'tail1': P(rot=(-20 * up + 6 * a, 0, 20 * a)), 'tail2': P(rot=(0, 0, 25 * a)), 'tail3': P(rot=(0, 0, 25 * a))}
        for nm, sd, fr in (('legFL', 1, 1), ('legFR', -1, 1), ('legBL', 1, 0), ('legBR', -1, 0)):
            k = min(1.0, up + a)
            p['#' + nm] = P(s=(1 - k, 1, 1)); tt = tw * (30 if nm == 'legBR' else 0)
            p[nm] = P(rot=((-35 if fr else 22) * k + tt, 0, 0)); p[nm + '2'] = P(rot=(-30 * a - tt, 0, 0)); p[nm + '3'] = P(rot=((40 if fr else 45) * a, 0, 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_slime
# Something spilled in aisle nine and nobody mopped. See-through jelly with the groceries it has eaten hanging in
# it: a milk carton, an egg, a carrot, a tin with the label still on, a fish it finished.

@beast('mon_slime', tris=8200, size=0.75)
def mon_slime(m):
    G = C('#5cb62e'); DEEPG = C('#2f8432'); PALEG = C('#9fdc62'); MOUTH = C('#4a1230')
    m.bone('body', (0, 0, 0.0)); m.bone('mid', (0, 0, 0.22), 'body'); m.bone('top', (0, 0.02, 0.46), 'mid'); m.bone('jaw', (0, -0.36, 0.27), 'mid'); m.bone('lids', (0, -0.3, 0.66), 'top')
    FL = {'milk': (-0.17, 0.0, 0.5), 'egg': (0.2, -0.12, 0.4), 'carrot': (0.1, 0.13, 0.47), 'tin': (0.0, 0.24, 0.36), 'fish': (-0.27, -0.13, 0.27)}
    for k, p in FL.items():
        m.bone(k, p, 'root')
    m.voxels = {'j': 0.022}; m.wsmooth = 12; m.noise = 0.05; m.ao = 0.12; m.inner_floor = (0.1, 0.46, 'body')
    J = dict(mat='jelly', fuse='j')
    m.ell((0, 0.02, 0.3), (0.47, 0.45, 0.3), G, 'mid', sub=3, **J)
    m.ell((0, 0.04, 0.5), (0.335, 0.32, 0.27), G, 'top', sub=3, **J)
    m.ell((0, 0.0, 0.1), (0.54, 0.51, 0.115), G, 'body', sub=3, **J)
    m.cap((0.05, 0.06, 0.68), (0.1, 0.07, 0.86), 0.13, 0.045, G, 'top', **J)              # the drip that points up
    rnd = random.Random(5)
    for k in range(11):                                                                   # toes and puddles
        a = math.tau * k / 11 + 0.2 * rnd.random(); r = 0.5 + 0.07 * rnd.random(); s = 0.095 + 0.055 * rnd.random()
        m.ell((math.cos(a) * r, math.sin(a) * r * 0.95, s * 0.5), (s * 1.15, s * 1.15, s * 0.62), G, 'body', **J)
    for (x, y, z, s) in ((0.36, 0.12, 0.47, 0.075), (-0.33, 0.18, 0.5, 0.09), (0.14, 0.31, 0.6, 0.06), (-0.4, -0.06, 0.38, 0.055), (-0.12, 0.22, 0.75, 0.05), (0.42, -0.12, 0.28, 0.07)):   # warts of trapped air
        m.ell((x, y, z), s, G, 'mid' if z < 0.5 else 'top', **J)
    for sx in (1, -1):
        m.ell((sx * 0.165, -0.24, 0.615), (0.135, 0.12, 0.13), G, 'top', **J)              # eye sockets
    m.fuse_tris = {'j': 3000}

    def tone(p, n, c):
        c = mix(dark(DEEPG, 0.8), c, smooth01((p.z + 0.02) / 0.34))
        c = mix(c, PALEG, 0.75 * smooth01((n.z - 0.35) / 0.6) * smooth01((p.z - 0.25) / 0.4))
        return mix(c, PALEG, 0.5 * smooth01((0.045 - p.z) / 0.03))
    m.tones.append(tone)
    m.alpha = {'j': lambda p, n: 0.8 - 0.5 * smooth01((p.z - 0.04) / 0.3) + 0.2 * smooth01((p.z - 0.72) / 0.1)}
    m.inner = {'j': (0.035, 'satin', lambda p, n, c: mix(dark(DEEPG, 0.8), mix(DEEPG, G, 0.5), smooth01((p.z - 0.05) / 0.6)))}
    # ---- glints that keep it wet even in the shade
    for (a, e, L, W, d) in ((-2.25, 0.95, 0.15, 0.026, (-0.6, 0.45, 0)), (-2.6, 0.62, 0.05, 0.02, (-0.3, 0.6, -0.3)), (-0.75, 0.9, 0.08, 0.018, (0.8, 0.5, 0))):
        nn = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); q = V((0, 0.04, 0.5)) + V((nn.x * 0.335, nn.y * 0.32, nn.z * 0.27))
        nn = V((nn.x / 0.335, nn.y / 0.32, nn.z / 0.27)).normalized()
        m.shard(q - nn * 0.004, d, nn, L, W, 0.006, 'quill', [(0.96, 1.0, 0.9)] * 3, 'top', mat='gloss', closed=True, tint=0.0, curl=0.9 * L / 0.3)
    # ---- face: two eyes that do not agree, a wide wet mouth
    for sx, r, dz in ((1, 0.115, 0.0), (-1, 0.098, -0.012)):
        m.orb((sx * 0.165, -0.285, 0.635 + dz), r, (sx * 0.3 + 0.05, -1, 0.42), 'top', iris='#2f7d3a' if sx > 0 else '#2f7d3a', pupil=0.56, iris_r=0.74, lid=mix(G, DEEPG, 0.45), lid_open=52 if sx > 0 else 36, lid_tilt=-6, low=-66, lidbone='lids', n=12, lid_mat='gloss')
    N = 13; v, vc, f = [], [], []
    def rim(a, r, dep):
        x = math.cos(a) * 0.2 * r; z = 0.335 + math.sin(a) * (0.085 if math.sin(a) < 0 else 0.035) * r + 0.045 * (x / 0.2) ** 2
        y = 0.02 - 0.45 * math.sqrt(max(0.0, 1 - (x / 0.47) ** 2 - ((z - 0.3) / 0.34) ** 2)) + 0.004 + dep
        return V((x, y, z))
    LIP = mix(G, DEEPG, 0.55)
    for r, dep, c in ((1.22, 0.03, LIP), (1.12, -0.018, light(LIP, 0.25)), (1.0, -0.012, LIP), (0.92, 0.02, MOUTH), (0.0, 0.05, dark(MOUTH, 0.5))):
        for k in range(N):
            v.append(rim(math.tau * k / N, r, dep)); vc.append(c)
    for i in range(4):
        for k in range(N):
            f.append((i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))
    f = [q if (v[q[2]] - v[q[0]]).cross(v[q[3]] - v[q[1]]).y < 0 else tuple(reversed(q)) for q in f]
    m.mesh(v, f, vc, 'jaw', 'gloss', 180, vt=[1.0] * (3 * N) + [0.0] * (2 * N))
    m.ell((0.03, -0.44, 0.285), (0.09, 0.05, 0.03), C('#e0607a'), 'jaw', fuse=None, mat='gloss', sub=2)
    for (x, up, L) in ((-0.125, 0, 0.055), (0.09, 0, 0.065), (0.14, 0, 0.045), (-0.06, 1, 0.05), (0.02, 0, 0.04)):
        m.claw((x, -0.462 + 0.25 * x * x, 0.275 + 0.7 * x * x if up else 0.372 + 0.3 * x * x), (0, -0.06, 1 if up else -1), L, 0.021, 'jaw', n=5, curve=0.0)
    # ---- the groceries
    with m.keep():
        c = V(FL['milk']); R = Euler((math.radians(16), math.radians(-24), math.radians(28))).to_matrix(); W = C('#f7f4ea'); B = C('#2f6fc4')
        q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; h = 0.062
        lv = [(-0.09, 1, W), (0.01, 1, W), (0.01, 1, B), (0.045, 1, B), (0.045, 1, W), (0.075, 1, W)]
        v, vc, f = [], [], []
        for z, s, col in lv:
            for (x, y) in q:
                v.append(c + R @ V((x * h * s, y * h * s, z))); vc.append(col)
        for i in range(len(lv) - 1):
            for k in range(4):
                f.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
        f.append((3, 2, 1, 0)); o = (len(lv) - 1) * 4; a = len(v)
        v += [c + R @ V((-h, 0, 0.13)), c + R @ V((h, 0, 0.13)), c + R @ V((-h, 0, 0.158)), c + R @ V((h, 0, 0.158))]; vc += [W, W, W, W]
        f += [(o, o + 1, a + 1, a), (o + 2, o + 3, a, a + 1), (o + 1, o + 2, a + 1), (o + 3, o, a), (a, a + 1, a + 3, a + 2)]
        m.mesh(v, f, vc, 'milk', 'paper', 25)
        m.ball(c + R @ V((0, -h - 0.002, -0.035)), (0.032, 0.006, 0.032), B, 'milk', rot=(16, -24, 28), mat='paper')
        m.ell(FL['egg'], (0.066, 0.066, 0.085), C('#f0d3a8'), 'egg', fuse=None, mat='wax', rot=(30, 24, 0), sub=2)
        c = V(FL['carrot']); d = V((0.55, -0.5, -0.6)).normalized()
        m.ctube([c - d * 0.1, c - d * 0.075, c, c + d * 0.1, c + d * 0.16], [0.022, 0.042, 0.036, 0.018, 0.004], [C('#c85a10'), C('#f07a18'), C('#ff8c22'), C('#f07a18'), C('#d86810')], 'carrot', n=8, sub=2, mat='wax', ridge=lambda u: 1 + 0.05 * math.sin(u * 38))
        for k in range(4):
            a = k * 1.6
            m.shard(c - d * 0.1, -d + V((math.cos(a) * 0.45, math.sin(a) * 0.45, 0.1)), (math.cos(a), math.sin(a), 0), 0.12, 0.018, 0.008, 'quill', C('#4f9a34'), 'carrot', mat='wax', closed=True)
        ax = V((0.45, 0.25, 0.8))
        pc = m.lathe([(0, 0.0), (0.06, 0.0), (0.067, 0.006), (0.062, 0.018), (0.062, 0.125), (0.067, 0.137), (0.06, 0.143), (0.054, 0.134), (0, 0.134)], STEEL, 'tin', base=V(FL['tin']) - ax.normalized() * 0.07, axis=ax, n=14, mat='gloss', thr=35)
        ax = ax.normalized(); t0 = V(FL['tin']) - ax * 0.07
        m.lathe([(0.0635, 0.024), (0.0645, 0.026), (0.0645, 0.117), (0.0635, 0.119)], C('#d23a24'), 'tin', base=t0, axis=ax, n=14, mat='paper', thr=35)
        m.lathe([(0.0655, 0.055), (0.0665, 0.056), (0.0665, 0.09), (0.0655, 0.091)], C('#f6e6b8'), 'tin', base=t0, axis=ax, n=14, mat='paper', thr=35)
        c = V(FL['fish']); BN = C('#f6efd8')
        m.ctube([c + V((-0.06, 0.05, 0.03)), c + V((0.0, 0, 0)), c + V((0.05, -0.08, -0.02))], [0.007, 0.01, 0.008], BN, 'fish', n=5, sub=2, mat='gloss')
        ax2 = V((0.05, -0.06, -0.02)).normalized()
        for k in range(4):
            for s2 in (1, -1):
                b = c + V((-0.045, 0.038, 0.022)).lerp(V((0.035, -0.055, -0.014)), k / 3)
                m.claw(b, V((0.1, 0.1, 0.95 * s2)) - ax2 * 0.35, 0.05 - 0.006 * abs(k - 2), 0.006, 'fish', col=BN, n=4, curve=0.1)
        m.ell(c + V((0.06, -0.1, -0.025)), (0.026, 0.042, 0.036), BN, 'fish', fuse=None, mat='gloss', rot=(0, 0, 30))
        m.ball(c + V((0.036, -0.112, -0.012)), 0.01, BLACK, 'fish', sub=1, mat='gloss')
        for pc in m.pieces:
            if pc['bone'] in FL:
                c = V(FL[pc['bone']]); pc['v'] = [c + (v - c) * 1.32 for v in pc['v']]
        for (x, y, z, r) in ((0.1, -0.05, 0.62, 0.022), (-0.06, 0.12, 0.66, 0.03), (0.28, 0.05, 0.33, 0.026), (-0.02, -0.22, 0.52, 0.016), (-0.3, 0.12, 0.36, 0.02), (0.06, 0.02, 0.76, 0.016)):
            m.ball((x, y, z), r, C('#eaffd0'), 'top' if z > 0.5 else 'mid', mat='gloss', sub=1)
    # ---------------------------------------------------------------- motion: squash, stretch, and the shopping always a beat late
    ride = lambda p: m.ride(p, **{k: 'mid' for k in FL})

    def drift(t, lag, amt, dz=0.0):
        out = {}
        for i, k in enumerate(FL):
            out[k] = P(loc=(0.018 * sn(t, i * 0.21) * amt, 0.015 * sn(t, i * 0.37 + 0.2) * amt, 0.022 * sn(t, i * 0.29 + 0.4) * amt + dz * (0.7 + 0.12 * i)), rot=(14 * sn(t, i * 0.31) * amt + lag * (7 + 3 * i), 10 * sn(t, i * 0.17 + 0.3) * amt, 16 * sn(t, i * 0.23) * amt))
        return out

    def sq(k, lean=0.0, side=0.0):
        """k > 0 flat and wide, k < 0 tall and thin; the top follows further than the foot."""
        w = 1 + 0.32 * k if k > 0 else 1 + 0.2 * k; h = 1 - 0.34 * k if k > 0 else 1 - 0.34 * k
        return {'body': P(s=(w, w, h)), 'top': P(loc=(side * 0.05, -lean * 0.09, 0), rot=(lean * 13, side * 10, 0))}

    def idle(t):
        a = sn(t); b = sn(t, -0.18); bl = bump(t, 0.55, 0.62, 0.72)
        return merge(sq(0.16 * a), {'top': P(rot=(3 * b, 6 * sn(t, 0.1), 0), s=(1 + 0.02 * b, 1 + 0.02 * b, 1 - 0.03 * b)), 'mid': P(rot=(0, 3 * sn(t, 0.25), 0)), 'jaw': P(s=(1 + 0.05 * a, 1, 1 + 0.35 * bl), loc=(0, 0, -0.01 * bl))}, drift(t, 0, 1.0), lids(t, 0.12, 0.5, 0.84, deg=60))
    m.clip('idle', 2.4, lambda t: ride(idle(t)), True)

    def move(t):            # gathers, throws itself, lands with a slap that runs up through it
        cr = bump(t, 0.0, 0.16, 0.3); air = bump(t, 0.24, 0.48, 0.72); ln = bump(t, 0.68, 0.78, 0.98); wob = math.sin((t - 0.7) * 22) * max(0, t - 0.7) * (1 - t) * 6 if t > 0.7 else 0
        p = merge(sq(0.7 * cr - 0.55 * air + 0.85 * ln + 0.3 * wob, lean=0.9 * bump(t, 0.12, 0.36, 0.6) - 0.8 * bump(t, 0.55, 0.76, 0.98)), {'jaw': P(s=(1 - 0.08 * air + 0.15 * ln, 1, 1 + 0.5 * air)), 'lids': P(rot=(26 * ln + 14 * cr, 0, 0))}, drift(t, 2.2 * air - 2.0 * ln, 0.3, 0.06 * ln - 0.05 * cr))
        p['body'][2] += 0.2 * air
        return p
    m.clip('move', 0.62, lambda t: ride(move(t)), True)

    def attack(t):          # rears back, tall and thin, and belly-flops onto you with its mouth open
        w = pulse(t, 0.0, 0.17, 0.21, 0.31); k = 0.72 * snap(t, 0.24, 0.36) * (1 - seg(t, 0.5, 0.95)); wob = math.sin((t - 0.5) * 24) * (1 - t) * (0.6 if t > 0.5 else 0)
        p = merge(sq(-0.75 * w + 0.95 * k + 0.4 * wob, lean=-1.6 * w + 1.7 * k), {'mid': P(rot=(-9 * w + 12 * k, 0, 0)), 'jaw': P(s=(1 + 0.25 * max(w, k), 1, 1 + 2.0 * bump(t, 0.06, 0.26, 0.5)), loc=(0, -0.02 * k, -0.03 * w)), 'lids': P(rot=(-10 * w + 34 * k, 0, 0))}, drift(t, -2 * w + 3 * k, 0.0, 0.05 * k))
        p['body'][1] += 0.05 * w - 0.33 * k
        return p
    m.clip('attack', 0.62, lambda t: ride(attack(t)), False)

    def hit(t):
        k = snap(t, 0.0, 0.15) * (1 - seg(t, 0.25, 0.7)); wob = math.sin(t * 24) * (1 - t) * 0.5
        p = merge(sq(0.5 * k + 0.35 * wob, lean=-1.7 * k + 0.5 * wob, side=0.8 * k), {'jaw': P(s=(0.75 + 0.25 * (1 - k), 1, 1 + 1.4 * k)), 'lids': P(rot=(66 * k, 0, 0))}, drift(t, -3 * k + 2 * wob, 0.0))
        p['body'][1] += 0.07 * k
        return p
    m.clip('hit', 0.36, lambda t: ride(hit(t)), False)

    def death(t):           # one last proud stretch, then a puddle with the shopping sitting in it
        up = bump(t, 0.0, 0.16, 0.34); a = seg(t, 0.2, 0.52); wob = math.sin((t - 0.5) * 26) * max(0.0, 1 - t) * (0.5 if t > 0.5 else 0)
        s = 1 + 0.42 * a + 0.05 * wob; h = 1 + 0.4 * up - 0.83 * a + 0.04 * wob
        p = {'body': P(s=(s * (1 - 0.18 * up), s * (1 - 0.18 * up), h)), 'top': P(rot=(4 * a, 0, 0)), 'lids': P(rot=(-10 * up + 100 * a, 0, 0)), 'jaw': P(s=(1 + 0.2 * a, 1, 1 + 1.6 * up))}
        for i, k in enumerate(FL):          # the shopping bobs up and settles in the puddle
            b = bump(t, 0.5, 0.57 + 0.015 * i, 0.7)
            p[k] = P(loc=(0, 0, 0.05 * a + 0.2 * b), rot=((50 if i % 2 else -40) * a, (40 if i % 2 else -30) * a, 40 * a))
        return p
    m.clip('death', 1.1, lambda t: ride(death(t)), False)


# ------------------------------------------------------------------ mon_mimic
# A delivery nobody signed for. A pine crate with its shipping label, FRAGILE tape and THIS WAY UP all in order, and
# gums. The straw is what is left of the last thing packed in it.

@beast('mon_mimic', tris=8900, size=0.9)
def mon_mimic(m):
    PINE = C('#b98347'); PINE2 = C('#a26f38'); PINED = C('#6e4526'); IRON_ = C('#5a5f68'); GUM = C('#b8405a'); GUMD = C('#6e1a34'); TONG = C('#d8587a'); FOOT = C('#7a4a5c'); LABEL = C('#f7f1df'); INK = C('#221c24'); TAPE = C('#d22a22')
    m.keep_col(GUM, GUMD, TONG)
    W, D, Z0, Z1 = 0.94, 0.7, 0.2, 0.6; hy = D / 2
    m.bone('body', (0, 0, 0.2)); m.bone('lid', (0, hy, Z1 + 0.02), 'body'); m.bone('eyes', (0, 0.08, 0.55), 'body'); m.bone('lids', (0, 0.0, 0.66), 'eyes')
    m.bone('tongue1', (0, -0.12, 0.5), 'body'); m.bone('tongue2', (0.02, -0.38, 0.57), 'tongue1'); m.bone('tongue3', (0.05, -0.5, 0.36), 'tongue2')
    rnd = random.Random(11)
    # ---- the box: three boards a side with daylight between them, posts, iron corners
    for r in range(3):
        z = Z0 + 0.066 + r * 0.134; c = (PINE, PINE2, light(PINE, 0.08))[r]
        for s in (1, -1):
            m.plank((0, s * hy, z), (W - 0.02, 0.036, 0.124), c, 'body', rot=(rnd.random() * 2 - 1, rnd.random() * 2.4 - 1.2, 0), bevel=0.01, cuts=2, rough=0.005)
            m.plank((s * (W / 2 - 0.01), 0, z), (0.036, D - 0.03, 0.124), mix(c, PINED, 0.15), 'body', rot=(rnd.random() * 2.4 - 1.2, 0, 0), bevel=0.01, cuts=2, rough=0.005)
    m.plank((0, 0, Z0 + 0.02), (W - 0.06, D - 0.06, 0.03), PINED, 'body', bevel=0.005, cuts=0)
    for sx in (1, -1):
        for sy in (1, -1):
            m.plank((sx * (W / 2 - 0.045), sy * (hy + 0.022), (Z0 + Z1) / 2), (0.085, 0.03, Z1 - Z0 + 0.03), light(PINE, 0.12), 'body', bevel=0.009, cuts=1, rough=0.004)
            x, y = sx * (W / 2 + 0.004), sy * (hy + 0.034)
            for (bz, h) in ((Z0 + 0.045, 0.1),):
                m.box((x - sx * 0.05, y + sy * 0.006, bz), (0.13, 0.014, h), IRON_, 'body', bevel=0.004, mat='iron', taper=(0.86, 1)); m.box((x + sx * 0.012, y - sy * 0.065, bz), (0.014, 0.16, h), IRON_, 'body', bevel=0.004, mat='iron', taper=(1, 0.86))
                m.ball((x - sx * 0.07, y + sy * 0.014, bz), 0.013, light(IRON_, 0.3), 'body', mat='iron', sub=1)
        # rope handles, worn like ears
        m.ctube([(sx * (W / 2 + 0.005), -0.13, 0.47), (sx * (W / 2 + 0.075), -0.1, 0.4), (sx * (W / 2 + 0.1), 0.0, 0.35), (sx * (W / 2 + 0.075), 0.1, 0.4), (sx * (W / 2 + 0.005), 0.13, 0.47)], 0.022, C('#c9a25e'), 'body', n=6, sub=3, mat='paper', ridge=lambda u: 1 + 0.13 * math.sin(u * 75), tint=0.0)
        for sy in (1, -1):
            m.ball((sx * (W / 2 + 0.02), sy * 0.13, 0.475), 0.034, C('#b48a48'), 'body', mat='paper', sub=1, )
    # ---- lid: five boards on two battens, the middle one split
    lz = Z1 + 0.035
    for k in range(5):
        y = -hy + 0.052 + k * (D + 0.06 - 0.1) / 4 - 0.012; c = (PINE, light(PINE, 0.1), PINE2, PINE, light(PINE2, 0.06))[k]
        if k == 1:
            m.plank((-0.17, y, lz), (0.66, 0.132, 0.04), c, 'lid', rot=(0, 0.8, 0.6), bevel=0.011, cuts=2, rough=0.006); m.plank((0.335, y, lz - 0.003), (0.32, 0.132, 0.04), c, 'lid', rot=(0, -2.5, -1.4), bevel=0.011, cuts=1, rough=0.008)
        else:
            m.plank((0, y, lz), (W + 0.05 + 0.02 * rnd.random(), 0.135, 0.04), c, 'lid', rot=(0, rnd.random() - 0.5, rnd.random() - 0.5), bevel=0.011, cuts=3, rough=0.006)
    for sx in (1, -1):
        m.plank((sx * 0.36, 0.0, lz + 0.034), (0.1, D + 0.05, 0.034), light(PINE, 0.18), 'lid', bevel=0.01, cuts=2, rough=0.005)
        for sy in (-0.24, -0.08, 0.08, 0.24):
            m.ball((sx * 0.36 + 0.02 * math.sin(sy * 40), sy, lz + 0.052), 0.013, IRON_, 'lid', mat='iron', sub=1)
        m.box((sx * 0.3, hy + 0.03, Z1 + 0.02), (0.09, 0.03, 0.11), IRON_, 'lid', bevel=0.006, mat='iron'); m.cyl((sx * 0.3 - 0.055, hy + 0.045, Z1 + 0.0), (sx * 0.3 + 0.055, hy + 0.045, Z1 + 0.0), 0.017, IRON_, 'body', n=8, mat='iron')
    with m.keep():
        def quad(o, ex, ey, off, w, h, col, bone, u0=0.0, v0=0.0, tilt=0.0, mat='paper'):
            o, ex, ey = V(o), V(ex), V(ey); n = ex.cross(ey); ca, sa = math.cos(math.radians(tilt)), math.sin(math.radians(tilt)); a, b = ex * ca + ey * sa, ey * ca - ex * sa
            q = o + n * off + a * u0 + b * v0
            m.mesh([q + a * (sx * w / 2) + b * (sy * h / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], [col, col, light(col, 0.05), dark(col, 0.93)], bone, mat, 30)
        # ---- red tape down the middle of the lid and over the lip, with a pale stripe of print
        X, Y, Zz = (1, 0, 0), (0, 1, 0), (0, 0, 1); top = (0, 0, lz + 0.021)
        for (x, w, c, off) in ((-0.225, 0.1, TAPE, 0.004), (-0.225, 0.082, light(TAPE, 0.1), 0.006)):
            quad(top, X, Y, off, w, D + 0.055, c, 'lid', x, -0.004, 1.5)
        for k in range(5):
            quad(top, X, Y, 0.009, 0.036, 0.075, C('#fff0c8'), 'lid', -0.225 + 0.003 * (k - 2), -0.28 + 0.138 * k, 1.5 + 45 * 0)
        quad((-0.235, -hy - 0.036, lz - 0.055), X, Zz, 0.002, 0.1, 0.15, TAPE, 'lid', 0, 0, -3)
        # ---- the shipping label: address, barcode, a red corner
        quad(top, X, Y, 0.005, 0.36, 0.44, dark(LABEL, 0.5), 'lid', 0.06, -0.02, -5); quad(top, X, Y, 0.008, 0.345, 0.425, LABEL, 'lid', 0.06, -0.02, -5)
        x = -0.145
        for w, g in ((0.03, 0.012), (0.01, 0.012), (0.018, 0.018), (0.04, 0.012), (0.01, 0.01), (0.024, 0.016), (0.012, 0.012), (0.03, 0.0)):
            quad(top, X, Y, 0.011, w, 0.15, INK, 'lid', 0.06 + x + w / 2, -0.13, -5); x += w + g
        for (u, v_, w, h, c) in ((0.0, 0.03, 0.27, 0.02, INK), (-0.045, 0.075, 0.18, 0.02, C('#6a6470')), (-0.03, 0.115, 0.21, 0.02, C('#6a6470')), (0.09, 0.155, 0.09, 0.07, TAPE), (-0.08, 0.16, 0.11, 0.04, INK)):
            quad(top, X, Y, 0.011, w, h, c, 'lid', 0.06 + u, v_, -5)
        # ---- THIS WAY UP on the front, a wine glass on the side
        fr = (0, -hy - 0.0195, 0.4)
        for sx in (1, -1):
            o = V((0.2 + sx * 0.06, -hy - 0.021, 0.36)); m.mesh([o + V(p) for p in ((-0.014, 0, -0.08), (0.014, 0, -0.08), (0.014, 0, 0.02), (0.044, 0, 0.02), (0, -0.0, 0.085), (-0.044, 0, 0.02), (-0.014, 0, 0.02))], [(0, 1, 2, 6), (3, 4, 5), (6, 2, 3, 5)], INK, 'body', 'paper', 30)
        quad((0.2, -hy - 0.021, 0.262), X, Zz, 0, 0.19, 0.02, INK, 'body')
        for sx in (1, -1):
            o = V((sx * (W / 2 + 0.0105), -0.0, 0.33)); e = V((0, sx, 0)); g = [(-0.05, 0.1), (0.05, 0.1), (0.045, 0.04), (0.012, 0.0), (0.01, -0.06), (0.04, -0.075), (-0.04, -0.075), (-0.01, -0.06), (-0.012, 0.0), (-0.045, 0.04)]
            f = [(0, 9, 8, 3, 2, 1), (8, 7, 4, 3), (7, 6, 5, 4)]; m.mesh([o + e * a + V((0, 0, b)) for a, b in g], f, TAPE, 'body', 'paper', 30)
    # ---- the mouth: gums round both rims, a wet dark floor
    for (z, bn, sg, dy) in ((Z1 - 0.022, 'body', 1, 0.0), (Z1 + 0.012, 'lid', -1, 0.0)):
        P_ = [(-0.4, 0.2), (-0.415, 0.0), (-0.41, -0.2), (-0.33, -0.285), (-0.15, -0.3), (0.0, -0.302), (0.15, -0.3), (0.33, -0.285), (0.41, -0.2), (0.415, 0.0), (0.4, 0.2)]
        m.ctube([(x, y, z) for x, y in P_], [0.036, 0.042, 0.046, 0.05, 0.043, 0.046, 0.043, 0.05, 0.046, 0.042, 0.036], [GUM, GUM, light(GUM, 0.1), GUM, light(GUM, 0.15), GUM, light(GUM, 0.15), GUM, light(GUM, 0.1), GUM, GUM], bn, n=7, sub=2, mat='gloss', ridge=lambda u: 1 + 0.07 * math.sin(u * 120), tint=0.0)
        n = 9 if sg > 0 else 10
        for k in range(n):
            x = lerp(-0.345, 0.345, k / (n - 1)); L = (0.105 if k % 2 else 0.07) * (1.25 if k in (1, n - 2) else 1); L *= 0.9 + 0.25 * rnd.random()
            m.claw((x, -0.322 - 0.012 * (1 - (x / 0.4) ** 2), z + sg * 0.012), (0.12 * (rnd.random() - 0.5), -0.1, sg), L, 0.028 + 0.004 * rnd.random(), bn, curve=0.12, n=6, up=(0, 1, 0))
        for sx in (1, -1):
            for k in range(3):
                m.claw((sx * 0.42, -0.18 + 0.13 * k, z + sg * 0.012), (sx * 0.1, 0, sg), 0.062 + 0.012 * (k % 2), 0.024, bn, curve=0.1, n=5, up=(-sx, 0, 0))
    m.box((0, 0.0, Z1 + 0.013), (W - 0.06, D - 0.02, 0.012), dark(GUMD, 0.75), 'lid', bevel=0.003, mat='hide')
    m.ell((0, 0, 0.42), (0.43, 0.31, 0.12), GUMD, 'body', fuse=None, mat='gloss', sub=3); m.ell((0, 0.02, Z1 + 0.012), (0.42, 0.3, 0.018), dark(GUMD, 0.8), 'lid', fuse=None, mat='hide', sub=2)
    # ---- eyes: on short stalks inside the box, looking out over the teeth
    for sx, r, dz in ((1, 0.108, 0.0), (-1, 0.086, -0.012)):
        c = V((sx * 0.165, 0.0, 0.655 + dz)); m.ctube([(sx * 0.14, 0.1, 0.42), (sx * 0.16, 0.06, 0.55), c + V((0, 0.02, -0.04))], [0.06, 0.05, r * 0.8], [GUMD, GUM, GUM], 'eyes', n=8, sub=2, mat='gloss', tint=0.0)
        m.orb(c, r, (sx * 0.12, -1, 0.3), 'eyes', iris='#ffc21e', white=C('#fbeecb'), pupil=0.5, iris_r=0.8, slit=0.62, glow=True, lid=GUM, lid_open=34 if sx > 0 else 48, lid_tilt=20, lidbone='lids', n=11, lid_mat='gloss')
    # ---- tongue
    TG = [(0, 0.02, 0.5), (0.0, -0.16, 0.545), (0.01, -0.34, 0.6), (0.03, -0.47, 0.53), (0.05, -0.52, 0.38), (0.07, -0.55, 0.24)]
    m.ctube(TG, [0.08, 0.095, 0.1, 0.1, 0.088, 0.03], [GUMD, TONG, light(TONG, 0.1), light(TONG, 0.18), light(TONG, 0.12), TONG], bones=['tongue1', 'tongue1', 'tongue2', 'tongue2', 'tongue3', 'tongue3'], n=10, sub=3, squash=(1.0, 0.34), mat='gloss', tint=0.0)
    m.ctube([V(p) + V((0, -0.0 if i < 3 else -0.034, 0.036 if i < 3 else 0.005)) for i, p in enumerate(TG[1:5], 1)], [0.012, 0.016, 0.014, 0.004], dark(TONG, 0.62), bones=['tongue1', 'tongue2', 'tongue2', 'tongue3'], n=4, sub=3, mat='gloss', tint=0.0)
    with m.keep():          # packing straw and one bubble-wrapped regret
        for k in range(15):
            a = rnd.random() * math.tau; x, y = math.cos(a) * 0.35 * (0.6 + 0.4 * rnd.random()), math.sin(a) * 0.2 + 0.02; d = V((-x * 0.8 + 0.4 * (rnd.random() - 0.5), -y * 0.7 - 0.08, 0.05 * rnd.random() + 0.01))
            m.shard((x, y, 0.54), d, (0, 0, 1), 0.2 + 0.12 * rnd.random(), 0.011, 0.006, 'quill', [C('#e8c25a'), C('#d8a83c'), C('#f2d684')][k % 3], 'body', mat='paper', curl=0.5, bend=0.5 * (rnd.random() - 0.5), closed=True)
    # ---- feet: four paws that came with the box
    for sx in (1, -1):
        for nm, y, ay in (('leg' + ('FL' if sx > 0 else 'FR'), -0.23, -0.27), ('leg' + ('BL' if sx > 0 else 'BR'), 0.22, 0.2)):
            x = sx * 0.33
            m.leg(nm, (x, y, 0.23), (x + sx * 0.05, y + (0.06 if y > 0 else 0.03), 0.145), (x + sx * 0.02, ay, 0.07))
            m.ctube([(x, y, 0.24), (x + sx * 0.05, y + 0.03, 0.15), (x + sx * 0.02, ay, 0.07)], [0.08, 0.075, 0.06], [FOOT, FOOT, light(FOOT, 0.1)], bones=[nm, nm + '2', nm + '3'], n=8, sub=2, mat='hide')
            m.ell((x + sx * 0.02, ay - 0.035, 0.05), (0.09, 0.105, 0.05), FOOT, nm + '3', fuse=None, mat='hide', sub=2)
            for k in (-1, 0, 1):
                m.ell((x + sx * 0.02 + k * 0.052, ay - 0.105 + 0.014 * abs(k), 0.038), (0.032, 0.05, 0.036), light(FOOT, 0.12), nm + '3', fuse=None, mat='hide', sub=1); m.claw((x + sx * 0.02 + k * 0.054, ay - 0.14 + 0.014 * abs(k), 0.036), (k * 0.15, -1, 0.05), 0.066, 0.02, nm + '3', n=5, curve=0.5)
    # ---------------------------------------------------------------- motion
    m.spring('tongue2', (0.05, -0.5, 0.36), f=3.0, damp=0.25, limit=40); m.spring('tongue3', (0.07, -0.55, 0.2), f=2.6, damp=0.2, limit=50)
    shut = lambda k: {'lid': P(rot=(-3 - 33 * (1 - k), 0, 0)), 'eyes': P(loc=(0, 0.02 * k, -0.11 * k), s=(1, 1, 1 - 0.42 * k)), 'tongue1': P(loc=(0, 0.2 * k, -0.05 * k), rot=(-8 * k, 0, 0), s=(1, 1 - 0.25 * k, 1 - 0.5 * k))}

    def idle(t):            # pretends to be furniture for a moment, then cannot help itself
        k = pulse(t, 0.55, 0.62, 0.8, 0.86); lick = pulse(t, 0.12, 0.2, 0.42, 0.5); br = sn(t * 2); pk = bump(t, 0.68, 0.72, 0.78)
        q = shut(0.62 * k - 0.12 * pk)
        return merge(q, {'body': P(loc=(0, 0, 0.006 * br - 0.02 * k), rot=(0, 0, 2 * sn(t))), 'lid': P(rot=(-3 * br * (1 - k), 0, 0)), 'eyes': P(rot=(0, 0, 14 * sn(t * 2, 0.1) * (1 - k))), 'tongue2': P(rot=(4 * sn(t * 2), 0, 30 * lick * sn((t - 0.12) * 2.6))), 'tongue3': P(rot=(-26 * lick, 0, 26 * lick * sn((t - 0.16) * 2.6)))}, lids(t, 0.08, 0.5, 0.92, deg=88))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # gallops like a coffee table
        F, H = [('legFL', 0.0), ('legFR', 0.18)], [('legBL', 0.5), ('legBR', 0.66)]
        g = merge(gait(t, F, 0.4, 0.34, 0.09, arm=(0.08, 0.05)), gait(t, H, 0.4, 0.34, 0.09, arm=(0.08, 0.05))); k = sn(t, 0.1); a = 0.5 + 0.5 * sn(t, 0.42)
        return merge(g, shut(0.45 - 0.4 * a), {'body': P(loc=(0, 0, 0.035 + 0.045 * sn(t, 0.42)), rot=(-10 * k, 3 * sn(t), 0)), 'tongue2': P(rot=(-16 * a, 0, 8 * sn(t))), 'tongue3': P(rot=(-20 * a, 0, 0))})
    m.clip('move', 0.5, move, True)

    def attack(t):          # throws its head back, all of it, and slams
        w = pulse(t, 0.0, 0.18, 0.24, 0.31); k = snap(t, 0.25, 0.34) * (1 - seg(t, 0.52, 1.0)); b2 = bump(t, 0.42, 0.48, 0.56)
        return merge({'body': P(loc=(0, 0.1 * w - 0.26 * k, 0.05 * w), rot=(-20 * w + 15 * k, 0, 0)), 'lid': P(rot=(-36 - 42 * w + 32 * k - 12 * b2, 0, 0)), 'eyes': P(loc=(0, 0, 0.03 * w - 0.1 * k), s=(1 + 0.06 * w, 1, 1 + 0.12 * w - 0.4 * k)), 'tongue1': P(loc=(0, 0.02 * w + 0.12 * k, 0), rot=(-20 * w - 4 * k, 0, 0), s=(1, 1 + 0.2 * w - 0.2 * k, 1 - 0.4 * k)), 'tongue2': P(rot=(-24 * w, 0, 12 * w)), 'tongue3': P(rot=(-30 * w, 0, 0)), 'lids': P(rot=(-10 * w, 0, 0))},
                     {'#legFL': P(loc=(0, 0.03 * w - 0.16 * k, 0.12 * w + 0.03 * bump(t, 0.2, 0.27, 0.34))), '#legFR': P(loc=(0, 0.03 * w - 0.13 * k, 0.09 * w + 0.03 * bump(t, 0.2, 0.27, 0.34)))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0)); r = math.sin(t * 30) * (1 - t) * 0.4
        return merge(shut(0.85 * k), {'body': P(loc=(0.02 * k, 0.07 * k, -0.03 * k), rot=(-9 * k, 5 * k + 3 * r, 6 * k)), 'lid': P(rot=(-9 * r, 0, 0)), 'lids': P(rot=(86 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # slams shut, coughs once, and goes back to being a crate with its tongue out
        c = seg(t, 0.0, 0.14); co = bump(t, 0.3, 0.38, 0.5); dr = seg(t, 0.44, 0.58); b = bump(t, 0.57, 0.64, 0.74); fi = bump(t, 0.78, 0.84, 0.92)
        k = c * (1 - 0.75 * co)
        p = merge(shut(k), {'body': P(loc=(0, 0.02 * co, 0.02 * bump(t, 0.05, 0.14, 0.24) - 0.185 * dr + 0.03 * b), rot=(-6 * co + 2 * dr, 5 * bump(t, 0.1, 0.18, 0.28) + 3 * dr, 7 * dr)), 'lids': P(rot=(96 * dr, 0, 0))})
        p['lid'] = P(rot=(-3 - 33 * (1 - k) * (1 - dr) - 15 * dr - 10 * b - 3 * fi, 0, 0)); p['tongue1'] = P(loc=(0, 0.2 * k * (1 - dr) + 0.03 * dr, -0.05 * k + 0.05 * dr), rot=(-4 * dr, 0, 0), s=(1, 1, 1 - 0.5 * k * (1 - dr) - 0.3 * dr)); p['tongue2'] = P(rot=(4 * dr, 0, 12 * dr)); p['tongue3'] = P(rot=(-60 * dr - 10 * fi, 0, 20 * dr))
        for nm, sx, fr in (('legFL', 1, 1), ('legFR', -1, 1), ('legBL', 1, 0), ('legBR', -1, 0)):
            q = seg(t, 0.4, 0.58); p['#' + nm] = P(loc=(sx * 0.17 * q, (-0.06 if fr else 0.07) * q, 0.0), rot=(0, 0, -sx * -28 * q))
        return p
    m.clip('death', 1.1, death, False)
