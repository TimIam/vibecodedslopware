# The other limb styles in the real look: hooves, talons, tentacles. build_fn(B, paw) is called once per paw for
# four, six and eight legs (docs/boss-rig.md 2.4); everything scales by paw.s. Tentacles replace the whole leg
# (blender/boss_parts/tail_limbs.py names them in HIDES_LEGS).

import math
import random

import numpy as np
from mathutils import Vector

from . import kit as K
from .kit import V, lerp, smooth01, noise3, Ell, Box, ivory


# ------------------------------------------------------------------------------------------------ hooves

def _hoof_half(g):
    """The outer half of a cloven hoof at size 1: the paw's middle at the origin, +x ahead, the ground at z = 0."""
    g.add(Ell((1.0, 1.02, 0.8), (2.05, 1.05, 1.6), (0, -12, 0)), 0.0)          # the wall, leaning forward
    g.add(Ell((2.45, 0.8, 0.42), (0.85, 0.62, 0.5)), 0.45)                     # the toe
    g.add(Ell((-0.6, 1.05, 0.62), (0.95, 0.88, 0.72)), 0.4)                    # the heel's bulb
    g.cut(Box((1.0, -0.95, 1.0), (4.5, 1.05, 3.0), 0.12), 0.1)                 # the cleft: a flat inner face
    g.cut(Ell((2.3, 0.0, 0.2), (1.4, 0.5, 0.9)), 0.2)                          # the cleft opens at the toe
    g.cut(Box((0.6, 1.0, 3.5), (4.5, 3.0, 1.25), 0.1, rot=(0, 16, 0)), 0.12)   # the coronet: cut on a slant
    g.floor(0.02)


def hooves(B, paw):
    """A cloven hoof over the front of the paw: two heavy horn toes with a cleft between them, the wall leaning
    forward to a blunt toe, a round heel, growth rings round the wall, a pale worn edge at the ground and a pale band
    under the coronet; two dewclaws behind."""
    B.mat('hoof', '#2a2420', 0.6)
    s, c = paw.s, paw.c
    P, F, N = K.sculpt('hoof_half', (-2.0, 0.0, -0.3), (3.7, 2.5, 2.9), 0.075, _hoof_half, (210, 180, 150)[paw.legs],
                       mirror=False)
    W = {paw.bone: 1}

    def col(p, n):
        z = p.z / s
        k = 0.72 + 0.12 * math.sin(z * 11 + 2 * noise3(p, 0.8, 2))            # growth rings
        k *= lerp(1.35, 1.0, smooth01(0.05, 0.45, z))                          # the worn edge at the ground
        k *= lerp(1.0, 1.3, smooth01(1.5, 2.1, z))                             # the pale band under the coronet
        k *= lerp(0.84, 1.05, noise3(p, 1.3, 5))
        k = min(1.0, k)
        return (k, k * 0.97, k * 0.93)
    for kk in (1, -1):
        P2 = np.array([(c.x + p[0] * s, c.y + kk * p[1] * s, p[2] * s) for p in P])
        N2 = N * np.array([1, kk, 1])
        F2 = F if kk > 0 else [(a, cc, b) for a, b, cc in F]
        K.add_mesh(P2, F2, N2, 'hoof', W, col)
        # the dewclaw behind
        a = V(c.x - 1.75 * s, c.y + kk * 0.85 * s, 1.55 * s)
        v, f, ts, ang = K.tube([a + V(0.3 * s, 0, 0.2 * s), a, a + V(-0.45 * s, kk * 0.1 * s, -0.5 * s), a + V(-0.6 * s, kk * 0.12 * s, -0.95 * s)],
                               lambda t, an, i: (0.36 * (1 - t) ** 0.6 + 0.03) * s, 5)
        B.add(v, f, 'hoof', W, lambda i, co, ts=ts: (lambda k: (k, k * 0.97, k * 0.93))(lerp(0.75, 1.0, ts[i])))


# ------------------------------------------------------------------------------------------------ talons

def talons(B, paw):
    """A bird's foot over the paw: long scaled toes fanning forward and outward (and a short one behind), ringed
    with scutes, swollen at the knuckles, each ending in a hooked dark claw worn pale along its top."""
    B.mat('talon', '#e8c86a', 0.7)
    s, out = paw.s, paw.side
    few = paw.legs == 2
    toes = [(-4, 4.7, 1.0), (62, 4.7, 1.0)] if few else [(-14, 4.3, 1.0), (30, 4.5, 1.0), (74, 4.3, 1.0), (176, 2.6, 0.8)]
    base0 = V(paw.c.x + 0.7 * s, paw.c.y + out * 0.35 * s, 0.0)
    W = {paw.bone: 1}
    NS = (7, 6, 7)[paw.legs]
    for adeg, L, th in toes:
        a = math.radians(adeg)
        d = V(math.cos(a), math.sin(a) * out, 0)
        L *= s
        b = base0 + d * 0.6 * s
        if adeg > 120:
            b = V(paw.c.x - 1.3 * s, paw.c.y, 0)
        Z = lambda z: V(0, 0, z * s)       # noqa: E731
        ctrl = [b + Z(1.0), b + d * L * 0.3 + Z(1.2), b + d * L * 0.56 + Z(0.66), b + d * L * 0.76 + Z(0.82)]
        pts, _ = K.resample(ctrl, (8, 6, 7)[paw.legs], 4)

        def rad(t, an, i, th=th):
            r = (0.8 - 0.24 * t) * s * th
            r *= 1.06 if i % 2 else 0.95                                           # scutes
            r *= 1 + 0.2 * math.exp(-((t - 0.4) / 0.1) ** 2) + 0.22 * math.exp(-((t - 0.95) / 0.1) ** 2)    # knuckles
            return r * (1 - 0.12 * max(0.0, -math.sin(an)))                        # flatter underneath
        v, f, ts, ang = K.tube(pts + [pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.3 * s], rad, NS, tip=True, root=True)

        def col(i, co, ts=ts, ang=ang):
            k = (1.0 if (i // NS) % 2 else 0.8) * lerp(0.74, 1.0, smooth01(-0.6, 0.3, math.sin(ang[i])))
            k *= lerp(0.82, 1.0, smooth01(0.1 * s, 0.8 * s, co.z)) * lerp(0.9, 1.04, noise3(co, 2.0, 3))
            return (k, k * 0.97, k * 0.9)
        B.add(v, f, 'talon', W, col)
        e = pts[-1]
        claw = B.catmull([e - d * 0.25 * s, e + d * L * 0.1 + Z(0.12), e + d * L * 0.2 - Z(0.22), e + d * L * 0.25 - Z(0.74)], 3)
        v, f, ts, ang = K.tube(claw, lambda t, an, i: (0.46 * (1 - t) ** 0.8 + 0.03) * s * th * (1 + 0.15 * math.sin(an)), 6, flat=1.1)
        B.add(v, f, 'talon', W, lambda i, co, ts=ts, ang=ang: (lambda k: (k, k * 0.92, k * 0.8))(
            lerp(0.36, 0.5, smooth01(0.0, 0.8, math.sin(ang[i]))) * lerp(1.0, 1.25, smooth01(0.6, 1.0, ts[i]))))


# ------------------------------------------------------------------------------------------------ tentacles

def _wmix(a, b, t):
    keys = set(a) | set(b)
    return {k: lerp(a.get(k, 0.0), b.get(k, 0.0), t) for k in keys}


def tentacles(B, paw):
    """The whole leg as an octopus's arm: buried in the body at the hip, bowing out, down to the ground, then running
    out along it and curling up at the tip. Thick and muscular at the root, tapering; mottled above, paler beneath,
    with two rows of suckers under the half that lies on the ground. Rides up -> low -> paw."""
    B.mat('tentacle', '#93619f', 0.55)
    s, side = paw.s, paw.side
    hip, knee, ankle = paw.hip, paw.knee, paw.ankle
    par, up, low, bone = paw.parent, paw.up, paw.low, paw.bone
    out = V(0, side, 0)
    fore = {'F': 0.62, 'B': -0.62, 'M': 0.0, 'N': 0.3, 'O': -0.3}[paw.pair]
    g = V(fore, side * 0.8, 0).normalized()
    curl = V(g.y * side, -g.x * side, 0) * (1 if fore >= 0 else -1)
    rng = random.Random(sum(ord(ch) for ch in paw.L) * 17 + paw.legs)
    top = hip + (hip - knee).normalized() * 1.7
    gz = 0.8 * s
    A_ = V(ankle.x, ankle.y, 0)
    bow = 1.0 if paw.pair in 'FB' else 0.25
    A_ = A_ + out * 1.3 * bow
    knee = knee.lerp(hip.lerp(V(ankle.x, ankle.y, 0.8), 0.5), 0.45)
    ctrl = [
        (top, {par: 0.6, up: 0.4}, 2.0),
        (hip, {par: 0.15, up: 0.85}, 2.45),
        (hip.lerp(knee, 0.55) + out * 1.0 * bow, {up: 1}, 2.3),
        (knee + out * 2.2 * bow, {up: 0.5, low: 0.5}, 2.1),
        (knee.lerp(ankle, 0.5) + out * 2.2 * bow, {low: 1}, 1.9),
        (A_ + V(0, 0, 1.8 * s) - g * 0.5, {low: 0.55, bone: 0.45}, 1.75),
        (A_ + g * 2.0 * s + curl * 0.5 * s + V(0, 0, 1.3 * s), {bone: 1}, 1.7),
        (A_ + g * 4.2 * s + curl * 1.1 * s + V(0, 0, gz * 1.3), {bone: 1}, 1.5),
        (A_ + g * 6.3 * s - curl * 0.5 * s + V(0, 0, gz * 1.15), {bone: 1}, 1.25),
        (A_ + g * 8.3 * s - curl * 0.4 * s + V(0, 0, gz * 1.0), {bone: 1}, 1.0),
        (A_ + g * 9.9 * s + curl * 1.3 * s + V(0, 0, gz * 1.3), {bone: 1}, 0.8),
        (A_ + g * 10.1 * s + curl * 3.2 * s + V(0, 0, gz * 2.6), {bone: 1}, 0.6),
        (A_ + g * 8.8 * s + curl * 4.1 * s + V(0, 0, gz * 3.8), {bone: 1}, 0.42),
        (A_ + g * 7.7 * s + curl * 3.3 * s + V(0, 0, gz * 3.9), {bone: 1}, 0.28),
    ]
    PER = (3, 2, 2)[paw.legs]
    sides = (10, 8, 7)[paw.legs]
    pts = B.catmull([c[0] for c in ctrl], PER)
    n = len(pts)
    nc = len(ctrl)

    def at(i):
        x = min(nc - 1.001, i / PER)
        j = int(x)
        return _wmix(ctrl[j][1], ctrl[j + 1][1], x - j), lerp(ctrl[j][2], ctrl[j + 1][2], x - j) * s
    # frames whose normal is "up" where the arm lies on the ground and "outwards" where it hangs (so the underside
    # is known all along it)
    fr = []
    for i in range(n):
        tg = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        nn = V(0, 0, 1) + out * 0.5
        nn = (nn - tg * nn.dot(tg))
        if nn.length < 0.05:
            nn = out - tg * out.dot(tg)
        nn.normalize()
        fr.append((tg, tg.cross(nn).normalized(), nn))
    radii = [at(i)[1] for i in range(n)]
    v, f, ts, ang = K.tube(pts, lambda t, a, i: radii[i] * (1 - 0.14 * max(0.0, -math.sin(a)) ** 2) * (1 + 0.03 * math.sin(i * 1.9 + a * 2)),
                           sides, tip=True, root=True, fr=fr)
    ws = [at(min(n - 1, i // sides))[0] for i in range(len(v))]
    ws[-1] = ctrl[0][1]

    def col(i, co):
        under = smooth01(0.2, 0.75, -math.sin(ang[i]))
        k = lerp(0.84, 1.0, under)
        k *= lerp(1.0, lerp(0.52, 1.0, smooth01(0.38, 0.6, noise3(co, 0.55 / s, 7 + paw.index))), 1 - under)     # blotches above
        k *= lerp(0.9, 1.05, noise3(co, 1.8, 2))
        return (k, k * lerp(0.94, 0.88, under), k * lerp(1.0, 0.86, under))
    B.add(v, f, 'tentacle', ws, col)
    # suckers under the part that lies on the ground
    step = 2 if paw.legs < 2 else 3
    for i in range(6 * PER, n - 2, step):
        d, sd, nn = fr[i]
        r = radii[i]
        for q in ((1, -1) if paw.legs < 2 else (1 if (i // step) % 2 else -1,)):
            phi = math.radians(26) * q
            dn = (-nn * math.cos(phi) + sd * math.sin(phi)).normalized()
            c = pts[i] + dn * r * 0.84
            rs = r * 0.3
            vv, ff, rows = K.revolve(c, dn, [(rs, 0.0), (rs * 0.72, 0.11 * r), (0, 0.03 * r)], 5)
            B.add(vv, ff, 'tentacle', ws[min(len(ws) - 1, i * sides)], (1.0, 0.86, 0.84), fix_winding=False)


PARTS = {
    'limbs_1_hooves': hooves,
    'limbs_2_talons': talons,
    'limbs_3_tentacles': tentacles,
}
