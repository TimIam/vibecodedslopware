# The boss of The Endgame is 3D in the REAL look (stylized realism, docs/SPEC-REAL.md): the twin of assets/boss.glb,
# written to assets-real/boss.glb.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/boss.py [-- --out <path.glb>] [--preview <dir>]
#       [--only turn,face,poses,slots,small,look] [--vox 0.085] [--tris 22000] [--no-cache] [--blend <file>]
#       [--look "head=2,horns=1;neck=3" --views face,hero,rear --pose roar:0.45] [--slots head,neck] [--mods heads]
#
# The contract is the toon boss's (docs/boss-rig.md, assets/README-boss.md): one armature of 53 bones, 26 clips, one
# skinned mesh per look option. So this script does not re-author any of that: it RUNS the toon script
# (blender/boss.py) section by section in its own namespace, and swaps in what the real look changes:
#
#   kept as is     the bones, the builder interface (B), the plug-in mechanism of blender/boss_parts/ (part names,
#                  slots, extras, mouth tips), the mesh objects, the armature, the posing and all the clip code, the
#                  exporter and its animation-channel stripping
#   replaced       the fused body (a metaball blob there; here anatomy sculpted from signed-distance primitives:
#                  boss_parts_real/body.py), the fur locks (hanks: coat.py), the head kit (head.py), the default
#                  look's own parts (horns, tail, claws: parts.py), the materials (finish.py), and the weights of the
#                  body (blended over every joint)
#   added          shell-fur parameters as a UV map on every mesh that wears `fur` (u = length, v = hang), baked
#                  ambient occlusion and colour variation in COLOR_0, assets-real/README-boss.md
#
# The other look options (round 2) are boss_parts_real/{heads,horns,necks,backs,tails,limbs,legs}.py: each part of
# blender/boss_parts/ again, under the same name and through the same builder, for the real look (kit.py is what
# they share). A name none of them defines falls back to the toon module run on the new body.

import sys
sys.dont_write_bytecode = True
import json  # noqa: E402
import math  # noqa: E402
import os  # noqa: E402
import re  # noqa: E402
import struct  # noqa: E402
import time  # noqa: E402
import types  # noqa: E402

import bpy  # noqa: E402

T0 = time.time()
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TOON_DIR = os.path.join(ROOT, 'blender')
TOON = os.path.join(TOON_DIR, 'boss.py')
for p_ in (TOON_DIR, HERE):
    if p_ not in sys.path:
        sys.path.insert(0, p_)

if '--' not in sys.argv:
    sys.argv.append('--')
ARGS = sys.argv[sys.argv.index('--') + 1:]


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


DEFAULT_OUT = os.path.join(ROOT, 'assets-real', 'boss.glb')
OUT = os.path.abspath(arg('--out', DEFAULT_OUT))
IS_DEFAULT_OUT = os.path.normcase(OUT) == os.path.normcase(DEFAULT_OUT)
PREVIEW = arg('--preview')
ONLY = (arg('--only', 'turn,face,poses,small')).split(',')
VOX = float(arg('--vox', 0.085))
TRIS = int(arg('--tris', 22000))
# what the toon script reads from the command line: where to write, and never its own README
if '--out' not in ARGS:
    sys.argv += ['--out', OUT]
if '--no-readme' not in ARGS:
    sys.argv.append('--no-readme')

import common_real as CR  # noqa: E402
from boss_parts_real import body as BODY, coat as COAT, head as HEADKIT, parts as REALPARTS, finish as FIN  # noqa: E402
from boss_parts_real.coat import lerp, smooth01, tint, fbm, MID  # noqa: E402
from boss_parts_real import kit as KIT  # noqa: E402
import importlib  # noqa: E402
import hashlib  # noqa: E402

REAL_MODULES = ['heads', 'horns', 'necks', 'backs', 'tails', 'limbs', 'legs']      # the other look options (round 2)
REAL_SOURCE = {}       # part name -> the boss_parts_real module that built it
ONLY_MODS = arg('--mods')          # build only these real part modules (the rest stay the toon code): for looking
ONLY_MODS = ONLY_MODS.split(',') if ONLY_MODS else None
SLOTS_ONLY = arg('--slots')        # previews: only these slots' sheets
SLOTS_ONLY = SLOTS_ONLY.split(',') if SLOTS_ONLY else None

# ------------------------------------------------------------------------------------------------ the toon script
# cut at its section rules ("# ---- <title>"), so each piece can be run, patched or left out

SRC = open(TOON, encoding='utf8').read().split('\n')
SECT = {}
_name, _start = 'prelude', 0
for i_, line_ in enumerate(SRC):
    m_ = re.match(r'# -{20,} (.+)$', line_)
    if m_:
        SECT[_name] = (_start, '\n'.join(SRC[_start:i_]))
        _name, _start = m_.group(1).strip(), i_
SECT[_name] = (_start, '\n'.join(SRC[_start:]))
NEED = ['prelude', 'scene', 'materials', 'armature', 'geometry builder', 'weights', 'the body (metaballs)', 'fur locks',
        'the head kit', 'legs and paws', 'the default look', 'the builder API', 'plug-ins', 'mesh objects',
        'the armature object', 'posing', 'gait helper', 'the clips', 'the new clips', 'export', 'README']
assert all(n in SECT for n in NEED), 'blender/boss.py changed its sections: %s' % [n for n in NEED if n not in SECT]

G = {'__file__': TOON, '__name__': 'boss_toon'}


class Namespace:
    """The toon script's globals as attributes (what the boss_parts_real modules are handed as T)."""


T = Namespace()
T.__dict__ = G


def run(title, patch=None):
    start, text = SECT[title]
    if patch:
        text = patch(text)
    exec(compile('\n' * start + text, TOON, 'exec'), G)


for s_ in ('prelude', 'scene', 'materials', 'armature', 'geometry builder', 'weights'):
    run(s_)
Vector, Matrix, Quaternion, Euler = G['Vector'], G['Matrix'], G['Quaternion'], G['Euler']
V = G['V']
print('real boss: out', G['OUT'])

# ------------------------------------------------------------------------------------------------ real materials

for m_ in G['MAT_LIST']:
    FIN.real_material(m_.name, m_.get('base_hex'))


def real_mat(name, hexcol=None, rough=0.85):
    """The toon script's mat(): get the role material, or make it, in the real palette (roughness and metalness come
    from the role name, as in the engine)."""
    MATS, MAT_LIST = G['MATS'], G['MAT_LIST']
    if name in MATS:
        return MAT_LIST[MATS[name]]
    assert hexcol or name in FIN.PALETTE, 'new material %r needs a colour' % name
    m = FIN.real_material(name, hexcol)
    MATS[name] = len(MAT_LIST)
    MAT_LIST.append(m)
    return m


G['mat'] = real_mat
real_mat('tooth')
real_mat('tongue')
G['FURRED'] = FIN.FURRED
# a plain shade on `fur` is relative to the mid coat, as in the toon script; the coat's own ramp is coat.lock_col
G['C_MID'] = tint(1.0)
G['C_ROOT'] = tint(0.6)

# ------------------------------------------------------------------------------------------------ fur parameters
# every vertex carries (u, v) for the engine's shell fur: u = fur length as a share of the material's fur_len, v = how
# much it hangs. add_part takes fur=(u, v) | list | fn(i, co); the toon parts, which know nothing of it, get defaults.

_Slot = G['Slot']


class RealSlot(_Slot):
    def __init__(self, name):
        super().__init__(name)
        self.fl = self.bm.verts.layers.float_vector.new('furp')


G['Slot'] = RealSlot
_add_part = G['add_part']
FUR_PLAIN = (0.55, 0.6)      # a toon part's plain fur surface (leg tubes, the long neck, a fox tail)


def add_part(verts, faces, mat_name, weight, color=1.0, normals=None, fix_winding=True, spots=True, long=False,
             fur=None):
    bv = _add_part(verts, faces, mat_name, weight, color, normals, fix_winding, spots, long)
    S = G['CUR'][0]
    if fur is None:
        fur = FUR_PLAIN if mat_name in FIN.FURRED else (0.0, 0.0)
    for i, v in enumerate(bv):
        f = fur(i, v.co) if callable(fur) else fur[i] if isinstance(fur, list) else fur
        v[S.fl] = (f[0], f[1], 0.0)
    return bv


G['add_part'] = add_part

# ------------------------------------------------------------------------------------------------ the body
# (replaces the toon script's "the body (metaballs)")

BD = BODY.build(bpy, VOX, TRIS, cache='--no-cache' not in ARGS)
body_verts = [Vector(v) for v in BD['V']]
BODY_N = [Vector(n) for n in BD['N']]
body_faces = [tuple(f) for f in BD['F']]
BVH = G['BVHTree'].FromPolygons(body_verts, body_faces)
print('body tris', sum(len(f) - 2 for f in body_faces), 'zmin', round(min(v.z for v in body_verts), 2),
      )
# the default eye: just under the surface of the hollow that body.py leaves for it
_look = Vector(BODY.EYE_LOOK).normalized()
_hit = BVH.ray_cast(Vector(BODY.ORBIT) + _look * 6, -_look, 12)
if _hit[0] is not None:
    BODY.EYE = tuple(_hit[0] - _look * 0.3)
print('default eye at', tuple(round(x, 2) for x in BODY.EYE))
BH, BT, LEGS4 = G['BH'], G['BT'], G['LEGS4']
seg_dist, norm_w, torso_w, leg_axis = G['seg_dist'], G['norm_w'], G['torso_w'], G['leg_axis']
NECK_CUT = 9.0     # the head is everything of the fused body ahead of this plane
LEG_CUT = 5.3      # the legs are what hangs below this height round the leg bones (elbow and stifle are at 4.8)


def body_w(p):
    """Weights of a point of the fused body, blended over every joint: the torso bones by distance (as the toon
    parts weigh what they hang on it), the head rigid ahead of the neck, a leg's three bones by distance to each."""
    p = Vector(p)
    w = norm_w(torso_w(p, ('body', 'spine', 'neck')))
    hk = smooth01(8.7, 10.5, p.x + max(0.0, 9.6 - p.z) * 0.12)
    w = {k: v * (1 - hk) for k, v in w.items()}
    w['head'] = hk
    if abs(p.y) > 1.0 and p.z < 10.8 and hk < 1:
        best, bd = None, 1e9
        for L in LEGS4:
            hip, knee, ankle = leg_axis(L)
            if (p.y > 0) != (hip.y > 0) or abs(p.x - hip.x) > 7:
                continue
            ds = (seg_dist(p, hip, knee)[0], seg_dist(p, knee, ankle)[0], seg_dist(p, ankle, BT['paw_%s' % L])[0])
            if min(ds) < bd:
                best, bd, bds = L, min(ds), ds
        if best:
            ln = (1 - smooth01(5.8, 10.6, p.z)) * (1 - smooth01(3.3, 5.2, bd)) * smooth01(1.0, 3.0, abs(p.y))
            if ln > 0:
                sg = 1.05
                raw = [math.exp(-(d / sg) ** 2) for d in bds]
                s = sum(raw) or 1.0
                w = {k: v * (1 - ln) for k, v in w.items()}
                for nm, r in zip(('leg_%s_up' % best, 'leg_%s_low' % best, 'paw_%s' % best), raw):
                    w[nm] = ln * r / s
    return norm_w(w)


def coat_rgb(p, n):
    """The coat's shade on the body: darker underneath and down the legs, sun-bleached along the top, mottled; a
    paler muzzle with dark round the eyes, the nose and the lips; mud on the paws."""
    c = MID
    c *= lerp(0.8, 1.0, smooth01(-0.35, 0.6, n.z))
    c *= lerp(1.0, 1.18, smooth01(11.0, 15.5, p.z) * smooth01(0.1, 0.8, n.z))
    c *= lerp(0.72, 1.0, smooth01(0.6, 5.6, p.z))
    c *= lerp(0.9, 1.1, fbm(p, 0.42, 1))
    if p.x > 9.5:
        c *= lerp(1.0, 1.16, smooth01(12.6, 14.4, p.x))
        c *= lerp(1.0, 0.62, smooth01(16.2, 17.4, p.x))
        de = min((p - Vector((BODY.EYE[0], BODY.EYE[1] * s, BODY.EYE[2]))).length for s in (1, -1))
        c *= lerp(0.7, 1.0, smooth01(0.5, 1.15, de))
        if p.x > 12:
            c *= lerp(0.55, 1.0, smooth01(8.85, 9.6, p.z))
    rgb = tint(c)
    k = (1 - smooth01(0.3, 2.4, p.z)) * 0.5
    return tuple(lerp(a, b, k) for a, b in zip(rgb, (0.5, 0.46, 0.42)))


BODY_W = [body_w(v) for v in body_verts]
BODY_RGB = [coat_rgb(v, n) for v, n in zip(body_verts, BODY_N)]
BODY_FUR = [COAT.fur_uv_body(v, n) for v, n in zip(body_verts, BODY_N)]


def centroid(f):
    return sum((body_verts[i] for i in f), Vector()) / len(f)


def face_n(f):
    a, b, c = (body_verts[i] for i in f[:3])
    return (b - a).cross(c - a).normalized()


def face_mat(f):
    c = centroid(f)
    # the roof of the mouth: what body.head() hollows out between the flews
    if ((c.x - 14.2) / 3.3) ** 2 + (c.y / 1.38) ** 2 + ((c.z - 8.72) / 0.98) ** 2 < 1.0:
        return 'mouth'
    if c.z < 0.3 and face_n(f).z < -0.6:
        return 'skin'          # the soles
    return 'fur'


FACE_MAT = {f: face_mat(f) for f in body_faces}


def body_col(i, co):
    return MID


def sock_shade(i, co):
    """The coat shade of legs and belly for the toon leg parts: the mid coat, darkening towards the ground."""
    return MID * lerp(0.72, 1.0, smooth01(0.4, 5.0, co.z))


def muzzle_edge(co):
    return 12.7 + max(0.0, co.z - 9.8) * 1.6


def leg_of(c):
    if c.z > LEG_CUT or abs(c.y) < 2.5:
        return None
    for L in LEGS4:
        hip, knee, ankle = leg_axis(L)
        if (c.y > 0) != (hip.y > 0):
            continue
        d = min(seg_dist(c, hip, knee)[0], seg_dist(c, knee, ankle)[0], seg_dist(c, ankle, BT['paw_%s' % L])[0])
        if d < 3.8:
            return L
    return None


REGION = {'core': [], 'head': [], 'legs': []}
for f_ in body_faces:
    c_ = centroid(f_)
    REGION['legs' if leg_of(c_) else 'head' if c_.x > NECK_CUT else 'core'].append(f_)
print('body faces', {k: len(v) for k, v in REGION.items()})
CAPS = []     # what body_patch capped: (slot, centre, radius, n)


def body_patch(faces, cap=None, bulge=0.6, skin=True):
    """Adds faces of the fused body to the open slot (the coat; the roof of the mouth; the soles), then closes the
    holes along their open edge with a fan: cap(centre) -> bool picks which holes (default none), bulge pushes the
    fan's middle outwards."""
    groups = {}
    for f in faces:
        groups.setdefault(FACE_MAT[f], []).append(f)
    for m, fs in groups.items():
        used = sorted({i for f in fs for i in f})
        idx = {i: k for k, i in enumerate(used)}
        if m == 'fur':
            col = [BODY_RGB[i] for i in used]
            fur = [BODY_FUR[i] for i in used]
        elif m == 'mouth':
            col = [(0.55, 0.5, 0.5)] * len(used)
            fur = (0.0, 0.0)
        else:
            col = [(0.46, 0.43, 0.42)] * len(used)
            fur = (0.0, 0.0)
        add_part([body_verts[i] for i in used], [tuple(idx[i] for i in f) for f in fs], m, [BODY_W[i] for i in used],
                 lambda i, co, col=col: col[i], normals=[BODY_N[i] for i in used], fix_winding=False, fur=fur)
    if not cap:
        return
    directed = {}
    for f in faces:
        for k in range(len(f)):
            directed[(f[k], f[(k + 1) % len(f)])] = True
    open_e = [(a, b) for (a, b) in directed if (b, a) not in directed]
    par = {}

    def find(x):
        while par.setdefault(x, x) != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for a, b in open_e:
        par[find(a)] = find(b)
    comps = {}
    for a, b in open_e:
        comps.setdefault(find(a), []).append((a, b))
    for edges in comps.values():
        ring = sorted({i for e in edges for i in e})
        c = sum((body_verts[i] for i in ring), Vector()) / len(ring)
        if not cap(c):
            continue
        n = Vector()
        for a, b in edges:
            n += (body_verts[a] - body_verts[b]).cross(c - body_verts[b])
        n.normalize()
        idx = {i: k for k, i in enumerate(ring)}
        vs = [body_verts[i] for i in ring] + [c + n * bulge]
        ns = [(BODY_N[i] * 0.6 + n).normalized() for i in ring] + [n]
        wc = {}
        for i in ring:
            for k, x in BODY_W[i].items():
                wc[k] = wc.get(k, 0.0) + x
        ws = [BODY_W[i] for i in ring] + [norm_w(wc)]
        rgb = [BODY_RGB[i] for i in ring]
        rgb.append(tuple(sum(c_[k] for c_ in rgb) / len(rgb) for k in range(3)))
        neck = c.x > 7 and c.z > 7
        add_part(vs, [(idx[b], idx[a], len(ring)) for a, b in edges], 'fur', ws, lambda i, co, rgb=rgb: rgb[i],
                 normals=ns, fix_winding=False, fur=(0.0, 0.5) if neck else (0.45, 0.8))
        r = sum((body_verts[i] - c).length for i in ring) / len(ring)
        CAPS.append((G['CUR'][0].name, c, r, len(ring)))


G.update(body_verts=body_verts, BODY_N=BODY_N, body_faces=body_faces, BVH=BVH, body_w=body_w, body_col=body_col,
         sock_shade=sock_shade, muzzle_edge=muzzle_edge, centroid=centroid, NECK_CUT=NECK_CUT, LEG_CUT=LEG_CUT,
         leg_of=leg_of, REGION=REGION, CAPS=CAPS, body_patch=body_patch)

# ------------------------------------------------------------------------------------------------ coat and head kit

run('fur locks')            # the toon locks and their layout: cast(), surface(), the moss saddle's place ...
COAT.install(T)             # ... then hanks in their place
run('the head kit')
HEADKIT.install(T, BD)
run('legs and paws')
begin, end, shag, clump = G['begin'], G['end'], G['shag'], G['clump']
GRAV, BACK = G['GRAV'], G['BACK']

# ------------------------------------------------------------------------------------------------ the default look
# (replaces the toon script's "the default look")

MOUTH0 = G['MOUTH0']
MOUTHS = {0: MOUTH0}
G['MOUTHS'] = MOUTHS


def leg_feathers():
    """Feathering on the default legs: a tuft behind each elbow and hock, and a fetlock of hanks over each paw."""
    import random
    r = random.Random(3)
    for L in LEGS4:
        hip, knee, ankle = (Vector(x) for x in leg_axis(L))
        up, low, paw = G['leg_bones'](L)
        sy = 1 if L[1] == 'L' else -1
        front = L[0] == 'F'
        rear = V(-1, 0, 0)
        # down the back of the lower leg
        for k, t in enumerate((0.12, 0.4, 0.66)):
            p = knee.lerp(ankle, t) + rear * (1.25 - 0.25 * t) + V(0, 0.25 * sy * (k - 1), 0)
            clump(p + V(0.5, 0, 0.2), (rear * 0.55 + GRAV).normalized(), r.uniform(2.3, 3.0) * (1 - 0.25 * t), 1.35,
                  (GRAV + V(0.25, 0, 0)).normalized(), {up: 0.25, low: 0.75} if k == 0 else {low: 1},
                  shade=r.uniform(0.8, 0.9), curl=0.3, nrm=rear, thick=0.72)
        # the fetlock: hanks hanging round the wrist / hock over the paw
        for k in range(5):
            a = math.radians(-140 + 70 * k) if front else math.radians(40 + 70 * k)
            out = V(math.cos(a), math.sin(a) * sy, 0)
            c = ankle + V(0.1, 0, 0.75)
            clump(c + out * 0.75 + V(0, 0, 0.3), (out * 0.55 + GRAV).normalized(), r.uniform(1.7, 2.2), 1.2,
                  (GRAV - out * 0.25).normalized(), {low: 0.6, paw: 0.4}, shade=r.uniform(0.74, 0.86), curl=0.35,
                  nrm=out, thick=0.72)


def chest_mane():
    """The bib: long hanks hanging from the throat and the brisket, between and ahead of the forelegs."""
    import random
    r = random.Random(9)
    for (x, y, z, L) in ((8.4, 0.0, 7.4, 4.4), (7.6, 1.5, 6.6, 4.6), (7.6, -1.5, 6.6, 4.6), (6.6, 0.0, 5.4, 3.6),
                         (8.9, 1.9, 8.6, 4.2), (8.9, -1.9, 8.6, 4.2)):
        p = V(x, y, z)
        clump(p + V(-0.4, 0, 0.9), V(0.32, y * 0.12, -1), L, r.uniform(2.0, 2.4), (GRAV + BACK * 0.5).normalized(),
              norm_w(torso_w(p, ('spine', 'neck')), 3), shade=r.uniform(0.82, 0.92), curl=0.3, nrm=V(1, 0, 0),
              thick=0.8, coat=0.3)


begin('core')
body_patch(REGION['core'], cap=lambda c: True, bulge=0.7)
shag('flank')
shag('shoulder')
end()

begin('head_0_snout', slot='head', index=0)
EYES = G['default_head']()
end()

begin('neck_0_bare', slot='neck', index=0)       # "bare" = the default mane that frames the bare neck
shag('ruff')
chest_mane()
end()

begin('back_0_shag', slot='back', index=0)
shag('back')
G['moss_saddle']()
end()

begin('legs_0_four', slot='legs', index=0)
body_patch(REGION['legs'])
leg_feathers()
end()

for c_ in CAPS:
    print('cap', c_[0], tuple(round(x, 2) for x in c_[1]), 'r', round(c_[2], 2), 'n', c_[3])
_neck = [c for c in CAPS if c[0] == 'core' and c[1].x > 7 and c[1].z > 7]
NECK_RING = max(_neck, key=lambda c: c[3]) if _neck else ('core', V(NECK_CUT, 0, 11.3), 3.5, 0)
G.update(EYES=[G['eye_centre'](1), G['eye_centre'](-1)], NECK_RING=NECK_RING)

# ------------------------------------------------------------------------------------------------ plug-ins
# every part module of the toon boss, with the three default parts in their real versions

import boss_parts  # noqa: E402  (blender/boss_parts)

_load = boss_parts.load


def load_real(log=print):
    parts, hides = _load(log)
    for name, fn in REALPARTS.PARTS.items():
        parts[name] = (fn, parts[name][1] if name in parts else 'default_parts')
        REAL_SOURCE[name] = 'parts'
    for mn in REAL_MODULES:
        if ONLY_MODS and mn not in ONLY_MODS:
            continue
        try:
            mod = importlib.import_module('boss_parts_real.' + mn)
        except ModuleNotFoundError as e:
            if e.name != 'boss_parts_real.' + mn:
                raise
            continue
        for name, fn in mod.PARTS.items():
            boss_parts.parse(name)
            parts[name] = (fn, parts[name][1] if name in parts else mn)
            REAL_SOURCE[name] = mn
    return parts, hides


boss_parts.load = load_real
REALPARTS.T = T
KIT.T, KIT.BD, KIT.NOCACHE = T, BD, '--no-cache' in ARGS
_h = hashlib.sha1()
for f_ in ('body.py', 'sdf.py'):
    _h.update(open(os.path.join(HERE, 'boss_parts_real', f_), 'rb').read())
KIT.BODY_HASH = _h.hexdigest() + repr((VOX, TRIS))
run('the builder API')
run('plug-ins')
boss_parts.load = _load
run('mesh objects', lambda s: s.replace('(budget 9000)', '(budget 50000)').replace('tris <= 9000', 'tris <= 50000')
    .replace("i['tris'] > 1200", "i['tris'] > 6000").replace('OVER BUDGET (1200)', 'OVER BUDGET (6000)'))
for s_ in ('the armature object', 'posing', 'gait helper', 'the clips', 'the new clips'):
    run(s_)
print('real boss: built and animated in %.0f s' % (time.time() - T0))

# ------------------------------------------------------------------------------------------------ finish, export

OBJECTS, INFO, DEFAULT_LOOK, arm = G['OBJECTS'], G['INFO'], G['DEFAULT_LOOK'], G['arm']
t1 = time.time()
for name_, ob_ in OBJECTS.items():
    INFO[name_]['uv'] = FIN.finish_object(ob_)
_tusk = [("head_0_snout", tuple(G['to_final']((15.9, 1.9 * s, 9.9), {'head': 1})), 1.6) for s in (1, -1)]
FIN.bake(OBJECTS, DEFAULT_LOOK, relief=_tusk)
print('real boss: colours and ambient occlusion in %.0f s' % (time.time() - t1))
arm['look'] = 'real'
run('export', lambda s: s.replace('export_texcoords=False', 'export_texcoords=True'))
SIZE = G['SIZE']

# ------------------------------------------------------------------------------------------------ check against the toon twin


def glb_json(path):
    data = open(path, 'rb').read()
    n = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + n].decode('utf8')), data[20 + n + 8:]


def clip_lengths(js, blob):
    out = {}
    for a in js.get('animations', []):
        mx = 0.0
        for s in a['samplers']:
            acc = js['accessors'][s['input']]
            mx = max(mx, acc.get('max', [0])[0])
        out[a['name']] = round(mx, 4)
    return out


CHECK = []
toon_glb = os.path.join(ROOT, 'assets', 'boss.glb')
if os.path.exists(toon_glb):
    ja, ba = glb_json(toon_glb)
    jb, bb = glb_json(OUT)
    ca, cb = clip_lengths(ja, ba), clip_lengths(jb, bb)
    CHECK.append(('clips: names', sorted(ca) == sorted(cb), '%d / %d' % (len(cb), len(ca))))
    CHECK.append(('clips: lengths', all(abs(ca[k] - cb.get(k, -9)) < 1e-3 for k in ca), ''))
    na = {n['name']: n for n in ja['nodes']}
    nb = {n['name']: n for n in jb['nodes']}
    skin_a = [ja['nodes'][i]['name'] for i in ja['skins'][0]['joints']]
    skin_b = [jb['nodes'][i]['name'] for i in jb['skins'][0]['joints']]
    CHECK.append(('skin joints', skin_a == skin_b, '%d / %d' % (len(skin_b), len(skin_a))))
    mesh_a = sorted(n['name'] for n in ja['nodes'] if 'mesh' in n)
    mesh_b = sorted(n['name'] for n in jb['nodes'] if 'mesh' in n)
    CHECK.append(('mesh nodes', mesh_a == mesh_b, 'missing %s, extra %s' % (sorted(set(mesh_a) - set(mesh_b)),
                                                                           sorted(set(mesh_b) - set(mesh_a)))))
    bad = []
    for n in na:
        if n in nb and 'mesh' not in na[n]:
            ta, tb = na[n].get('translation', [0, 0, 0]), nb[n].get('translation', [0, 0, 0])
            if max(abs(x - y) for x, y in zip(ta, tb)) > 1e-4:
                bad.append(n)
        if n not in nb:
            bad.append(n + ' (missing)')
    CHECK.append(('bone rest positions', not bad, ', '.join(bad[:8])))
    ex_bad = [n for n in mesh_a if n in nb and (na[n].get('extras') or {}) != (nb[n].get('extras') or {})]
    CHECK.append(('mesh extras', not ex_bad, ', '.join(ex_bad[:8])))
    ra = (na.get('Boss', {}).get('extras') or {}).get('rig')
    rb = (nb.get('Boss', {}).get('extras') or {}).get('rig')
    CHECK.append(('rig extras', ra == rb, ''))
    chan = lambda js: sorted((a['name'], js['nodes'][c['target']['node']]['name'], c['target']['path'])    # noqa: E731
                             for a in js['animations'] for c in a['channels'])
    CHECK.append(('animation channels', chan(ja) == chan(jb), ''))
    for label, ok, note in CHECK:
        print('CHECK %-22s %s %s' % (label, 'ok' if ok else 'DIFFERS', note))

# ------------------------------------------------------------------------------------------------ README

FAILED, CLIPS, BONES, MAT_LIST = G['FAILED'], G['CLIPS'], G['BONES'], G['MAT_LIST']
README = os.path.join(os.path.dirname(OUT), 'README-boss.md') if IS_DEFAULT_OUT else os.path.splitext(OUT)[0] + '.README.md'


OPTIONS_TEXT = '''How they are made (`boss_parts_real/kit.py` is what they share: sculpting with a disk cache, tubes with their own
cross-sections, mesh splitting along a line, eyes, scutes, colours):

- **Heads** (`heads.py`): each is the beast's own skull with another face. The head's surface is sculpted again
  from the body's own field (the default snout cut away, the new face blended in), so brow, cheek and muzzle are one
  surface; behind x = 9.8 (design) the faces are the body's own and share the neck seam with the core, as the default
  head does. Real eyes (`kit.eye`), the default ears, two ruff hanks a side. Upper halves ride `head`, lower halves
  `jaw` (blended at the hinge); mouth tips are the toon ones.
  `head_1_cyclops`: a higher, wider cranium, ONE orbit in the middle under one brow ridge, an eye twice the default
  size; the default snout, jaw, nose and tusks at fewer triangles. `head_2_croc`: a long flat snout pinched behind
  its end, lips swelling over the big teeth, eyes with slit pupils in turrets on top of the head, keeled scutes down
  the snout, 60 teeth; the snout is bare scaled hide but stays `fur` (u = 0), so it takes the coat colour as in 2D.
  `head_3_turtle`: a snapping turtle's hooked horn shield (`beak`) over a blunt furred face, a ridge down its
  middle, a notch behind the hook, growth bands in `COLOR_0`. `head_4_bird`: a wader's long bill
  (`beak_yellow`), culmen ridge, nostril grooves, dark tip; a crest of five hanks. Both have round dark eyes.
  `head_5_booper`: a cow's broad bare muzzle pad (`muzzle`) with comma nostrils and a groove down the lip, cut from
  the same surface as the furred skull along a clean line; default eyes; chin whiskers.
- **Horns** (`horns.py`): `horns_1_ram` a keeled 1.3-turn spiral with a growth ring every second edge loop, a flat
  front face, dark grooves; `horns_2_antlers` a burr, a beam and five tines, rough brown beams with polished
  points; `horns_4_short` stubby, ringed at the root, the last quarter dark. All have the bull horns' fur collar.
- **Necks** (`necks.py`): `neck_1_mane` a sleeve of full-length shell fur round the neck and shoulders under 36
  dark hanks in three rows and a bib; `neck_2_collar` a strap with raised stitched edges, nine iron spikes on
  riveted plates, a brass tag on a ring, the fur squeezed out over both edges; `neck_3_long` sculpted in the long
  pose (crest, windpipe, neck muscles, the back of the skull), a mane down the nape, the default ruff kept at the
  shoulders: it is stored folded (long=True), so it has no baked AO; `neck_4_frill` a pleated, scalloped, scaled
  membrane (two-sided) between 13 cartilage rods that end in points, on a fleshy root.
- **Backs** (`backs.py`): `back_1_plates` five fluted leaf plates with chipped edges and a paler middle
  (`plate_light`), each in a mound of hide with hanks, knobs of bone between; `back_2_shell` 39 scutes stepped in
  growth rings between grooved seams, a flaring rim with a lip, the coat pressed out under it; `back_3_mushrooms`
  five fly agarics (open, flat, young) and three small ones with bulb, skirt, gills, wavy caps and flaking warts,
  moss cushions; `back_4_batwings` arm, forearm, three knuckled fingers and a thumb claw per wing, the membrane in
  five sagging, scalloped, veined panels (two-sided), fur over the shoulder.
- **Tails** (`tails.py`): `tail_1_club` a sculpted mass of knobbed, cracked bone with ten curved horn spikes on
  bosses; `tail_2_stinger` eight keeled joints that lap over each other, bristles at the joints, a bulb drawn out
  into a hook; `tail_3_whip` fur thinning to ringed bare hide and a dark lash; `tail_4_fox` a lumpy plume under
  full-length shell fur and 33 hanks, white tip (`tail_tip`); `tail_5_switch` knuckled, with a long dark tuft
  (`fur_spot`).
- **Limbs** (`limbs.py`, once per paw for four, six and eight legs): `limbs_1_hooves` a sculpted cloven hoof
  (cleft, heel bulbs, slanted coronet, growth rings, worn edge) and two dewclaws; `limbs_2_talons` three scaled
  toes forward and one behind (two with eight legs), knuckles, hooked claws; `limbs_3_tentacles` (hides the legs)
  an octopus arm from the hip to a curled tip, mottled above, pale below, suckers under the part on the ground.
- **Legs** (`legs.py`): `legs_1_six`, `legs_2_eight`: the front and back pairs are the default lower legs
  sculpted again from `body.py`'s own muscles and paws at fewer triangles and drawn thinner (the rig's LEG_SCALE);
  the inner pairs are splayed legs of the same build (thigh out of the flank, knee, shin, calf, hock, the same
  four-toed paw); all skinned over hip, knee and ankle, with a tuft at the knee and a fetlock. `legs_3_none`: a
  slug's foot that swallows the leg stumps, folded where it bunches, a ruffled skirt on the ground trailing to a
  point, the coat thinning to bare mottled `skin` along a ragged line.'''.split('\n')

WEAK_TEXT = '''- The other look options: beaks, hooves, the club and the slug are sculpted and decimated, so their edges are soft
  (no hard cutting edges); the croc's scales are vertex colours and 44 scutes, not a full scale pattern; the Long
  neck is a thick trunk and has no baked AO; the frill and the wings are rigid sheets (no flex in the clips); talons
  and hooves sit over the default paw's toes rather than replacing them; the inner legs of six and eight legs
  leave the flank without a shoulder; the tentacles' suckers only show where the tip curls up.
- `legs_1_six` / `legs_2_eight` front and back legs are thinner than the core's stumps they hang from (the rig
  scales paws by 0.86 / 0.72): the step is under the skirt and the stump's fur.'''.split('\n')

NEEDS_TEXT = '''- **Role names kept from the toon twin that fall in the wrong family** (names are the contract, so they are
  unchanged): `club` (the tail club is bone, but the prefix is wood: grain on it), `sting` (chitin, comes out as
  metal), `cap` / `cap_dot` (toadstool caps and warts: cloth weave; `mushroom` is leaf) and `stem` (toadstool
  stems and gills: wood). An exact-name rule for the boss, or leave to rename them (`bone_club`, `claw_sting`,
  `mushroom_cap`, `mushroom_dot`, `mushroom_stem`), would fix it.
- **Two-sided sheets** (`frill`, `wing`) are modelled with both sides (0.1 to 0.14 apart), so they need no
  DoubleSide. The frill is in the fur family without `fur_len`: no shells grow on it.
- **`beak`, `beak_yellow`, `plate`, `hoof`, `talon`** (bone) take a strong blue from the sky on top; their own
  colour and the bands in `COLOR_0` read best with less environment on bone (as for horns, above). `plate` and
  `beak` were made less blue here for that reason (#7f8a8c, #96907e).
- **Seat height**: the highest point of each back in the bind pose, model units: shell 15.5, wings 16.3 (the wrist),
  toadstool caps 17.0, plate tips 17.9 (default back: 15.9 at the sprout; `SEAT_MAX` is 15.6).
- `sclera` now shows round the dark iris of the turtle and bird eyes (`eye` with a dark `COLOR_0`); all heads
  use `eye`, `sclera`, `pupil`, `glint` as the default head does.'''.split('\n')


def write_readme(path):
    L = []
    w = L.append
    dt = sum(INFO[n]['tris'] for n in DEFAULT_LOOK if n in INFO)
    w('# boss.glb (real look): the forest beast in stylized realism')
    w('')
    w('Written by `the-endgame-is-3d/blender-real/boss.py` on every build; do not edit by hand. The twin of')
    w('`assets/boss.glb`: the same armature, clips, mesh node names, extras and sockets (contract:')
    w('`docs/boss-rig.md`, `assets/README-boss.md`), so `js/boss3d.js` runs it unchanged. Art contract: `docs/SPEC-REAL.md`.')
    w('')
    w('File: %d bytes (%.0f KB). %d meshes, %d bones, %d clips.' % (SIZE, SIZE / 1024, len(INFO), len(BONES), len(CLIPS)))
    w('')
    w('## What it is')
    w('')
    w('A huge shaggy forest beast, part highland bull, part bear: a deep chest hung between short pillar legs, a hump')
    w('over the shoulders sloping to a round rump, a broad skull with a brow ridge over small amber eyes, a long heavy')
    w('snout with a wet nose leather, tusks from the lower jaw, ridged horns with dark worn tips, heavy four-toed paws')
    w('with claws, and the moss saddle with its sprout on the back.')
    w('')
    w('- **Body** (`core`, `head_0_snout`, `legs_0_four`): one surface sculpted from signed-distance primitives')
    w('  (`boss_parts_real/body.py`: ribcage, barrel, rump, hump, neck crest, brisket, dewlap, shoulder blades, upper')
    w('  arms, triceps, forearms, wrists, haunches, thighs, stifles, gaskins, hocks, heels, paws with toes, skull, poll,')
    w('  cheek bones, snout, bridge, flews, brow ridges, orbits, the roof of the mouth), meshed with surface nets and')
    w('  decimated; then dealt out to the three meshes along shared edges, as the toon body is, so the default look has no')
    w('  seam and the core is closed under any other head or legs. The legs are cut at the elbow and the stifle (z 5.3')
    w('  design units; the toon cut is at 6.9), so the core keeps the upper arms and thighs.')
    w('- **Skinning**: up to 4 influences; torso bones by distance, the head rigid ahead of the neck (eyes, teeth and')
    w('  horns do not slide on it), each leg blended over shoulder / hip, elbow / stifle and wrist / hock; the jaw blends')
    w('  into the head at its hinge; ears blend at the root; hanks ride the `coat` bone at their ends as the toon locks do.')
    w('- **Coat**: `fur` and `fur_spot` carry `fur_len` = %.2f (material extras) and every mesh that wears them has a UV' % COAT.FUR_LEN)
    w('  map: u = fur length as a share of `fur_len` (1 on the back, hump, neck and flanks; shorter down the legs; about')
    w('  0.1 on the muzzle; 0 on lids, lips and caps), v = how much it hangs (0.25 on top of the back, 1 under the belly).')
    w('  The big shapes are modelled as **hanks** (`boss_parts_real/coat.py`): one to three slender strands that leave')
    w('  the coat together, wind round each other and taper to points of their own (45 triangles a strand): the skirt')
    w('  and belly fringe (`core`), the shag over')
    w('  the hump and shoulders (`core`), the mane and chest bib (`neck_0_bare`), the back (`back_0_shag`), forelock,')
    w('  cheek ruffs, beard, brow tufts and ear fringes (`head_0_snout`), elbow and hock feathers and fetlocks')
    w('  (`legs_0_four`), the tail fringe and tassel (`tail_0_tuft`), a collar at each horn root (`horns_0_bull`).')
    w('- **Vertex colours** (`COLOR_0`, linear, 0.34 to 1): baked ambient occlusion (`common_real.bake_ao` over the')
    w('  default look; each other part against the core) times the coat shade: darker underside and legs, sun-bleached')
    w('  topline, mottling, a paler muzzle, dark rims to the eyes, nose and lips, mud on the paws; hanks run from a shaded')
    w('  root to a bleached end; horns are stained at the root, ridged, dark at the tip.')
    w('- **The other look options** (round 2) are `boss_parts_real/{heads,horns,necks,backs,tails,limbs,legs}.py`:')
    w('  every part of `blender/boss_parts/` made again for this look under the same name, bones and mouth tip,')
    w('  none over 6 000 triangles. See "The other look options" below.')
    w('')
    w('## Rebuild')
    w('')
    w('```')
    w('"C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender-real/boss.py [-- --out <glb>] [--preview <dir> --only turn,face,poses,slots,small]')
    w('node the-endgame-is-3d/tools/manifest.mjs')
    w('```')
    w('')
    w('Under a minute (the body surface and every sculpted part are cached in the temp folder by the hash of their')
    w('source; `--no-cache` rebuilds them: about three minutes). Looking at one look close up:')
    w('`--preview <dir> --only look --look "head=2,horns=1;neck=3" --views face,front,hero,rear,top,side,feet,tail [--pose roar:0.45]`;')
    w('`--slots head,neck` limits the slot sheets; `--mods heads,tails` builds only those real part modules (the rest')
    w('fall back to the toon code). `--out` elsewhere writes the README next to that file. The script runs `blender/boss.py` section by section in')
    w('its own namespace for the rig, the part modules, the clips and the exporter, so a change there is picked up here;')
    w('it stops if that script\'s sections are renamed.')
    w('')
    w('## Checked against the toon twin on this build')
    w('')
    for label, ok, note in CHECK:
        w('- %s: %s%s' % (label, 'same' if ok else '**DIFFERS**', (' (' + note + ')') if note and not ok else ''))
    w('')
    w('## Meshes')
    w('')
    w('Default look (%s): **%d triangles** (budget 35 000 to 50 000).' % (', '.join('`%s`' % n for n in DEFAULT_LOOK), dt))
    w('')
    w('| mesh | triangles | toon twin | materials | fur UV | built by |')
    w('|---|---|---|---|---|---|')
    toon_tris = {}
    try:
        for ln in open(os.path.join(ROOT, 'assets', 'README-boss.md'), encoding='utf8'):
            m = re.match(r'\| `([a-z0-9_]+)` \| (\d+)', ln)
            if m:
                toon_tris[m.group(1)] = int(m.group(2))
    except OSError:
        pass
    order = sorted(INFO, key=lambda n: (0, 0, 0) if n == 'core' else (
        1 + boss_parts.ORDER.index(INFO[n]['props']['slot']), INFO[n]['props']['index'], INFO[n]['props'].get('legs', 0)))
    for n in order:
        i = INFO[n]
        src = i['source']
        if n in ('core', 'head_0_snout', 'neck_0_bare', 'back_0_shag', 'legs_0_four'):
            src = 'blender-real/boss.py'
        elif n.split('__')[0] in REAL_SOURCE:
            src = 'blender-real/boss_parts_real/%s.py' % REAL_SOURCE[n.split('__')[0]]
        else:
            src = 'blender/' + src + ' (toon code on the new body)'
        flag = ' (over 6000, see above)' if n not in DEFAULT_LOOK and i['tris'] > 6000 else ''
        w('| `%s` | %d%s | %s | %s | %s | %s |' % (n, i['tris'], flag, toon_tris.get(n, '-'), ' '.join(i['mats']),
                                                'yes' if i.get('uv') else '-', src))
    w('')
    if FAILED:
        w('**Failed parts (left out):** %s' % ', '.join(FAILED))
        w('')
    w('### The other look options')
    w('')
    for line in OPTIONS_TEXT:
        w(line)
    w('')
    w('### Materials')
    w('')
    w('The name decides the surface in the engine (`js/look3d.js`). `fur`, `fur_spot` and `tail_tip` carry `fur_len`.')
    w('')
    w('| material | colour | surface | used by |')
    w('|---|---|---|---|')
    for m in MAT_LIST:
        users = [n for n in order if m.name in INFO[n]['mats']]
        if users:
            u = users if len(users) <= 5 else users[:4] + ['... (%d meshes)' % len(users)]
            w('| `%s` | %s | %s | %s |' % (m.name, m['base_hex'], CR.surface_of(m.name), ' '.join(u)))
    w('')
    w('## What differs from the toon twin')
    w('')
    w('- Geometry, materials (same role names, real colours; two more: `tooth` for the tusks and teeth, which were `horn`,')
    w('  and `tongue`), a UV map on furred meshes, `fur_len` on the fur materials, `look: "real"` on the armature node.')
    w('- The default eyes are smaller (radius %.2f design units against 1.08) and sit further out under the brow, at' % BODY.EYE_R)
    w('  (%.2f, +-%.2f, %.2f) design. The other heads seat their own eyes on their own skulls.' % BODY.EYE)
    w('- Which materials a part wears: every head has `eye`, `tooth` or `tongue` where the toon one had not; the turtle and')
    w('  bird no longer use `nose`; the cyclops no longer uses `skin` or `horn`. No material name is new in round 2.')
    w('- The legs mesh starts at the elbow / stifle, not above it; the core carries the upper legs.')
    w('- Bones, rest positions, clips, hit frames, mesh names, extras, mouth sockets, `head_long`: the same (see above).')
    w('')
    w('## Known weak spots')
    w('')
    w('- Without the engine\'s shell fur (Blender previews, or a quality tier that hides the shells) the hanks are bare')
    w('  tapering strands and read as quills; the model is made for the shells.')
    w('- The body under the coat is smooth: masses and joints, no fine muscle cuts, no pads under the paws, plain teeth.')
    w('- The eyes are small by request and go dark when the face is in shadow.')
    w('- In `death` the `coat` bone squeezes the hank ends in (the toon clip does that to drape its locks), which thins')
    w('  the hanks; ambient occlusion is baked in the rest pose (the lip keeps a faint mark where each tusk rests).')
    for line in WEAK_TEXT:
        w(line)
    w('')
    w('## Needs from the engine')
    w('')
    w('- **The UV map is in glTF space**: `TEXCOORD_0.x` = fur length share, `TEXCOORD_0.y` = hang, as `js/fur3d.js` reads')
    w('  them (in Blender the map holds 1 - hang, because the exporter flips v). Meshes without fur have no useful UVs.')
    w('- **Shell fur draws on the hanks too** (they wear `fur`, u about 0.4 at the root to 0.15 at the end), which is what')
    w('  makes them read as hair in the engine. In Blender previews, with no shells, they look like quills.')
    w('- **The coat is dark on its shadow side**: the shell shader takes the skin down to 0.42 under the coat and the')
    w('  scene shadows and AO come on top, so the side away from the sun goes near black. The vertex colours are already')
    w('  light (0.9 mid coat, AO strength 0.42); a little more fill or a higher floor in the shell ramp would show the face')
    w('  when the sun is behind the boss.')
    w('- **A white coat** (Cow Skin, or the palest fur colour) comes out blue-grey for the same reason: the white is')
    w('  shaded down inside the coat and lit by the sky.')
    w('- **Horns and claws** (bone family) pick up the green of the ground and the blue of the sky in shade and lose')
    w('  their own ivory and their dark tips (the tips are in `COLOR_0`, down to 0.4). Less environment on bone would help.')
    w('- **Fur under caps**: the fans that close the core under the default head and legs have u = 0 (neck) and 0.45')
    w('  (leg stumps), so nothing pokes through the head; nothing to do unless shells are made thicker than `fur_len`.')
    w('- **`tooth` and `tongue`** are new role names (bone and gloss families by the table, so they already map).')
    w('- **`glint`** is in the glow family and has a small emission (0.3): if the bloom makes the eye catch-lights flare,')
    w('  drop the emission for the role or tell me to remove the two spheres.')
    w('- **Seat height**: the bare hump tops out at about %.1f model units (the toon back at 12.9), the hanks on it a little higher; `SEAT_MAX` is 15.6.'
      % max(v.z * 0.85 for v in body_verts))
    for line in NEEDS_TEXT:
        w(line)
    w('- Coat tint and Cow Skin work as before: `fur` and `fur_spot` are one colour (%s, the light end) and' % FIN.PALETTE['fur'])
    w('  `COLOR_0` shades it; a third of the coat faces are `fur_spot`.')
    w('')
    with open(path, 'w', encoding='utf8', newline='\n') as fh:
        fh.write('\n'.join(L))
    print('wrote', path)


write_readme(README)
print('real boss: default look %d triangles; file %.0f KB; %.0f s' % (
    sum(INFO[n]['tris'] for n in DEFAULT_LOOK if n in INFO), SIZE / 1024, time.time() - T0))

# ------------------------------------------------------------------------------------------------ previews

if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    CR.preview_vertex_colors(list(OBJECTS.values()))
    CR.studio()
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    DEF = {s: 0 for s in FIN.SLOT_NAMES}
    FIN.show_look(OBJECTS, DEF)
    FIN.set_pose(arm)
    P = lambda n: os.path.join(PREVIEW, n + '.png')      # noqa: E731
    if 'turn' in ONLY:
        tiles = []
        for i, (yaw, pitch) in enumerate([(35, 14), (90, 6), (145, 16), (215, 16), (325, 14), (0, 8), (60, 52), (180, 10)]):
            tiles.append(CR.shoot(P('_turn%d' % i), target=(1.5, 0, 6.8), dist=60, yaw=yaw, pitch=pitch, lens=58, size=(960, 720)))
        FIN.sheet(P('turnaround'), tiles, 4)
        CR.shoot(P('hero'), target=(2.5, 0, 7.2), dist=50, yaw=38, pitch=12, lens=55, size=(1600, 1100))
        CR.shoot(P('side'), target=(1.0, 0, 7.2), dist=58, yaw=90, pitch=4, lens=60, size=(1600, 1000))
    if 'face' in ONLY:
        CR.shoot(P('face'), target=(11.5, 0, 9.6), dist=24, yaw=32, pitch=6, lens=60, size=(1400, 1100))
        CR.shoot(P('face_front'), target=(11.5, 0, 9.8), dist=26, yaw=4, pitch=4, lens=60, size=(1200, 1000))
        CR.shoot(P('face_side'), target=(11.5, 0, 9.6), dist=24, yaw=88, pitch=2, lens=60, size=(1200, 1000))
        CR.shoot(P('paw'), target=(5.5, 4.2, 1.6), dist=13, yaw=50, pitch=18, lens=55, size=(1000, 800))
    if 'small' in ONLY:
        # about the size it is on screen in the game, from the game's 3/4 camera
        CR.shoot(P('small'), target=(0, 0, 5), dist=150, yaw=70, pitch=42, lens=60, size=(640, 400))
    if 'poses' in ONLY:
        shots = [('idle', 0.6), ('idle', 1.6), ('walk', 0.15), ('walk', 0.45), ('swipe', 0.12), ('swipe', 0.22),
                 ('stomp', 0.55), ('stomp', 0.85), ('breath', 0.9), ('roar', 0.45), ('death', 0.9), ('death', 1.8),
                 ('tail', 0.3), ('summon', 0.5), ('charge_run', 0.1), ('stunned', 0.8)]
        tiles = []
        for clip, t in shots:
            FIN.set_pose(arm, clip, t)
            tiles.append(CR.shoot(P('_pose_%s_%d' % (clip, round(t * 100))), target=(1.5, 0, 7.5), dist=66, yaw=52,
                                  pitch=14, lens=55, size=(800, 640)))
        FIN.sheet(P('poses'), tiles, 4)
        for clip, t, yaw in (('roar', 0.45, 30), ('stomp', 0.6, 60), ('death', 1.8, 60), ('walk', 0.3, 90)):
            FIN.set_pose(arm, clip, t)
            CR.shoot(P('pose_%s' % clip), target=(2.5, 0, 8), dist=58, yaw=yaw, pitch=10, lens=55, size=(1280, 960))
        FIN.set_pose(arm)
    if 'look' in ONLY:
        # --look head=2,horns=1[;head=3...] [--views face,hero,rear,top,side,feet] [--pose clip:time]: looks, close up
        VIEWS = {'face': ((11.5, 0, 10.2), 30, 32, 8), 'face2': ((12.5, 0, 10.2), 34, 78, 4),
                 'front': ((11.5, 0, 10.2), 34, 4, 6), 'hero': ((2.5, 0, 7.6), 54, 38, 12),
                 'rear': ((-4, 0, 8.5), 50, 142, 16), 'top': ((0, 0, 8), 60, 62, 52), 'side': ((0, 0, 7.5), 62, 90, 5),
                 'feet': ((2, 3, 2.2), 30, 52, 16), 'back': ((-2, 0, 11.5), 40, 110, 30), 'tail': ((-13, 0, 9.5), 34, 130, 12),
                 'game': ((0, 0, 5), 110, 70, 42)}
        views = arg('--views', 'face,hero').split(',')
        pose = arg('--pose')
        for li, spec in enumerate(arg('--look', '').split(';')):
            look = dict(DEF)
            for kv in spec.split(','):
                if '=' in kv:
                    look[kv.split('=')[0]] = int(kv.split('=')[1])
            FIN.show_look(OBJECTS, look)
            if pose:
                FIN.set_pose(arm, pose.split(':')[0], float(pose.split(':')[1]))
            else:
                FIN.set_pose(arm)
                FIN.long_neck(arm, look.get('neck') == 3, tuple(G['LONG'] * G['GS']))
            bpy.context.view_layer.update()
            tiles = []
            for vn in views:
                tg, dist, yaw, pitch = VIEWS[vn]
                if look.get('neck') == 3 and vn.startswith(('face', 'front')):
                    tg = (tg[0] + 3.5, tg[1], tg[2] + 2.2)
                tiles.append(CR.shoot(P('_look%d_%s' % (li, vn)), target=tg, dist=dist, yaw=yaw, pitch=pitch, lens=55,
                                      size=(1000, 800)))
            FIN.sheet(P('look_' + (arg('--tag', '') or str(li)) + ('' if li == 0 or not arg('--tag') else '_%d' % li)), tiles,
                      min(len(tiles), 3))
        FIN.set_pose(arm)
        FIN.long_neck(arm, False, (0, 0, 0))
        FIN.show_look(OBJECTS, DEF)
    if 'slots' in ONLY:
        for slot in FIN.SLOT_NAMES:
            if SLOTS_ONLY and slot not in SLOTS_ONLY:
                continue
            n = len(boss_parts.SLOTS[slot])
            tiles = []
            for i in range(n):
                look = dict(DEF)
                look[slot] = i
                FIN.show_look(OBJECTS, look)
                FIN.long_neck(arm, slot == 'neck' and i == 3, tuple(G['LONG'] * G['GS']))
                bpy.context.view_layer.update()
                for j, (yaw, pitch, tg, dist) in enumerate(
                        [(40, 16, (2, 0, 7.5), 64), (120, 22, (0, 0, 7.5), 66)] if slot not in ('head', 'horns') else
                        [(35, 10, (9, 0, 10.5), 40), (80, 8, (9, 0, 10.5), 40)]):
                    tiles.append(CR.shoot(P('_slot_%s_%d_%d' % (slot, i, j)), target=tg, dist=dist, yaw=yaw, pitch=pitch,
                                          lens=55, size=(800, 640)))
            FIN.long_neck(arm, False, (0, 0, 0))
            FIN.sheet(P('slot_' + slot), tiles, 4 if n > 3 else 2)
        FIN.show_look(OBJECTS, DEF)
    print('previews in', PREVIEW)

