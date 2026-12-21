"""Shared pieces for the bld_b buildings: doors, windows, lanterns, price tags, tins, crates, plants, rope."""
import math
from mathutils import Vector
from bld_b_kit import P, tau, mix, srgb, nz, sstep, clamp

IRON = P('srf_iron', '#4a4a52', alt='#6b5a50', grad=(0.9, 1.1), dirt=0.2)
DARK = P('srf_timber', '#1c1512', grad=(1, 1), dirt=0, jit=0)
PAPER = P('srf_timber', '#f2ead2', alt='#e2d2a8', dirt=0.1, grad=(0.95, 1.05))


def arch(w, h, n=8, flat=1.0):
    """Outline of a round-topped opening in x, z: up the left side, over, and down the right."""
    r = w / 2
    zc = h - r * flat
    return [(-r, 0)] + [(-r * math.cos(math.pi * i / n), zc + r * flat * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(r, 0)]


def arch_h(x, w, h, flat=1.0):
    r = w / 2
    return h - r * flat + r * flat * math.sqrt(max(0, 1 - (x / r) ** 2))


def door(b, wood, frame, iron=IRON, w=1.05, h=2.05, n=4, depth=0.1, fr=0.17, flat=1.0, frame_on=True, knob='#d8a23a', swing=0, straps=True, window=None):
    """A plank door in the x-z plane facing -y, sill at the origin."""
    b.ngon([(x, 0.05, z) for x, z in arch(w * 1.04, h * 1.02, 8, flat)], DARK, out=(0, -1, 0))
    pw = w / n
    for i in range(n):
        x = -w / 2 + pw * (i + 0.5)
        hh = min(arch_h(x - pw * 0.42, w, h, flat), arch_h(x + pw * 0.42, w, h, flat))
        ha, hb = arch_h(min(max(x - pw * 0.46, -w / 2), w / 2), w, h, flat), arch_h(min(max(x + pw * 0.46, -w / 2), w / 2), w, h, flat)
        d = depth * (0.8 + 0.4 * b.rnd.random())
        a0, a1 = x - pw * 0.47, x + pw * 0.47
        pts = [(a0, 0.02), (a1, 0.02), (a1, hb - 0.02), (a0, ha - 0.02)]
        pin = [(a0 + .02, 0.03), (a1 - .02, 0.03), (a1 - .02, hb - 0.05), (a0 + .02, ha - 0.05)]
        rings = ([(p[0], -d * 0.55, p[1]) for p in pts], [(p[0], -d, p[1]) for p in pin])
        b.surf(4, 1, lambda u, v: rings[round(v)][round(u * 4) % 4], wood, cu=True, out=(x, 1, h / 2))
        b.ngon([(p[0], -d, p[1]) for p in pin], wood.but(jit=0.14), out=(0, -1, 0), uvd=(0, 0, 1))
    if straps:
        for z in (h * 0.2, h * 0.66):
            b.beam((-w * 0.47, -depth * 1.25, z), (w * 0.36, -depth * 1.25, z), 0.05, 0.1, iron, bev=0.012, up=(0, 0, 1), taper=0.6)
    with b.at((w * 0.3, -depth * 1.2, h * 0.47), rot=(90, 0, 0)):
        b.lathe([(0.05, 0), (0.075, 0.05), (0.05, 0.1), (0, 0.11)], P(iron.mat, knob, dirt=0, jit=0, grad=(0.9, 1.2)), seg=7, out=(0, 0, -1))
    if window:
        with b.at((0, -depth * 1.1, h * 0.72)):
            round_window(b, 0.15, frame, window, bars=False, seg=8, t=0.05)
    if frame_on:
        pts = arch(w + fr, h + fr * 0.5, 7, flat)
        b.sweep(b.rect(fr, 0.26, 0.04), [(x, -0.04, z) for x, z in pts], frame, up=(0, -1, 0), wob=0.02)


def round_window(b, r, frame, glow, bars=True, seg=12, t=0.09, depth=0.14, squash=1.0):
    """A round window facing -y at the origin: a lit pane, a chunky ring, two bars."""
    ring = [(math.cos(tau * i / seg) * r, 0, math.sin(tau * i / seg) * r * squash) for i in range(seg + 1)]
    b.ngon([(p[0], -depth * 0.35, p[2]) for p in ring[:-1]], P(glow, '#ffffff'), out=(0, -1, 0))
    b.sweep(b.rect(t, depth, 0), ring, frame, up=(0, -1, 0), caps=(False, False))
    if bars:
        b.beam((0, -depth * 0.42, -r * squash), (0, -depth * 0.42, r * squash), 0.045, 0.05, frame, bev=0, up=(0, -1, 0), caps=(False, False))
        b.beam((-r, -depth * 0.42, 0), (r, -depth * 0.42, 0), 0.045, 0.05, frame, bev=0, up=(0, -1, 0), caps=(False, False))


def arch_window(b, w, h, frame, glow, bars=(1, 2), sill=True, t=0.09, flat=1.0, n=6, depth=0.14):
    pts = arch(w, h, n, flat)
    b.ngon([(x, -depth * 0.3, z) for x, z in pts], P(glow, '#ffffff'), out=(0, -1, 0))
    b.sweep(b.rect(t, depth, 0), [(x, 0, z) for x, z in pts], frame, up=(0, -1, 0), caps=(False, False))
    for i in range(bars[0]):
        x = -w / 2 + w * (i + 1) / (bars[0] + 1)
        b.beam((x, -depth * 0.4, 0), (x, -depth * 0.4, arch_h(x, w, h, flat)), 0.045, 0.05, frame, bev=0, up=(0, -1, 0), caps=(False, False))
    for i in range(bars[1]):
        z = (h - w * 0.3) * (i + 1) / (bars[1] + 0.6)
        b.beam((-w / 2, -depth * 0.4, z), (w / 2, -depth * 0.4, z), 0.04, 0.05, frame, bev=0, up=(0, -1, 0), caps=(False, False))
    if sill:
        b.box((w + 0.26, depth + 0.16, 0.09), (0, -0.05, -0.05), frame, bev=0.02)


def price_tag(b, w=0.9, h=0.5, paper=PAPER, ink=None, num=None, string=None):
    """A swing tag in the x-z plane facing -y, hung from its punched corner at the origin (it hangs down)."""
    ink = ink or P(paper.mat, '#a83226', dirt=0, jit=0)
    pts = [(-w * 0.5, -h - 0.16), (w * 0.5, -h - 0.16), (w * 0.5, -0.24), (w * 0.24, -0.02), (-w * 0.24, -0.02), (-w * 0.5, -0.24)]
    with b.at((0, 0, 0), rot=(90, 0, 0)):
        b.slab(pts, -0.03, 0.03, paper, bev=0.015)
    b.ngon([(math.cos(tau * i / 7) * 0.05, -0.035, -0.13 + math.sin(tau * i / 7) * 0.05) for i in range(7)], DARK.but(mat=paper.mat), out=(0, -1, 0))
    if num:
        with b.at((0, -0.03, -h * 0.5 - 0.17)):
            b.text(num, min(h * 0.72, w * 1.62 / len(num)), 0.02, ink, bold=0.012)
    else:
        for z, ww in ((-0.34, 0.7), (-0.5, 0.45)):
            if -z < h + 0.1:
                b.ngon([(-w * ww / 2, -0.034, z), (w * ww / 2, -0.034, z), (w * ww / 2, -0.034, z - 0.07), (-w * ww / 2, -0.034, z - 0.07)], ink, out=(0, -1, 0))


def tin(b, r, h, label, metal, z=0.0, seg=12, lid=True, bite=False):
    """A food tin standing at the origin: rims, a ridged body and its paper label."""
    b.lathe([(r, 0), (r * 1.05, 0.02), (r * 1.05, 0.06), (r * 0.98, 0.08), (r * 0.98, h - 0.08), (r * 1.05, h - 0.06), (r * 1.05, h - 0.02), (r * 0.94, h)], metal, seg=seg, loc=(0, 0, z))
    b.lathe([(r * 1.0, h * 0.2), (r * 1.015, h * 0.22), (r * 1.015, h * 0.78), (r * 1.0, h * 0.8)], label, seg=seg, loc=(0, 0, z))
    if lid:
        b.disc(r * 0.94, (0, 0, z + h - 0.03), metal, seg=seg)


def lantern(b, metal, glow, s=1.0, seg=6, drop=0.0, cap=None):
    """A hanging lantern; the origin is its hook."""
    if drop:
        b.tube([(0, 0, 0), (0, 0, -drop)], 0.015 * s, metal, seg=4, caps=(False, False))
    with b.at((0, 0, -drop), scale=s):
        b.lathe([(0.0, 0.0), (0.05, -0.04), (0.17, -0.13), (0.19, -0.17), (0.12, -0.18)], cap or metal, seg=seg, out=(0, 0, -0.4), crease=30)
        b.lathe([(0.11, -0.17), (0.145, -0.28), (0.12, -0.42)], P(glow, '#fff'), seg=seg)
        b.lathe([(0.10, -0.41), (0.15, -0.43), (0.12, -0.49), (0, -0.51)], metal, seg=seg, out=(0, 0, -0.3), crease=30)


def crate(b, wood, w=0.6, d=0.45, h=0.4, fill=None, slats=2, bars=True):
    """An open slatted crate on the floor at the origin."""
    t = 0.04
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((0.06, 0.06, h), (sx * (w / 2 - .03), sy * (d / 2 - .03), h / 2), wood, bev=0.0, axis='z', caps=(False, True))
    sh = h / slats
    for i in range(slats):
        z = sh * (i + 0.5)
        for sy in (-1, 1):
            b.box((w, t, sh * 0.78), (0, sy * d / 2, z), wood, bev=0.0)
        for sx in (-1, 1):
            b.box((t, d, sh * 0.78), (sx * w / 2, 0, z), wood, bev=0.0)
    if fill:
        b.surf(4, 3, lambda u, v: ((u - .5) * w * .94, (v - .5) * d * .94, h * 0.72 + 0.14 * h * (nz((u * 5, v * 5, 1), 2.0, 3) * 2 - .6)), fill, out='up')


def produce(b, paint, n, box, r=0.1, z=0.0, seg=6):
    """A heap of round goods in box (x0, y0, x1, y1)."""
    x0, y0, x1, y1 = box
    for i in range(n):
        x, y = b.rnd.uniform(x0, x1), b.rnd.uniform(y0, y1)
        rr = r * b.rnd.uniform(0.85, 1.15)
        p = paint[i % len(paint)] if isinstance(paint, (list, tuple)) else paint
        b.lathe([(rr * 0.9, -rr * 0.1), (rr * 0.8, rr * 0.55), (0, rr * 0.95)], p, seg=seg, loc=(x, y, z + rr * 0.2 + b.rnd.random() * rr * 0.7), crease=80)


def sack(b, cloth, r=0.3, h=0.6, tie=None):
    b.lathe([(r * 0.86, 0), (r * 1.05, h * 0.16), (r, h * 0.5), (r * 0.62, h * 0.78), (r * 0.26, h * 0.86), (r * 0.42, h), (0, h * 0.93)], cloth, seg=9,
            mod=lambda a, rr, z: (rr * (1 + 0.07 * math.sin(a * 3 + 1)), z), crease=80)
    if tie:
        b.lathe([(r * 0.3, h * 0.82), (r * 0.36, h * 0.86), (r * 0.3, h * 0.9)], tie, seg=7)


def barrel(b, wood, iron, r=0.34, h=0.85, top=None, seg=12):
    b.lathe([(r * 0.82, 0), (r, h * 0.35), (r, h * 0.65), (r * 0.84, h), (r * 0.74, h), (r * 0.72, h - 0.06)], wood, seg=seg, mod=lambda a, rr, z: (rr, z))
    for z in (0.14, 0.86):
        q = r * (0.9 if z < .5 else 0.91)
        b.lathe([(q + 0.012, h * z - 0.05), (q + 0.035, h * z - 0.04), (q + 0.035, h * z + 0.04), (q + 0.012, h * z + 0.05)], iron, seg=seg)
    b.disc(r * 0.76, (0, 0, h - 0.05), top or wood, seg=seg)


def stones(b, paint, ring, r=0.24, h=0.6, sub=1):
    """Foundation boulders at (x, y) points."""
    for i, (x, y) in enumerate(ring):
        q = r * b.rnd.uniform(0.75, 1.3)
        b.blob(q, (x, y, q * 0.25), paint, scale=(1.15, 0.95, h * b.rnd.uniform(1.0, 1.5)), sub=sub, amp=0.16, rot=(0, 0, b.rnd.uniform(0, 180)), crease=38)


def mound(b, r, loc, paint, h=0.3, seg=9, sq=(1, 1)):
    """A soft clump (moss, snow, earth) lying on something."""
    ph = b.rnd.random() * 6
    b.lathe([(r, -0.06), (r * 0.93, h * 0.45), (r * 0.6, h * 0.88), (0, h)], paint, seg=seg, loc=loc, squash=sq, crease=85,
            mod=lambda a, rr, z: (rr * (1 + 0.2 * math.sin(2 * a + ph) + 0.12 * math.sin(3 * a - ph * 2)), z))


def rope(b, a, c, sag, paint, r=0.03, n=6, seg=5):
    a, c = Vector(a), Vector(c)
    b.tube([a.lerp(c, i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)], r, paint, seg=seg, caps=(False, False))
    return [a.lerp(c, t) - Vector((0, 0, sag * 4 * t * (1 - t))) for t in (0.2, 0.4, 0.6, 0.8)]


def bird(b, paint, beak, s=1.0):
    """A small fat bird sitting at the origin, facing -y."""
    with b.at(scale=s):
        b.blob(0.14, (0, 0, 0.13), paint, scale=(0.9, 1.25, 0.95), sub=1, amp=0.03)
        b.blob(0.09, (0, -0.13, 0.27), paint, sub=1, amp=0.0)
        b.tube([(0, -0.2, 0.27), (0, -0.3, 0.25)], [0.035, 0.005], beak, seg=4, caps=(False, False))
        b.surf(1, 1, lambda u, v: ((u - .5) * (0.08 + .08 * v), 0.12 + v * 0.2, 0.15 + v * 0.05), paint, out='up', thick=0.02)


def drop(b, r, loc, paint, seg=6):
    """A small glowing bead."""
    b.lathe([(0, -r * 1.2), (r * 0.85, -r * 0.5), (r, r * 0.3), (0, r)], paint, seg=seg, loc=loc, crease=85)


def on_wall(b, a, r, z, tilt=0):
    """Transform to a spot on a round wall of radius r at angle a (0 = front), facing out."""
    q = math.radians(a - 90)
    return b.at((math.cos(q) * r, math.sin(q) * r, z), rz=a, rot=(tilt, 0, 0))
