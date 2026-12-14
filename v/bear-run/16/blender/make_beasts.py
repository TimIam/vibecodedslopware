"""The grizzly and the yeti. Both face -Y here (+Z in the game). Body and head are one piece; each limb
is an upper segment with its pivot at the shoulder or hip and a lower segment pivoting at the elbow,
knee or hock, so the game can swing and fold them."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

HORN = srgb(0xd8cdb4)


def claws(n, x, y, z, spread, length, dirv, radius=0.028):
    out = []
    for i in range(n):
        cx = x + (i - (n - 1) / 2) * spread
        p0 = Vector((cx, y, z)); p1 = p0 + Vector(dirv) * length
        c = cyl('claw', radius, p0, p1, 6, r2=0.004); freeze(c); paint(c, HORN, 0.35, 0, 0); out.append(c)
    return out


def limb(name, upper_secs, lower_secs, paw_secs, claw_args, pivot_u, pivot_l, fur_u, fur_l, base, dark, skin=None, k=12, shag_amt=0.03, budget=(150, 200)):
    up = loft(name, upper_secs, k=k); shag(up, shag_amt, 0.14); decimate(up, tris_target=budget[0])
    lo = loft(name + '_lower', lower_secs, k=k); shag(lo, shag_amt, 0.14)
    paw = loft('paw', paw_secs, k=10, axis='y'); subsurf(paw, 1)
    paint(up, base, 0.9, 0, 1.0); paint(lo, base, 0.9, 0, 1.0)
    zt = lower_secs[1][2]
    blend(lo, dark, lambda c: smoothstep(zt, 0.1, c[:, 2]) * 0.8)
    paint(paw, skin or dark, 0.85 if skin is None else 0.6, 0, 1.0 if skin is None else 0.15)
    cl = claws(*claw_args) if claw_args else []
    lo = join([lo, paw] + cl, name + '_lower'); decimate(lo, tris_target=budget[1])
    for o, mat in ((up, fur_u), (lo, fur_l)):
        shade(o); o.data.materials.clear(); o.data.materials.append(mat)
    set_origin(up, pivot_u); set_origin(lo, pivot_l); parent(lo, up)
    up.name = name; lo.name = name + '_lower'
    return up, lo


def bear():
    fur, light, dark, muzzle = srgb(0x4a2f1c), srgb(0x94703f), srgb(0x24150c), srgb(0xa98558)
    fb = fur_material('fur_bear_body', 'y', 60, 6.5, 0.035); fl = fur_material('fur_bear_leg', 'z', 60, 6.5, 0.03)
    # Rump, long back, deep chest, the shoulder hump, then a low-slung neck and head.
    secs = [(0, 1.5, 1.2, .10, .10), (0, 1.42, 1.22, .4, .42), (0, 1.15, 1.28, .58, .56), (0, 0.6, 1.3, .62, .54), (0, 0.0, 1.3, .6, .52),
            (0, -0.5, 1.36, .62, .58), (0, -0.88, 1.42, .6, .64), (0, -1.2, 1.36, .47, .52), (0, -1.48, 1.28, .41, .42), (0, -1.72, 1.22, .4, .37),
            (0, -1.92, 1.14, .32, .28), (0, -2.1, 1.06, .2, .18), (0, -2.32, 1.03, .165, .145), (0, -2.41, 1.03, .09, .08)]
    body = loft('bear_body', secs, k=16, axis='y'); shag(body, 0.045, 0.16)
    paint(body, fur, 0.9, 0, 1.0)
    blend(body, light, lambda c: smoothstep(1.5, 2.0, c[:, 2]) * smoothstep(1.3, -0.6, c[:, 1]) * 0.75)        # grizzled hump and shoulders
    blend(body, dark, lambda c: smoothstep(1.1, 0.78, c[:, 2]) * 0.7)                                         # belly
    blend(body, muzzle, lambda c: smoothstep(-1.9, -2.12, c[:, 1]))
    blend(body, dark, lambda c: smoothstep(-2.06, -2.18, c[:, 1]) * smoothstep(0.99, 0.93, c[:, 2]) * 0.9)      # mouth line
    decimate(body, tris_target=1500)
    bits = []
    for sx in (-1, 1):
        ear = ball('ear', .13, (sx * .3, -1.6, 1.6), (1, .45, 1), 10, 7); freeze(ear); paint(ear, fur, 0.9, 0, 1.0)
        blend(ear, muzzle, lambda c: (c[:, 1] < -1.62) * 0.8); bits.append(ear)
        eye = ball('eye', .036, (sx * .2, -1.925, 1.27), (1, 1, 1), 8, 6); freeze(eye); paint(eye, (0.008, 0.006, 0.005), 0.12, 0, 0); bits.append(eye)
    nose = ball('nose', .075, (0, -2.39, 1.07), (1.1, .8, .8), 10, 7); freeze(nose); paint(nose, (0.012, 0.01, 0.01), 0.3, 0, 0); bits.append(nose)
    tail = ball('tail', .13, (0, 1.47, 1.32), (1, 1, 1), 8, 6); freeze(tail); paint(tail, fur, 0.9, 0, 1.0); bits.append(tail)
    body = join([body] + bits, 'bear_body'); shade(body); body.data.materials.clear(); body.data.materials.append(fb)
    legs = []
    for sx, tag in ((-1, 'L'), (1, 'R')):
        x = sx * .4
        legs.append(limb(f'bear_legF{tag}',
            [(x, -.85, 1.62, .1, .14), (x, -.85, 1.5, .22, .28), (x, -.85, 1.3, .27, .33), (x, -.87, 1.05, .24, .27), (x, -.88, .85, .2, .22), (x, -.88, .76, .1, .12)],
            [(x, -.88, .92, .1, .1), (x, -.88, .82, .2, .21), (x, -.9, .5, .18, .19), (x, -.92, .24, .175, .185), (x, -.93, .12, .11, .12)],
            [(x, -.72, .1, .08, .06), (x, -.8, .12, .19, .12), (x, -1.0, .11, .22, .11), (x, -1.16, .09, .21, .085), (x, -1.25, .07, .12, .05)],
            (4, x, -1.2, .07, .09, .14, (0, -1, -0.35)), (x, -.85, 1.3), (x, -.88, .82), fl, fl, fur, dark))
    for sx, tag in ((-1, 'L'), (1, 'R')):
        x = sx * .4
        legs.append(limb(f'bear_legH{tag}',
            [(x, .95, 1.62, .1, .16), (x, .95, 1.52, .24, .36), (x, .95, 1.28, .32, .44), (x, .93, 1.0, .27, .32), (x, .9, .82, .21, .23), (x, .9, .74, .1, .12)],
            [(x, .9, .9, .1, .1), (x, .9, .8, .2, .22), (x, .93, .5, .17, .19), (x, .95, .24, .17, .18), (x, .95, .12, .11, .12)],
            [(x, 1.14, .1, .08, .06), (x, 1.06, .12, .19, .12), (x, .86, .11, .22, .11), (x, .68, .09, .21, .085), (x, .6, .07, .12, .05)],
            (4, x, .64, .07, .09, .13, (0, -1, -0.35)), (x, .95, 1.3), (x, .9, .8), fl, fl, fur, dark))
    root = empty('bear'); inner = empty('bear_inner'); parent(inner, root)
    set_origin(body, (0, 0, 0)); parent(body, inner)
    for up, lo in legs: parent(up, inner)
    meshes = [body] + [o for pair in legs for o in pair]
    return root, inner, meshes


def yeti():
    fur, shade_, skin, dark = srgb(0xe9eef4), srgb(0xa9b9cc), srgb(0x4f6073), srgb(0x1b222b)
    fb = fur_material('fur_yeti_body', 'z', 45, 5.0, 0.05, 0.35); fl = fur_material('fur_yeti_limb', 'z', 45, 5.0, 0.05, 0.35)
    secs = [(0, 0, 1.0, .2, .16), (0, 0, 1.15, .58, .44), (0, 0, 1.6, .72, .54), (0, -.03, 2.1, .88, .62), (0, -.07, 2.5, .95, .62), (0, -.1, 2.82, .78, .52),
            (0, -.14, 3.02, .47, .43), (0, -.17, 3.25, .43, .43), (0, -.16, 3.5, .34, .35), (0, -.13, 3.68, .17, .17), (0, -.12, 3.74, .06, .06)]
    body = loft('yeti_body', secs, k=16); shag(body, 0.1, 0.17)
    paint(body, fur, 0.92, 0, 1.0)
    blend(body, shade_, lambda c: smoothstep(1.9, 1.2, c[:, 2]) * 0.55 + smoothstep(0.0, 0.5, c[:, 1]) * 0.2)
    decimate(body, tris_target=1500)
    bits = []
    face = ball('face', .27, (0, -.5, 3.2), (1.0, .42, .95), 14, 10); freeze(face); paint(face, skin, 0.6, 0, 0.1); bits.append(face)
    brow = ball('brow', .12, (0, -.56, 3.36), (2.3, .9, .7), 12, 8); freeze(brow); shag(brow, 0.03, 0.1, 0); paint(brow, fur, 0.92, 0, 1.0); bits.append(brow)
    for sx in (-1, 1):
        eye = ball('eye', .045, (sx * .13, -.61, 3.27), (1, 1, 1), 8, 6); freeze(eye); paint(eye, (0.01, 0.02, 0.03), 0.1, 0, 0); bits.append(eye)
        fang = cyl('fang', .028, (sx * .075, -.61, 3.03), (sx * .08, -.63, 3.14), 6, r2=.004); freeze(fang); paint(fang, HORN, 0.3, 0, 0); bits.append(fang)
    mouth = ball('mouth', .1, (0, -.58, 3.06), (1.25, .5, .5), 10, 6); freeze(mouth); paint(mouth, (0.02, 0.008, 0.01), 0.5, 0, 0); bits.append(mouth)
    nose = ball('nose', .05, (0, -.63, 3.17), (1.3, .7, .8), 8, 6); freeze(nose); paint(nose, dark, 0.4, 0, 0); bits.append(nose)
    body = join([body] + bits, 'yeti_body'); shade(body); body.data.materials.clear(); body.data.materials.append(fb)
    limbs = []
    for sx, tag in ((-1, 'L'), (1, 'R')):                                                           # arms first: the game's "front legs"
        x = sx * .98
        limbs.append(limb(f'yeti_arm{tag}',
            [(x - sx * .1, -.05, 2.88, .1, .12), (x, -.05, 2.8, .22, .25), (x, -.05, 2.6, .3, .32), (x, -.05, 2.2, .25, .26), (x, -.05, 1.9, .2, .21), (x, -.05, 1.82, .1, .1)],
            [(x, -.05, 1.98, .12, .12), (x, -.05, 1.88, .22, .23), (x, -.08, 1.5, .2, .2), (x, -.1, 1.25, .18, .18), (x, -.1, 1.16, .1, .1)],
            [(x, .08, 1.02, .09, .1), (x, 0, 1.03, .17, .19), (x, -.12, 1.0, .2, .2), (x, -.24, .96, .18, .15), (x, -.32, .93, .09, .07)],
            (4, x, -.3, .9, .085, .17, (0, -0.5, -1), 0.03), (x, -.05, 2.6), (x, -.05, 1.88), fl, fl, fur, shade_, skin=skin, shag_amt=0.07))
    for sx, tag in ((-1, 'L'), (1, 'R')):
        x = sx * .42
        limbs.append(limb(f'yeti_leg{tag}',
            [(x, 0, 1.55, .1, .12), (x, 0, 1.48, .26, .27), (x, 0, 1.3, .34, .36), (x, 0, 1.0, .28, .3), (x, 0, .76, .22, .24), (x, 0, .68, .1, .1)],
            [(x, 0, .82, .12, .12), (x, 0, .72, .23, .25), (x, 0, .42, .2, .22), (x, 0, .22, .19, .2), (x, 0, .12, .1, .1)],
            [(x, .22, .1, .08, .07), (x, .12, .12, .2, .12), (x, -.1, .11, .23, .11), (x, -.32, .09, .22, .085), (x, -.45, .07, .12, .05)],
            (4, x, -.4, .07, .095, .14, (0, -1, -0.3), 0.03), (x, 0, 1.3), (x, 0, .72), fl, fl, fur, shade_, skin=skin, shag_amt=0.07))
    root = empty('yeti'); inner = empty('yeti_inner'); parent(inner, root)
    set_origin(body, (0, 0, 0)); parent(body, inner)
    for up, lo in limbs: parent(up, inner)
    meshes = [body] + [o for pair in limbs for o in pair]
    return root, inner, meshes


def main():
    which = [a for a in sys.argv if a in ('bear', 'yeti')] or ['bear', 'yeti']
    for name in which:
        reset()
        root, inner, meshes = bear() if name == 'bear' else yeti()
        finish(meshes, name, 1024, ao=0.5, orm=True)
        if '--preview' in sys.argv:
            sheet(os.path.join(TMP, f'pv_{name}.png'), [meshes], az=(40, 140, 250), res=560, el=12)
        export_glb(name, meshes + [root, inner], quality=86)

main()
