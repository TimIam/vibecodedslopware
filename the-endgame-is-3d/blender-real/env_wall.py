# The Endgame is 3D, real look, Level 5 "THE CITY WALL": every static model and prop-state model
# -> assets-real/env_wall.glb (+ assets-real/README-wall.md). docs/SPEC-REAL.md, "Round 2".
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- out <dir>
#        builds everything, writes <dir>/env_wall.glb, checks it against the toon twin (assets/env_wall.glb: every
#        name there, every box where the toon one is) and prints CHECK OK or what is wrong
#   ... -- install          the same into assets-real/ (only if the check passes), and writes README-wall.md
#   ... -- only wl_curtain,wl_gate__stage3 preview <dir> [sheets]     builds just those: quick looks while tuning
#   ... -- preview <dir> [sheets]     pictures (not used by the game). sheets: wall,damage,gate,town,ruins,small,moat,city,scene
#
# The same ninety objects as the toon blender/env_wall.py under the same names, footprints and origins.
# Procedural and seeded: a rebuild gives the same meshes.
#
# Modules: env_wall_kit.py (surfaces, masonry, timber, roofs, weathering), env_wall_wall.py (curtain, tower, gate,
# breaches, stubs, ivy, ballista), env_wall_town.py (cottage, house, barn, watchtower, cart, stall, their ruins, rubble),
# env_wall_moat.py (moat fill, bridge piles, reeds, lily pad, landing, chain post, the city behind).

import bpy
import json
import math
import os
import shutil
import sys
import time
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_wall_kit as KIT  # noqa: E402
import env_wall_wall as W  # noqa: E402
import env_wall_glb as G  # noqa: E402

NAME = 'env_wall.glb'
OUT = os.path.join(CR.ASSETS_REAL, NAME)
TOON = os.path.join(CR.ASSETS_TOON, NAME)
README = os.path.join(CR.ASSETS_REAL, 'README-wall.md')


def makers():
    mk = []

    def add(name, fn):
        mk.append((name, fn))
    for base, fn, kw in (('wl_curtain', W.curtain, {}), ('wl_curtain_postern', W.curtain, {'postern': True}), ('wl_tower', W.tower, {}),
                         ('wl_tower_banner', W.tower, {'banner': True}), ('wl_gate', W.gate, {})):
        for st in range(4):
            add(base + ('__stage%d' % st if st else ''), lambda st=st, fn=fn, kw=kw: fn(st, **kw))
        L, seed, kind, note = {
            'wl_curtain': (W.CUR_L, 51, 'curtain', 'breached curtain: low rubble the boss walks over'),
            'wl_curtain_postern': (W.CUR_L, 52, 'curtain', 'breached postern section'),
            'wl_tower': (24.0, 53, 'tower', 'breached tower: rubble and two lumps of the drum'),
            'wl_tower_banner': (22.0, 54, 'tower', 'breached gate tower'),
            'wl_gate': (W.GATE_L, 55, 'gate', 'breached gate: rubble, drawbridge planks, bent portcullis')}[base]
        add(base + '__stage4', lambda base=base, L=L, seed=seed, kind=kind, note=note: W.breach(base + '__stage4', L, seed, kind, note))
    add('wall_ivy_1', lambda: W.ivy(0))
    add('wall_ivy_2', lambda: W.ivy(1))
    add('wall_stub_l', lambda: W.stub('wall_stub_l', 1, 61))
    add('wall_stub_r', lambda: W.stub('wall_stub_r', -1, 62))
    try:
        import env_wall_town as T
        import env_wall_moat as MT
    except ImportError as e:
        print('NOTE: town / moat modules not there yet:', e)
        T = MT = None
    if T:
        for v in range(4):
            add('wl_cottage_%d' % (v + 1), lambda v=v: T.cottage(v))
        for v in range(4):
            add('wl_cottage_%d__down' % (v + 1), lambda v=v: T.cottage_down(v))
        for v in range(4):
            add('wl_house_%d' % (v + 1), lambda v=v: T.house(v))
        for v in range(4):
            add('wl_barn_%d' % (v + 1), lambda v=v: T.barn(v))
        for v in range(4):
            add('wl_barn_%d__down' % (v + 1), lambda v=v: T.barn_down(v))
        for v in range(4):
            add('wl_watch_%d' % (v + 1), lambda v=v: T.watch(v))
        for v in range(2):
            add('wl_cart_%d' % (v + 1), lambda v=v: T.cart(v))
        for v in range(2):
            add('wl_cart_%d__down' % (v + 1), lambda v=v: T.cart_down(v))
        for v in range(3):
            add('wl_stall_%d' % (v + 1), lambda v=v: T.stall(v))
        for v in range(3):
            add('wl_stall_%d__down' % (v + 1), lambda v=v: T.stall_down(v))
        for nm, fn in (('wl_stones', T.stones), ('wl_timber', T.timber), ('wl_block', T.block)):
            for v in range(3):
                add('%s_%d' % (nm, v + 1), lambda v=v, fn=fn: fn(v))
    if MT:
        for v in range(4):
            add('moat_fill_%d' % (v + 1), lambda v=v: MT.moat_fill(v))
        for v in range(2):
            add('bridge_pile_%d' % (v + 1), lambda v=v: MT.bridge_pile(v))
        for v in range(2):
            add('reeds_%d' % (v + 1), lambda v=v: MT.reeds(v))
        add('lily_pad', MT.lily_pad)
        add('drawbridge_landing', MT.landing)
        add('chain_post', MT.chain_post)
    add('ballista', W.ballista)
    add('ballista_bolt', W.ballista_bolt)
    if MT:
        for v in range(3):
            add('city_house_%d' % (v + 1), lambda v=v: MT.city_house(v))
        add('city_spire', MT.city_spire)
        add('city_keep', MT.city_keep)
    return mk


def build(only=None):
    objs = []
    for name, fn in makers():
        if only and name not in only:
            continue
        t0 = time.time()
        ob = fn()
        assert ob.name == name, (ob.name, name)
        ob.data.name = name
        objs.append(ob)
        print('BUILT %-28s %6d tris  %.1fs' % (name, U.tri_count(ob), time.time() - t0))
        sys.stdout.flush()
    return objs


# ------------------------------------------------------------------------------------------------ the check

def glb_boxes(path):
    """name -> (min xyz, max xyz, triangles, [materials]) of every mesh node of a GLB (glTF space: Y up)."""
    j, _ = U.read_glb(path)
    out = {}
    for n in j.get('nodes', []):
        if 'mesh' not in n:
            continue
        lo, hi, tris, mats = [1e9] * 3, [-1e9] * 3, 0, []
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo = [min(x, y) for x, y in zip(lo, a['min'])]
            hi = [max(x, y) for x, y in zip(hi, a['max'])]
            tris += j['accessors'][p['indices']]['count'] // 3
            mats.append(j['materials'][p['material']]['name'])
        t = n.get('translation', [0, 0, 0])
        s = n.get('scale', [1, 1, 1])
        out[n['name']] = ([lo[i] * s[i] + t[i] for i in range(3)], [hi[i] * s[i] + t[i] for i in range(3)], tris, mats)
    return out


# how far a box may stray from the toon twin's: the wall's pieces meet edge to edge, so their ends are exact; height
# and depth may differ by a little dressing (a coping, a spout, a sagging ridge)
def check(path, verbose=True):
    toon, real = glb_boxes(TOON), glb_boxes(path)
    bad = []
    for name, (tlo, thi, ttris, _) in toon.items():
        if name not in real:
            bad.append('MISSING ' + name)
            continue
        rlo, rhi, rtris, _ = real[name]
        d = [max(abs(rlo[i] - tlo[i]), abs(rhi[i] - thi[i])) for i in range(3)]
        size = max(thi[i] - tlo[i] for i in range(3))
        tol = max(1.6, size * 0.08)
        flag = ''
        if max(d) > tol:
            flag = '  <-- box differs'
            bad.append('BOX %s  toon %s..%s  real %s..%s' % (name, [round(x, 1) for x in tlo], [round(x, 1) for x in thi],
                                                           [round(x, 1) for x in rlo], [round(x, 1) for x in rhi]))
        if verbose:
            print('CHECK %-28s tris %5d (toon %5d)  dx %.2f dy(up) %.2f dz %.2f%s' % (name, rtris, ttris, d[0], d[1], d[2], flag))
    for name in real:
        if name not in toon:
            bad.append('EXTRA ' + name)
    print('CHECK', 'OK: %d objects, every toon name present' % len(real) if not bad else 'FAILED:\n  ' + '\n  '.join(bad))
    return not bad, toon, real


# ------------------------------------------------------------------------------------------------ previews

SHEETS = {
    'wall': (['wl_curtain', 'wl_tower', 'wl_curtain_postern', 'wl_tower_banner', 'wl_gate'], 0.0),
    'damage': (['wl_curtain__stage1', 'wl_curtain__stage2', 'wl_curtain__stage3', 'wl_tower__stage3', 'wl_gate__stage3'], 0.0),
    'breach': (['wl_curtain__stage4', 'wl_tower__stage4', 'wl_gate__stage4', 'wall_stub_l', 'wall_stub_r', 'wall_ivy_1', 'wall_ivy_2'], 3.0),
    'town': (['wl_cottage_1', 'wl_cottage_2', 'wl_house_1', 'wl_house_2', 'wl_barn_1', 'wl_watch_1', 'wl_watch_2'], 4.0),
    'town2': (['wl_cottage_3', 'wl_cottage_4', 'wl_house_3', 'wl_house_4', 'wl_barn_2', 'wl_barn_3', 'wl_barn_4', 'wl_watch_3', 'wl_watch_4'], 4.0),
    'ruins': (['wl_cottage_1__down', 'wl_barn_1__down', 'wl_cart_1__down', 'wl_cart_2__down', 'wl_stall_1__down', 'wl_stall_2__down'], 3.0),
    'small': (['wl_cart_1', 'wl_cart_2', 'wl_stall_1', 'wl_stall_2', 'wl_stall_3', 'wl_stones_1', 'wl_stones_3', 'wl_timber_1', 'wl_block_1', 'wl_block_2',
               'ballista', 'ballista_bolt'], 2.0),
    'moat': (['moat_fill_1', 'moat_fill_2', 'bridge_pile_1', 'bridge_pile_2', 'reeds_1', 'reeds_2', 'lily_pad', 'chain_post', 'drawbridge_landing'], 1.5),
    'city': (['city_house_1', 'city_house_2', 'city_house_3', 'city_spire', 'city_keep'], 4.0),
}


def preview(objs, out, sheets):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    U.preview_cards()
    CR.studio(sun_dir=(-0.55, 0.45, 0.72), ground='#4d5f38')
    by = {o.name: o for o in objs}
    for tag in sheets:
        if tag == 'each':
            lst = [([o.name], 0.0, o.name) for o in objs]
        elif tag in SHEETS:
            lst = [(SHEETS[tag][0], SHEETS[tag][1], tag)]
        else:
            continue
        for names, gap, nm in lst:
            sel = [by[n] for n in names if n in by]
            if not sel:
                continue
            for o in objs:
                o.hide_render = o not in sel
                o.location = (0, 0, 0)
            x = 0.0
            top = 0.0
            for o in sel:
                lo, hi = U.bounds(o)
                o.location = (x - lo.x, 0, 0)
                x += (hi.x - lo.x) + gap
                top = max(top, hi.z)
            width = x - gap
            mid = width / 2
            lens = 70
            d = max(width * 1.2, top * 2.6) * lens / 36
            CR.shoot(os.path.join(out, nm + '_game.png'), target=(mid, -6, top * 0.35), dist=d * 1.05, yaw=-90, pitch=52, lens=lens, size=(1800, 1000))
            CR.shoot(os.path.join(out, nm + '_low.png'), target=(mid, 0, top * 0.48), dist=d, yaw=-80, pitch=14, lens=lens, size=(1800, 1000))
    for o in objs:
        o.hide_render = False
        o.location = (0, 0, 0)


# ------------------------------------------------------------------------------------------------ main

def export(objs, path):
    CR.export_glb(path, objs, uvs=True, images=True)
    U.patch_glb(path)
    G.quantize(path)
    print('WROTE', path, os.path.getsize(path), 'bytes')


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    U.reset_scene()
    t0 = time.time()
    objs = build(only)
    U.report(objs)
    print('BUILD %d objects, %d triangles, %.0f s' % (len(objs), sum(U.tri_count(o) for o in objs), time.time() - t0))
    path = None
    if 'out' in a and not only:
        path = os.path.join(a[a.index('out') + 1], NAME)
    if 'install' in a and not only:
        path = os.path.join(os.environ.get('TEMP', '.'), 'env_wall_build', NAME)
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        export(objs, path)
        ok, toon, real = check(path)
        if 'install' in a:
            if ok:
                shutil.copyfile(path, OUT)
                print('INSTALLED', OUT)
                import env_wall_readme
                env_wall_readme.write(README, objs, toon, real, os.path.getsize(OUT))
            else:
                print('NOT INSTALLED: the check failed')
    if 'preview' in a:
        i = a.index('preview')
        out = a[i + 1]
        sheets = a[i + 2].split(',') if len(a) > i + 2 else ['wall', 'damage', 'breach', 'town', 'ruins', 'small', 'moat', 'city']
        preview(objs, out, sheets)


if __name__ == '__main__':
    main()
