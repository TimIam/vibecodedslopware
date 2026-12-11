"""The snowmobile. Faces +Y here (-Z in the game). The hull is one object; each front ski is its own
object pivoting at its spindle so the game can steer them."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

PAINT, BLACK, RUBBER, ALU = srgb(0x1f56c4), (0.018, 0.018, 0.022), (0.012, 0.012, 0.014), (0.6, 0.62, 0.65)


def plate(name, fn, nu, nv, thick):
    V, F = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            V.append(fn(i / nu * 2 - 1, j / nv))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            F.append((a, a + 1, a + nu + 2, a + nu + 1))
    o = mesh_obj(name, V, F)
    m = o.modifiers.new('sol', 'SOLIDIFY'); m.thickness = thick; apply_mods(o)
    return o


def hull():
    parts = []
    hood = loft('hood', [(0, 1.3, .5, .08, .05, 3), (0, 1.22, .52, .26, .13, 3), (0, .9, .57, .37, .2, 3), (0, .5, .63, .41, .25, 3), (0, .22, .67, .38, .27, 3), (0, .08, .66, .3, .24, 3), (0, .0, .62, .18, .14, 3)], k=16, axis='y')
    subsurf(hood, 1)
    paint(hood, PAINT, 0.28, 0.35)
    paint(hood, (0.92, 0.93, 0.95), 0.28, 0.2, mask=lambda c: (np.abs(np.abs(c[:, 0]) - 0.2) < 0.035) & (c[:, 2] > 0.62) & (c[:, 1] > 0.3))   # racing stripes
    paint(hood, BLACK, 0.5, 0, mask=lambda c: (np.abs(c[:, 0]) > 0.3) & (np.abs(c[:, 1] - 0.55) < 0.16) & (c[:, 2] < 0.6))                  # side vents
    parts.append(hood)
    pan = loft('pan', [(0, 1.27, .37, .08, .05, 3), (0, 1.17, .37, .3, .1, 3), (0, .6, .35, .37, .13, 3), (0, .1, .35, .33, .13, 3), (0, -.02, .35, .2, .1, 3)], k=12, axis='y')
    paint(pan, BLACK, 0.55); parts.append(pan)
    seat = loft('seat', [(0, .14, .66, .1, .07, 3), (0, .04, .7, .2, .1, 3), (0, -.3, .72, .21, .1, 3), (0, -.8, .74, .2, .09, 3), (0, -1.05, .78, .19, .1, 3), (0, -1.17, .76, .1, .06, 3)], k=12, axis='y')
    subsurf(seat, 1); paint(seat, BLACK, 0.6, 0, 0.5); parts.append(seat)
    tunnel = box('tunnel', (.5, 1.5, .2), (0, -.5, .54), bevel=.02); paint(tunnel, ALU, 0.4, 0.9); parts.append(tunnel)
    for sx in (-1, 1):
        rb = box('board', (.2, 1.0, .03), (sx * .33, -.22, .34), bevel=.008); paint(rb, BLACK, 0.7); parts.append(rb)
    track = box('track', (.38, 1.62, .27), (0, -.47, .16), bevel=.115, segs=4)
    paint(track, RUBBER, 0.92)
    blend(track, (0.06, 0.06, 0.065), lambda c: (np.sin(c[:, 1] * 62) > 0.2) * 0.9)                                                         # lugs
    parts.append(track)
    flap = box('flap', (.44, .02, .24), (0, -1.3, .3), bevel=.004, rot=(-0.2, 0, 0)); paint(flap, RUBBER, 0.85); parts.append(flap)
    tail = box('tail', (.2, .04, .05), (0, -1.19, .75), bevel=.01); paint(tail, srgb(0xd0201a), 0.3); parts.append(tail)
    ws = plate('windshield', lambda u, w: (u * .31 * (1 - .28 * w), .3 - .2 * w - .1 * u * u, .84 + .34 * w), 8, 4, .008)
    paint(ws, (0.02, 0.035, 0.06), 0.08, 0.6); parts.append(ws)
    post = cyl('post', .022, (0, .32, .7), (0, .2, .99), 8); paint(freeze(post), BLACK, 0.5); parts.append(post)
    bar = cyl('bar', .016, (-.31, .2, .99), (.31, .2, .99), 8); paint(freeze(bar), (0.25, 0.25, 0.27), 0.35, 1.0); parts.append(bar)
    for sx in (-1, 1):
        grip = cyl('grip', .024, (sx * .22, .2, .99), (sx * .34, .2, .99), 8); paint(freeze(grip), BLACK, 0.8); parts.append(grip)
    pod = box('pod', (.16, .08, .07), (0, .3, .86), bevel=.015, rot=(0.5, 0, 0)); paint(pod, BLACK, 0.4); parts.append(pod)
    lamp = ball('lamp', .1, (0, 1.2, .6), (1.7, .5, .65), 12, 8); paint(freeze(lamp), (1.0, 0.95, 0.8), 0.08); parts.append(lamp)
    bump_ = cyl('bumper', .018, (-.3, 1.33, .43), (.3, 1.33, .43), 8); paint(freeze(bump_), (0.2, 0.2, 0.22), 0.35, 1.0); parts.append(bump_)
    for sx in (-1, 1):
        st = cyl('stay', .018, (sx * .3, 1.33, .43), (sx * .26, 1.12, .43), 8); paint(freeze(st), (0.2, 0.2, 0.22), 0.35, 1.0); parts.append(st)
        for y0, z0 in ((.92, .4), (1.12, .38)):                                                                                             # A-arms
            a = cyl('arm', .016, (sx * .26, y0, z0), (sx * .42, 1.0, .29), 6); paint(freeze(a), BLACK, 0.5, 0.3); parts.append(a)
        sh = cyl('shock', .03, (sx * .24, 1.0, .62), (sx * .41, 1.0, .31), 8); paint(freeze(sh), srgb(0xffc21a), 0.4, 0.2); parts.append(sh)
    o = join(parts, 'sled_hull'); shade(o)
    return o


def ski(sx):
    n = 12; V, F = [], []
    for i in range(n + 1):
        t = i / n; y = -0.42 + t * 0.98
        w = 0.075 * (1 - (max(0, t - 0.85) / 0.15) ** 2 * 0.6)
        z = 0.012 + (0.16 * ((t - 0.74) / 0.26) ** 2 if t > 0.74 else 0)
        V += [(-w, y, z), (w, y, z), (w * 0.7, y, z + 0.03), (-w * 0.7, y, z + 0.03)]
    for i in range(n):
        a = i * 4
        for j in range(4):
            F.append((a + j, a + (j + 1) % 4, a + 4 + (j + 1) % 4, a + 4 + j))
    F += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    o = mesh_obj('ski', V, F, smooth=False); fix_normals(o); paint(o, BLACK, 0.45)
    spindle = cyl('spindle', .026, (0, 0, .04), (0, 0, .3), 8); paint(freeze(spindle), ALU, 0.4, 0.9)
    saddle = box('saddle', (.07, .16, .05), (0, 0, .06), bevel=.01); paint(saddle, ALU, 0.4, 0.9)
    loop = cyl('loop', .012, (0, .5, .13), (0, .36, .05), 6); paint(freeze(loop), (0.2, 0.2, 0.22), 0.35, 1.0)
    o = join([o, spindle, saddle, loop], 'sled_ski' + ('L' if sx < 0 else 'R'))
    freeze(o)
    co = vcoords(o) + np.array([sx * .42, 1.0, 0], np.float32); set_vcoords(o, co)
    set_origin(o, (sx * .42, 1.0, 0))
    return o


def main():
    reset()
    src = painted_material(wrinkle=14.0)
    h = hull(); skis = [ski(-1), ski(1)]
    meshes = [h] + skis
    for o in meshes:
        o.data.materials.clear(); o.data.materials.append(src)
    root = empty('sled'); set_origin(h, (0, 0, 0))
    for o in meshes: parent(o, root)
    finish(meshes, 'sled', 1024, ao=0.5)
    if '--preview' in sys.argv:
        sheet(os.path.join(TMP, 'pv_sled.png'), [meshes], az=(40, 140, 250), res=560, el=16)
    export_glb('sled', meshes + [root], quality=88)

main()
