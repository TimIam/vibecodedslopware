"""Finished character models for Aisle of the Damned: the ten heroes, the store staff and the customers.

Replaces the blockout GLBs of the same names in assets/blockout/ (see docs/MODELS.md). Each character is one
skinned mesh (painted vertex colours with baked ambient occlusion, a few PBR materials) on a shared humanoid
rig. There are no baked clips: js/chars.js animates the bones at run time (idle, walk, attack, cast, hit,
death), so the bones here are all axis-aligned (identity rest rotation) and named exactly as chars.js expects.

Run headless:
  blender --background --factory-startup --python aisle-of-the-damned/tools/art/characters.py
  (add `-- --only hero_bouncer,staff_guard` to rebuild a few)

Conventions: 1 unit = 1 m, origin on the floor, the character faces -Y, its left hand is +X.
Hand props are modelled in a "hold frame": origin in the fist, +Z up and -Y forward *when the forearm is
horizontal* (chars.js idles with the elbow bent, so a staff modelled along Z stands upright in the game).

Round 2 (see docs/MODELS.md "Characters, round 2"):
  races     every hero is built once per race: hero_<class>.glb is the hearthfolk, hero_<class>__<race>.glb the
            mosskin / brassborn / tuskling / glimmerfae (RACES: proportions, leg length, skin, head features).
  parts     a hero GLB holds several meshes on one rig: the body, p_hat (the class hat: hidden under a helmet),
            p_helm and p_shoulders (shown when those slots are equipped) and p_prop_<slot> (the class's signature
            weapon for that slot: shown when a weapon of that type is equipped). chars.js toggles them.
  regions   surfaces are tagged with the gear slot they belong to and whether they are its trim (charlib reg /
            trim), so the shader restyles a slot by the rarity of what is equipped there.
  springs   extra bones chars.js simulates: skirt_F / skirt_B (coats, robes, aprons), sp_* (balloon, hair, packs,
            capes, tails, the mosskin cap), wing_L / wing_R (glimmerfae), key (the brassborn wind-up key).
  kit       char_gear.glb: the plain weapons of every type (rigid, in the hold frame) for when the equipped type
            is not the class's signature one.

Round 3 (docs/MODELS.md "Characters, round 3"):
  races     staff and customers are built once per race too (staff_guard__tuskling.glb ...; not customer_disguised).
  trim      wider trim everywhere (helmet bands, pauldron rims, belts, armbands, hems, boot cuffs) so a rarity reads
            at the default zoom; legband=True gives a class a band above the knee.
  skills    part("skill_<name>"): a prop for one skill (the auditor's stamp and bill, the mender's lunchbox, apple,
            jam jar, spray bottle and family pack). chars.js shows it only while that skill plays.
  AOTD_CHAR_OUT=<dir> builds somewhere else (to look before replacing what the game loads).
"""
import bpy, os, sys, math
from math import sin, cos, pi, radians

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import charlib as L
from charlib import R, T, at, loft, ell, rbox, pipe, torus, shell, prism, tone, mixc, col, reg, trim, part
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.environ.get("AOTD_CHAR_OUT") or os.path.join(ROOT, "assets", "blockout")
ONLY = None
if "--only" in sys.argv:
    ONLY = sys.argv[sys.argv.index("--only") + 1].split(",")
ONLY_RACES = None
if "--races" in sys.argv:
    ONLY_RACES = sys.argv[sys.argv.index("--races") + 1].split(",")

# ------------------------------------------------------------------ races (heroes only)
# mul: multiplied into the class's body numbers. leg: leg length (the hips come down, the torso and arms do not
# shrink). skin / skin_m: painted skin colour and its material.
RACES = {
    "hearthfolk": dict(mul={}, leg=1.0),
    "mosskin": dict(mul=dict(h=0.95, sw=0.95, bulk=1.05, limb=1.16, head=1.05, hand=1.06, foot=1.14, neck=1.3, hipw=1.06), leg=0.86,
                    skin="#bfd492"),
    "brassborn": dict(mul=dict(h=0.9, sw=1.06, bulk=1.1, limb=1.24, head=1.13, hand=1.2, foot=1.2, neck=1.35, hipw=1.08), leg=0.7,
                      skin="#d6a84a", skin_m="metal"),
    "tuskling": dict(mul=dict(h=1.07, sw=1.08, bulk=1.1, limb=1.13, head=1.05, hand=1.12, foot=1.1, neck=1.4, jaw=1.2), leg=0.97,
                     skin="#b98068"),
    "glimmerfae": dict(mul=dict(h=0.74, sw=0.88, bulk=0.86, limb=0.84, head=1.2, hand=0.95, foot=0.92, neck=0.82), leg=0.95,
                       skin="#d9c6fa"),
}
RACE = "hearthfolk"       # the race being built (main() sets it)


class O(dict):
    __getattr__ = dict.get

    def __setattr__(self, k, v):
        self[k] = v


DEF = dict(h=1.0, sw=1.0, bulk=1.0, belly=0.0, limb=1.0, head=1.12, hand=1.1, foot=1.0, hipw=1.0, arm=1.0, neck=1.0, jaw=1.0,
           forearm=1.0, skin="skin", shirt="uniform", shirt_m="cloth", sleeve=None, sleeve_m=None, sleeve_len="long", fore=None,
           fore_m=None, glove=None, glove_m="cloth", pants="pants", pants_m="cloth", shirt_z=0.95, boots="boot", boots_m="cloth",
           boot_top=0.30, sole="sole", hands=("L", "R"), toe=1.0, race="hearthfolk", skin_m="skin", cap=("#c9503a", "cream"), norace=False)


# ------------------------------------------------------------------ the shared body
def torso_w(z):
    if z < 0.86:
        return {"hips": 1.0}
    if z < 1.0:
        t = (z - 0.86) / 0.14
        return {"hips": 1 - t, "spine": t}
    if z < 1.17:
        t = (z - 1.0) / 0.17
        return {"spine": 1 - t, "chest": t}
    if z < 1.43:
        return {"chest": 1.0}
    return {"chest": 0.4, "neck": 0.6}


def skirt_w(p):
    """Weights for cloth that hangs below the hips. It hangs from the hips and its front and back follow the two
    skirt bones (skirt_F / skirt_B), which chars.js swings to stay clear of whichever leg is furthest forward /
    back and lets trail at a run. (Round 1 weighted it to the nearer thigh: at a run each side flared with its
    own leg and the hem tore open down the middle.)"""
    if p.z >= 0.86:
        return torso_w(p.z)
    t = max(0.0, min(1.0, (0.86 - p.z) / 0.36))
    t = t * (2 - t) * 0.94
    a = math.atan2(p.x, -p.y)                    # 0 = straight ahead
    f = max(0.0, cos(a)) ** 0.7
    b = max(0.0, -cos(a)) ** 0.7
    return {"hips": 1 - t * (f + b), "skirt_F": t * f, "skirt_B": t * b}


def chain_w(bones, z0, z1, axis=2):
    """Weight function for something hanging / standing on a chain of spring bones: the first bone at z0, the
    last at z1 (along the given world axis), blended in between."""
    def fn(p):
        t = (p[axis] - z0) / (z1 - z0) if z1 != z0 else 0.0
        t = max(0.0, min(1.0, t)) * (len(bones) - 1)
        i = min(len(bones) - 2, int(t)) if len(bones) > 1 else 0
        if len(bones) == 1:
            return {bones[0]: 1.0}
        k = t - i
        return {bones[i]: 1 - k, bones[i + 1]: k}
    return fn


def bone(B, name, pos, parent):
    """Add a spring / extra bone at a body-space point."""
    B.J[name] = (tuple(pos), parent)
    return name


def prof_at(B, z):
    p = B.prof
    if z <= p[0][0]:
        return p[0][1:]
    for a, b in zip(p, p[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(a[i] + (b[i] - a[i]) * t for i in (1, 2, 3))
    return p[-1][1:]


def torso_rings(B, z0, z1, off=0.0, c=None, w=None):
    zs = sorted(set([z0, z1] + [p[0] for p in B.prof if z0 < p[0] < z1]))
    out = []
    for z in zs:
        rx, ry, y = prof_at(B, z)
        out.append(R(z, rx + off, ry + off, c, y=y, w=w or (skirt_w if z < 0.86 else torso_w(z))))
    return out


def front_y(B, z, x, off=0.0):
    rx, ry, y = prof_at(B, z)
    n = B.tn
    t = max(0.0, 1 - abs(x / (rx + off)) ** n)
    return y - (ry + off) * t ** (1 / n)


def _interp(tab, z):
    if z >= tab[0][0]:
        return tab[0][1]
    for a, b in zip(tab, tab[1:]):
        if z >= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return a[1] + (b[1] - a[1]) * t
    return tab[-1][1]


def _limb(tab, z0, z1, color, wfn, m, x=0.0, off=0.0, seg=10, caps="rr", ry=1.0, flare0=0.0, flare1=0.0, y=0.0):
    """Loft a stretch (z0 high .. z1 low) of a limb whose radius table is tab [(z, r)] from the top down."""
    zs = sorted(set([z0, z1] + [t[0] for t in tab if z1 < t[0] < z0]), reverse=True)
    rs = []
    for i, z in enumerate(zs):
        r = _interp(tab, z) + off + (flare0 if i == 0 else 0) + (flare1 if i == len(zs) - 1 else 0)
        rs.append(R(z, r, r * ry, color, x=x, y=y, w=wfn(z)))
    loft(rs, seg=seg, m=m, caps=caps)


def body(**kw):
    o = O(DEF); o.update(kw)
    o.hero = o.skin == HERO
    if RACE != "hearthfolk" and not o.norace:            # another race: its proportions and skin
        rc = RACES[RACE]
        o.race = RACE
        for k, v in rc["mul"].items():
            o[k] = o[k] * v
        if o.hero:
            o.skin = rc["skin"]
        else:                                            # staff and customers keep how dark or pale they were
            lum = lambda c: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]
            o.skin = tone(rc["skin"], max(0.7, min(1.0, 0.5 + 0.5 * lum(col(o.skin)) / lum(col("skin")))))
        o.skin_m = rc.get("skin_m", "skin")
    B = O(o=o)
    B.hero = o.hero
    b, sw, be = o.bulk, o.sw, o.belly
    sm = o.skin_m
    B.prof = [
        (0.76, 0.12 * b, 0.10 * b, 0.0),
        (0.82, 0.175 * b * o.hipw, 0.13 * b, 0.0),
        (0.90, 0.185 * b * o.hipw, 0.135 * b + be * 0.5, -be * 0.3),
        (1.02, 0.165 * b + be, 0.122 * b + be * 1.3, -be * 0.9),
        (1.14, 0.195 * b * (0.5 + 0.5 * sw) + be * 0.6, 0.14 * b + be * 0.9, -0.005 - be * 0.6),
        (1.27, 0.225 * b * sw, 0.152 * b, -0.012),
        (1.36, 0.24 * b * sw, 0.14 * b, -0.005),
        (1.425, 0.205 * b * sw, 0.112 * b, 0.0),
        (1.465, 0.082 * o.neck, 0.078 * o.neck, 0.005),
    ]
    B.tn = 2.5
    sx = B.sx = 0.232 * b * sw + 0.018
    hx = B.hx = 0.105 * o.hipw * (0.6 + 0.4 * b)
    L1 = B.L1 = 0.27 * o.arm
    L2 = B.L2 = 0.25 * o.arm
    SH = B.SH = 1.385
    J = B.J = {"root": ((0, 0, 0), None), "hips": ((0, 0, 0.88), "root"), "spine": ((0, 0, 1.0), "hips"),
               "chest": ((0, 0, 1.17), "spine"), "neck": ((0, 0, 1.455), "chest"), "head": ((0, 0, 1.53), "neck"),
               "skirt_F": ((0, -0.1, 0.87), "hips"), "skirt_B": ((0, 0.1, 0.87), "hips")}
    # torso
    zs = sorted(set([p[0] for p in B.prof] + [o.shirt_z - 0.006, o.shirt_z + 0.006]))
    lo = [R(z, *prof_at(B, z)[:2], o.pants, y=prof_at(B, z)[2], w=torso_w(z)) for z in zs if z < o.shirt_z]
    hi = [R(z, *prof_at(B, z)[:2], o.shirt, y=prof_at(B, z)[2], w=torso_w(z)) for z in zs if z > o.shirt_z]
    with reg("legs"):
        loft(lo, seg=16, n=B.tn, m=o.pants_m, caps="rf")
    with reg("chest"):
        loft(hi, seg=16, n=B.tn, m=o.shirt_m, caps="ff")
    loft([R(1.42, 0.078 * o.neck, c=tone(o.skin, 0.9), w="neck"), R(1.58, 0.066 * o.neck, c=o.skin)], seg=10, m=sm, caps="ff")
    # arms (straight down; chars.js poses them)
    B.armM, B.grip, B.hold = {}, {}, {}
    dl = 0.086 * o.limb
    fo = o.forearm
    atab = [(0.035, dl * 0.72), (-0.03, dl), (-0.12, dl * 0.93), (-L1 + 0.06, dl * 0.80), (-L1, dl * 0.76),
            (-L1 - 0.07, dl * 0.88 * fo), (-L1 - L2 + 0.06, dl * 0.76 * fo), (-L1 - L2, dl * 0.66 * fo)]
    zend = -L1 - L2
    zs_ = {"long": zend, "short": -0.15, "elbow": -L1 - 0.02, "none": 0.5}[o.sleeve_len]
    for s, n in ((1, "L"), (-1, "R")):
        J["upperarm_" + n] = ((s * sx, 0, SH), "chest")
        J["forearm_" + n] = ((s * sx, 0, SH - L1), "upperarm_" + n)
        J["hand_" + n] = ((s * sx, 0, SH - L1 - L2), "forearm_" + n)
        B.armM[n] = T((s * sx, 0, SH))
        B.grip[n] = T((s * sx, 0, SH - L1 - L2 - 0.05))
        B.hold[n] = B.grip[n] @ T(rot=(90, 0, 0))

        def aw(z, n=n):
            if z > -L1 + 0.055:
                return {"upperarm_" + n: 1.0}
            if z > -L1 - 0.055:
                t = (-L1 + 0.055 - z) / 0.11
                return {"upperarm_" + n: 1 - t, "forearm_" + n: t}
            return {"forearm_" + n: 1.0}
        with at(B.armM[n]):
            if zs_ > zend + 0.001:       # some bare / armoured forearm shows
                top = min(0.035, zs_ + 0.03)
                with reg("hands" if o.fore else "none"):
                    _limb(atab, top, zend, o.fore or o.skin, aw, o.fore_m or (sm if not o.fore else "cloth"))
            if zs_ < 0.4:                # a sleeve
                with reg("chest"):
                    _limb(atab, 0.035, zs_, o.sleeve or o.shirt, aw, o.sleeve_m or o.shirt_m, off=0.007, flare1=0.006 if zs_ > zend + 0.001 else 0.0)
                    if zs_ > zend + 0.001 and o.hem is not False:   # a hem band where the sleeve stops
                        rr = _interp(atab, zs_) + 0.02
                        with trim():
                            loft([R(zs_ + 0.062, rr - 0.002, c=o.hem or tone(o.sleeve or o.shirt, 0.72), w=aw(zs_)), R(zs_ - 0.004, rr + 0.004)], seg=10, m=o.sleeve_m or o.shirt_m, caps="ff")
                    elif o.hero and o.hem is not False:             # long sleeves: an armband below the shoulder
                        za = -0.2
                        rr = _interp(atab, za) + 0.02
                        with trim():
                            loft([R(za + 0.07, rr, c=o.hem or tone(o.sleeve or o.shirt, 0.72), w=aw(za)), R(za, rr + 0.002)], seg=10, m=o.sleeve_m or o.shirt_m, caps="ff")
        if n in o.hands:
            with at(B.grip[n], "hand_" + n), reg("hands" if o.glove else "none"):
                hc = o.glove or o.skin
                hm = o.glove_m if o.glove else sm
                k = o.hand
                rbox((0.105 * k, 0.135 * k, 0.125 * k), (0, 0, 0), hc, r=0.042 * k, m=hm)
                ell((-s * 0.045 * k, -0.062 * k, 0.012), (0.032 * k, 0.045 * k, 0.036 * k), tone(hc, 0.96), m=hm, seg=8, rings=5)
    # legs
    tl = B.tl = 0.105 * o.limb * (0.55 + 0.45 * b)
    ltab = [(0.87, tl * 0.9), (0.74, tl), (0.56, tl * 0.84), (0.43, tl * 0.76), (0.33, tl * 0.82), (0.15, tl * 0.62), (0.09, tl * 0.60)]
    bt = o.boot_top
    for s, n in ((1, "L"), (-1, "R")):
        J["thigh_" + n] = ((s * hx, 0, 0.82), "hips")
        J["shin_" + n] = ((s * hx, 0, 0.43), "thigh_" + n)
        J["foot_" + n] = ((s * hx, 0, 0.09), "shin_" + n)

        def lw(z, n=n):
            if z > 0.80:
                return {"hips": 0.5, "thigh_" + n: 0.5}
            if z > 0.49:
                return {"thigh_" + n: 1.0}
            if z > 0.37:
                t = (0.49 - z) / 0.12
                return {"thigh_" + n: 1 - t, "shin_" + n: t}
            if z > 0.15:
                return {"shin_" + n: 1.0}
            return {"shin_" + n: 0.5, "foot_" + n: 0.5}
        with reg("legs"):
            _limb(ltab, 0.87, bt - 0.03, o.pants, lw, o.pants_m, x=s * hx, ry=1.08)
        with reg("feet"):
            _limb(ltab, bt, 0.09, o.boots, lw, o.boots_m, x=s * hx, off=0.014 * o.foot, flare0=0.012, ry=1.08)
            rr = _interp(ltab, bt) + 0.014 * o.foot + 0.024           # the boot cuff: the feet slot's trim
            with trim():
                loft([R(bt + 0.03, rr, rr * 1.08, tone(o.boots, 0.8), x=s * hx, w=lw(bt)), R(bt - 0.045, rr - 0.004, (rr - 0.004) * 1.08, tone(o.boots, 0.8), x=s * hx)], seg=10, m=o.boots_m, caps="ff")
        if o.legband:                                                 # a band above the knee (the legs slot's trim) for a class that asks for one
            rr = _interp(ltab, 0.55) + 0.014
            with reg("legs", True):
                loft([R(0.575, rr, rr * 1.08, tone(o.pants, 0.72), x=s * hx, w=lw(0.56)), R(0.525, rr - 0.002, (rr - 0.002) * 1.08, tone(o.pants, 0.72), x=s * hx)], seg=10, m=o.pants_m, caps="ff")
            f = o.foot
            with at(None, "foot_" + n):
                rbox((0.15 * f, 0.31 * f, 0.13), (s * hx, -0.06 * f, 0.067), o.boots, r=0.036, m=o.boots_m)
                ell((s * hx, -0.165 * f, 0.068), (0.08 * f, 0.085 * f * o.toe, 0.058), tone(o.boots, 1.08), m=o.boots_m, seg=10, rings=5)
        with at(None, "foot_" + n):
            rbox((0.158 * o.foot, 0.318 * o.foot, 0.032), (s * hx, -0.06 * o.foot, 0.016), o.sole, r=0.013)
    # head
    B.headM = T((0, 0, 1.645 + (o.neck - 1) * 0.02 + (o.head - 1) * 0.15), scale=o.head)
    jw = o.jaw
    with at(B.headM, "head"):
        sk = o.skin
        loft([R(-0.172, 0.05 * jw, 0.05, tone(sk, 0.9), y=-0.03), R(-0.14, 0.098 * jw, 0.10, tone(sk, 0.94), y=-0.02),
              R(-0.07, 0.142 * (0.5 + 0.5 * jw), 0.146, sk, y=-0.006), R(0.0, 0.158, 0.166, sk), R(0.07, 0.156, 0.166, sk),
              R(0.125, 0.128, 0.142, sk), R(0.16, 0.08, 0.09, sk)], seg=14, n=2.15, m=sm, caps="pr", dome=0.3)
    race_body(B)
    return B


def cuff(B, n, c, r=0.085, zoff=0.0, m="cloth", h=0.05):
    """A flared cuff / bracer rim at the wrist (the hands slot's trim)."""
    z = -B.L1 - B.L2 + 0.02 + zoff
    with at(B.armM[n], "forearm_" + n), reg("hands", True):
        loft([R(z + h, r * 0.8, c=c), R(z, r), R(z - 0.012, r * 0.96)], seg=10, m=m, caps="ff")


def head_z(B):
    return 1.645 + (B.o.neck - 1) * 0.02 + (B.o.head - 1) * 0.15


# ------------------------------------------------------------------ races: what each adds to the shared body
def race_body(B):
    """Body features of the hero's race (called at the end of body()). Head features are in face()."""
    race, o = B.o.race, B.o
    sk, sm = o.skin, o.skin_m
    if race == "mosskin":
        # the cap: the top of the head, in the class's colour, on its own springy bone
        cc, sc = o.cap
        bone(B, "sp_cap", (0, 0.0, head_z(B) + 0.07 * o.head), "head")
        with at(B.headM, "sp_cap"):
            with at(T((0, 0.012, 0.062), (-10, 0, 0))):
                loft([R(-0.03, 0.09, 0.09, "#efe4c4"), R(-0.012, 0.2, 0.2, "#e6d9b4"), R(0.0, 0.262, 0.262, "#dccfa6"), R(0.014, 0.282, 0.282, tone(cc, 0.78)),
                      R(0.05, 0.27, 0.27, cc), R(0.105, 0.21, 0.21, cc), R(0.145, 0.12, 0.12, tone(cc, 1.08))], seg=16, caps="fr", dome=0.38)
                for i, (a, r_, z, k) in enumerate(((20, 0.2, 0.075, 1.0), (95, 0.16, 0.115, 0.8), (160, 0.22, 0.062, 0.9), (230, 0.15, 0.12, 0.7), (290, 0.215, 0.07, 1.0),
                                                   (340, 0.09, 0.155, 0.75), (128, 0.24, 0.04, 0.6), (262, 0.245, 0.04, 0.65))):
                    ell((cos(radians(a)) * r_, sin(radians(a)) * r_, z), (0.036 * k, 0.036 * k, 0.014), sc, seg=8, rings=4)
        # a frill of little shelf caps down the back of the neck
        with at(None, "chest"):
            for i, (x, z, r_) in enumerate(((-0.07, 1.4, 0.05), (0.06, 1.36, 0.04), (0.0, 1.31, 0.035))):
                ell((x, prof_at(B, z)[1] + prof_at(B, z)[2] + 0.02, z), (r_, r_ * 0.8, r_ * 0.45), cc, c2="#e6d9b4", seg=8, rings=4)
    elif race == "brassborn":
        # the wind-up key between the shoulder blades (chars.js turns the bone, a tick at a time) and rivets
        ky = prof_at(B, 1.3)[1] + prof_at(B, 1.3)[2]
        bone(B, "key", (0, ky + 0.02, 1.3), "chest")
        with at(T((0, ky, 1.3)), "key"):
            with at(T(rot=(-90, 0, 0))):
                stick(0.0, 0.2, 0.022, "#8a6a2c", m="metal", seg=8)
            for sx_ in (1, -1):
                torus(0.06, 0.02, "#f0c860", (sx_ * 0.068, 0.2, 0), rot=(90, 0, 0), seg=10, tseg=5, m="metal")
            rbox((0.06, 0.05, 0.05), (0, 0.2, 0), "#8a6a2c", r=0.012, m="metal")
        for s in (1, -1):
            for dz in (0.03, -0.1):
                ell((s * (B.sx + 0.075 * o.limb), 0, B.SH + dz), 0.02, "#7a5a22", m="metal", w={"upperarm_" + ("L" if s > 0 else "R"): 1.0}, seg=6, rings=4)
        loft([R(1.42, 0.096 * o.neck, c="#7a5a22", w="neck"), R(1.455, 0.1 * o.neck, c="#8a6a2c"), R(1.49, 0.092 * o.neck, c="#7a5a22")], seg=10, m="metal", caps="ff")   # neck ring
    elif race == "tuskling":
        # a bristly mane down the back of the neck and a tufted tail
        with at(B.headM, "head"):
            for i, (y, z, r_) in enumerate(((0.15, -0.02, 0.05), (0.16, -0.09, 0.055), (0.14, -0.155, 0.05))):
                ell((0, y, z), (0.035, r_, 0.06), "#3a2a22", c2="#221814", seg=6, rings=4, rot=(28 + i * 14, 0, 0))
        ty = prof_at(B, 0.88)[1] + prof_at(B, 0.88)[2]
        bone(B, "sp_tail", (0, ty, 0.88), "hips")
        pipe([(0, ty - 0.03, 0.9), (0.02, ty + 0.07, 0.86), (0.03, ty + 0.12, 0.78), (0.0, ty + 0.14, 0.7)], [0.02, 0.016, 0.012, 0.01], sk, seg=5, m=sm,
             w=[{"hips": 1.0}, {"sp_tail": 1.0}, {"sp_tail": 1.0}, {"sp_tail": 1.0}])
        ell((0.0, ty + 0.145, 0.66), (0.03, 0.03, 0.055), "#3a2a22", w="sp_tail", seg=6, rings=4)
    elif race == "glimmerfae":
        # two pairs of wings (wing_L / wing_R: chars.js flutters them)
        zy = prof_at(B, 1.3)[1] + prof_at(B, 1.3)[2]
        for s, n in ((1, "L"), (-1, "R")):
            bone(B, "wing_" + n, (s * 0.04, zy, 1.32), "chest")
            with at(T((s * 0.04, zy, 1.32), (0, 0, -s * 34)), "wing_" + n):
                ell((s * 0.3, 0.0, 0.2), (0.3, 0.008, 0.15), "#bfe6ff", c2="#e9d4ff", m="wing", seg=10, rings=4, rot=(0, -s * 34, 0))
                ell((s * 0.21, 0.01, -0.1), (0.2, 0.008, 0.11), "#e9d4ff", c2="#bfe6ff", m="wing", seg=10, rings=4, rot=(0, s * 28, 0))
                pipe([(0, 0, 0), (s * 0.2, -0.004, 0.16), (s * 0.5, -0.004, 0.36)], [0.014, 0.01, 0.004], "#f4f0ff", seg=4, m="glow_b")
                pipe([(0, 0, 0), (s * 0.16, 0.006, -0.08), (s * 0.36, 0.006, -0.19)], [0.012, 0.008, 0.004], "#f4f0ff", seg=4, m="glow_b")


def zmap(B):
    """Shorten the legs of the race being built: everything between the ankle and the hip line is squeezed, the
    rest of the body comes down with it. Things held in the hands move down rigidly (no squashed shields)."""
    k = RACES[B.o.race]["leg"] if B.o.race in RACES else 1.0
    if abs(k - 1.0) < 1e-6:
        return
    z0, z1 = 0.15, 0.86
    z1n = z0 + (z1 - z0) * k
    drop = z1 - z1n

    def f(z):
        if z <= z0:
            return z
        if z >= z1:
            return z - drop
        return z0 + (z - z0) * k
    g = L.G
    for i, v in enumerate(g.v):
        w = g.w[i]
        if any(b.startswith("hand_") and x > 0.99 for b, x in w.items()):
            v.z -= drop
        else:
            v.z = f(v.z)
    for b, (p, par) in list(B.J.items()):
        B.J[b] = ((p[0], p[1], f(p[2])), par)


# ------------------------------------------------------------------ faces, hair, hats (head frame)
def face(B, brow=0.0, brow_c="hair_brown", nose=1.0, mouth=None, eyes="dot", blush=False, ears=True):
    sk, sm, race = B.o.skin, B.o.skin_m, B.o.race
    with at(B.headM, "head"):
        if eyes == "void":
            for s in (1, -1):
                ell((s * 0.07, -0.15, 0.005), (0.048, 0.03, 0.04), "glow", m="glow", seg=8, rings=5, rot=(0, -s * 14, 0))
            return
        if race == "mosskin":
            for s in (1, -1):
                ell((s * 0.078, -0.146, -0.004), (0.031, 0.021, 0.042), "eye", m="gloss", seg=8, rings=5)
                ell((s * 0.078 + 0.009, -0.163, 0.014), (0.009, 0.006, 0.011), "white", m="gloss", seg=6, rings=4)
                ell((s * 0.118, -0.114, -0.052), (0.034, 0.02, 0.022), "#8fbf6a", m=sm, seg=8, rings=4)      # mossy cheeks
                if brow is not None:
                    rbox((0.06, 0.02, 0.018), (s * 0.078, -0.153, 0.056), tone(sk, 0.55), r=0.007, rot=(0, s * brow, 0))
            ell((0, -0.164, -0.04), (0.018, 0.02, 0.016), tone(sk, 0.86), m=sm, seg=6, rings=4)
            if mouth == "open":
                ell((0, -0.146, -0.095), (0.034, 0.018, 0.028), "eye", seg=8, rings=4)
            else:
                rbox((0.07 if mouth == "smile" else 0.05, 0.014, 0.012), (0, -0.148, -0.094), tone(sk, 0.5), r=0.005)
            return
        if race == "brassborn":
            for s in (1, -1):
                torus(0.044, 0.011, "#7a5a22", (s * 0.068, -0.158, 0.012), rot=(90, 0, 0), seg=10, tseg=5, m="metal")
                ell((s * 0.068, -0.156, 0.012), (0.036, 0.016, 0.036), "#ffe08a", m="glow_w", seg=10, rings=4)
                if brow is not None:
                    rbox((0.085, 0.024, 0.022), (s * 0.068, -0.158, 0.074), "#7a5a22", r=0.007, rot=(0, s * brow, 0), m="metal")
                with at(T((s * 0.158, 0.012, -0.012), (0, 90, 0))):                               # bolts for ears
                    loft([R(-0.02, 0.034, c="#8a6a2c"), R(0.022, 0.034), R(0.024, 0.02, c="#7a5a22"), R(0.04, 0.02)], seg=6, m="metal", caps="ff")
            rbox((0.03, 0.03, 0.03), (0, -0.168, -0.03), "#8a6a2c", r=0.008, m="metal")           # a rivet of a nose
            rbox((0.15, 0.02, 0.07), (0, -0.136, -0.105), tone(sk, 0.8), r=0.012, m="metal")      # jaw plate and its grille
            for x in (-0.045, -0.015, 0.015, 0.045):
                rbox((0.012, 0.012, 0.046), (x, -0.148, -0.105), "#3a2a12", r=0.003)
            return
        tusk = race == "tuskling"
        fae = race == "glimmerfae"
        ek = 1.28 if fae else 1.0
        nk = 0.6 if fae else 1.0
        if tusk:
            sn = mixc(sk, "#f2c0ac", 0.5)
            ell((0, -0.178, -0.052), (0.086, 0.078, 0.064), sn, m=sm, seg=10, rings=6)
            ell((0, -0.252, -0.048), (0.062, 0.02, 0.046), tone(sn, 1.08), m=sm, seg=10, rings=4)
            for s in (1, -1):
                ell((s * 0.024, -0.27, -0.042), (0.012, 0.008, 0.016), "eye", seg=6, rings=4)
                pipe([(s * 0.066, -0.168, -0.108), (s * 0.09, -0.212, -0.09), (s * 0.098, -0.232, -0.042), (s * 0.092, -0.236, 0.006)],
                     [0.024, 0.022, 0.015, 0.004], "#f6eeda", seg=6, m="gloss")
        else:
            ell((0, -0.16, -0.035), (0.03 * nose * nk, 0.042 * nose * nk, 0.032 * nose * nk), tone(sk, 0.9), m=sm, seg=8, rings=5)
        for s in (1, -1):
            ell((s * 0.066, -0.142, 0.012), (0.033 * ek, 0.022, 0.046 * ek), "#4a2a7a" if fae else "eye", m="gloss", seg=8, rings=5)
            ell((s * 0.066 + 0.01, -0.160, 0.032 * ek), (0.010 * ek, 0.006, 0.012 * ek), "white", m="gloss", seg=6, rings=4)
            if brow is not None:
                rbox((0.075, 0.022, 0.022), (s * 0.066, -0.152, 0.078 * (1.08 if fae else 1) - abs(brow) * 0.0004), brow_c, r=0.008, rot=(0, s * brow, 0))
            if tusk:        # leaf ears, up and out
                with at(T((s * 0.15, 0.035, 0.085), (-8, s * 40, 0))):
                    loft([R(-0.02, 0.032, 0.022, sk), R(0.05, 0.052, 0.02, sk), R(0.115, 0.032, 0.014, sk), R(0.158, 0.006, 0.006, tone(sk, 0.8))], seg=8, m=sm, caps="fp")
                    ell((0, -0.016, 0.058), (0.03, 0.008, 0.046), "#e8a696", m=sm, seg=6, rings=4)
            elif fae:       # long pointed ears, and feelers with a glowing tip
                with at(T((s * 0.152, 0.012, -0.006), (-6, s * 64, 0))):
                    loft([R(-0.01, 0.034, 0.022, sk), R(0.07, 0.036, 0.016, sk), R(0.15, 0.02, 0.01, tone(sk, 0.94)), R(0.215, 0.004, 0.004, tone(sk, 0.86))], seg=8, m=sm, caps="fp")
                pipe([(s * 0.05, -0.12, 0.15), (s * 0.075, -0.19, 0.25), (s * 0.1, -0.22, 0.31)], 0.006, sk, seg=4, m=sm)
                ell((s * 0.1, -0.222, 0.32), 0.022, "glow_b", m="glow_b", seg=6, rings=4)
            elif ears:
                ell((s * 0.16, 0.012, -0.012), (0.022, 0.038, 0.05), tone(sk, 0.93), m=sm, seg=8, rings=5)
            if blush or fae:
                ell((s * 0.105, -0.118, -0.045), (0.032, 0.02, 0.024), "blush", m=sm, seg=8, rings=4)
        if tusk:
            return
        if mouth == "smile":
            rbox((0.085, 0.02, 0.03), (0, -0.142, -0.098), "white", r=0.008)
            rbox((0.10, 0.018, 0.012), (0, -0.14, -0.082), "eye", r=0.005)
        elif mouth == "open":
            ell((0, -0.142, -0.1), (0.04, 0.02, 0.032), "eye", seg=8, rings=4)
        elif mouth == "line":
            rbox((0.06, 0.016, 0.012), (0, -0.146, -0.098), tone(sk, 0.55), r=0.005)


def _hairc(B, c):
    """Hair colour for the race: brassborn hair is cast copper, fae hair is pastel."""
    if B.o.race == "brassborn":
        return "#b5673a"
    if B.o.race == "glimmerfae":
        return mixc(c, "#f2e6ff", 0.45)
    return c


def hair(B, style="short", c="hair_brown"):
    if B.o.race == "mosskin":          # the cap is its hair
        return
    c = _hairc(B, c)
    hm = "metal" if B.o.race == "brassborn" else "cloth"
    with at(B.headM, "head"):
        c2 = tone(c, 0.72)
        if style == "bald":
            return
        if style == "slick":
            ell((0, 0.02, 0.05), (0.166, 0.176, 0.142), c, c2=c2, m="gloss")
            with part("hat"):
                ell((0, -0.105, 0.125), (0.11, 0.06, 0.04), c, m="gloss", seg=8, rings=4)
            return
        ell((0, 0.024, 0.048), (0.17, 0.18, 0.156), c, c2=c2, m=hm)
        if style == "bob":
            ell((0, 0.035, -0.03), (0.182, 0.165, 0.15), c, c2=c2, m=hm)
        if style == "long":
            ell((0, 0.06, -0.08), (0.175, 0.14, 0.2), c, c2=c2, m=hm)
        with part("hat"):               # everything that would poke through a helmet
            if style in ("short", "bun", "pony"):
                ell((0, -0.11, 0.125), (0.125, 0.07, 0.05), c, seg=8, rings=4, m=hm)
            if style == "bun":
                ell((0, 0.10, 0.19), (0.08, 0.08, 0.075), c, c2=c2, seg=10, rings=5, m=hm)
            if style in ("bob", "long"):
                ell((0, -0.105, 0.125), (0.135, 0.07, 0.055), c, seg=8, rings=4, m=hm)
            if style == "spiky":
                for i, (x, y, z, rz) in enumerate(((0, -0.1, 0.16, -30), (-0.08, -0.05, 0.17, -10), (0.08, -0.05, 0.17, -10), (0, 0.02, 0.2, 10),
                                                    (-0.09, 0.06, 0.16, 25), (0.09, 0.06, 0.16, 25), (0, 0.12, 0.15, 40))):
                    ell((x, y, z), (0.05, 0.05, 0.085), c if i % 2 else tone(c, 1.12), seg=6, rings=4, rot=(rz, x * 220, 0), m=hm)
            if style == "curly":
                for i, (x, y, z) in enumerate(((0, -0.1, 0.15), (-0.1, -0.06, 0.13), (0.1, -0.06, 0.13), (-0.14, 0.03, 0.09), (0.14, 0.03, 0.09),
                                               (0, 0.02, 0.19), (-0.09, 0.1, 0.15), (0.09, 0.1, 0.15), (0, 0.15, 0.08), (-0.13, 0.1, 0.02), (0.13, 0.1, 0.02))):
                    ell((x, y, z), 0.068, c if i % 2 else tone(c, 1.15), seg=8, rings=5, m=hm)
    if style == "pony":                 # the tail swings on its own bone
        bone(B, "sp_hair", (0, 0.19 * B.o.head, head_z(B) + 0.06 * B.o.head), "head")
        with at(B.headM, "sp_hair"):
            ell((0, 0.19, 0.06), (0.05, 0.06, 0.06), c, seg=8, rings=4, w="head", m=hm)
            ell((0, 0.225, -0.06), (0.045, 0.05, 0.13), c, c2=c2, seg=8, rings=5, rot=(-12, 0, 0), m=hm)


def beard(B, c="hair_brown", stache=True, chin=True, big=1.0):
    if B.o.race == "mosskin":
        return
    c = _hairc(B, c)
    hm = "metal" if B.o.race == "brassborn" else "cloth"
    with at(B.headM, "head"):
        if chin:
            ell((0, -0.095, -0.12), (0.115 * big, 0.085, 0.09 * big), c, c2=tone(c, 0.75), seg=10, rings=5, m=hm)
        if stache and B.o.race not in ("tuskling", "brassborn"):
            for s in (1, -1):
                ell((s * 0.042, -0.168, -0.072), (0.052 * big, 0.022, 0.024 * big), c, seg=8, rings=4, rot=(0, s * 18, 0), m=hm)


def glasses(B, c="black", lens=None, square=False):
    if B.o.race == "brassborn":         # it has lenses already
        return
    with at(B.headM, "head"):
        for s in (1, -1):
            if square:
                rbox((0.09, 0.012, 0.062), (s * 0.068, -0.172, 0.012), lens or "white", r=0.006, m="gloss")
                for dz in (0.034, -0.034):
                    rbox((0.098, 0.016, 0.012), (s * 0.068, -0.174, 0.012 + dz), c, r=0.004)
                for dx in (0.047, -0.047):
                    rbox((0.012, 0.016, 0.07), (s * 0.068 + dx, -0.174, 0.012), c, r=0.004)
            else:
                torus(0.043, 0.008, c, (s * 0.068, -0.17, 0.012), rot=(90, 0, 0), seg=10, tseg=5, m="gloss")
                if lens:
                    ell((s * 0.068, -0.168, 0.012), (0.04, 0.006, 0.04), lens, m="gloss", seg=10, rings=4)
            rbox((0.012, 0.16, 0.012), (s * 0.158, -0.09, 0.02), c, r=0.004)
        rbox((0.05, 0.012, 0.012), (0, -0.175, 0.02), c, r=0.004)


def shades(B, c="black"):
    if B.o.race == "brassborn":
        with at(B.headM, "head"):      # a tinted visor bar over the lenses instead
            rbox((0.29, 0.02, 0.03), (0, -0.172, 0.05), c, r=0.008, m="gloss")
        return
    with at(B.headM, "head"):
        rbox((0.30, 0.03, 0.062), (0, -0.158, 0.018), c, r=0.014, m="gloss")
        for s in (1, -1):
            rbox((0.014, 0.17, 0.02), (s * 0.158, -0.08, 0.03), c, r=0.005, m="gloss")
            rbox((0.05, 0.008, 0.012), (s * 0.085, -0.176, 0.034), "grey_l", r=0.003, m="gloss", rot=(0, 20, 0))


# Class hats live in the "hat" part: chars.js hides it when a helmet is equipped, and a mosskin (whose cap is
# its hat) is built without it.
def ballcap(B, c, brim=None, logo=None, back=False, up=16):
    with at(B.headM, "head"), part("hat"):
        ell((0, 0.012, 0.1), (0.18, 0.19, 0.125), c, c2=tone(c, 0.8), seg=14)
        y = 0.2 if back else -0.185
        ell((0, y, 0.088 if not back else 0.07), (0.125, 0.085, 0.017), brim or tone(c, 0.8), rot=(-up if not back else 8, 0, 0), seg=12, rings=4)
        ell((0, 0.012, 0.226), (0.022, 0.022, 0.012), brim or tone(c, 0.8), seg=6, rings=4)
        if logo:
            ell((0, -0.158, 0.15), (0.045, 0.012, 0.035), logo, seg=8, rings=4, rot=(-32, 0, 0))


def visor_hat(B, c="visor"):
    with at(B.headM, "head"), part("hat"):
        loft([R(0.058, 0.17, 0.178, c, y=0.005), R(0.115, 0.166, 0.174, c, y=0.005)], seg=14, caps="ff")
        ell((0, -0.19, 0.105), (0.145, 0.09, 0.016), c, rot=(-20, 0, 0), seg=12, rings=4)


def brimhat(B, c, band=None, brim=0.3, cr=0.15, ch=0.14, z=0.085, squash=1.0, tilt=(0, 0, 0), top=0.92, brim_c=None, pinch=1.0, droop=0.0, m="cloth", band_t=None):
    """A brimmed hat. Callers put it in the "hat" part themselves (with part("hat"): brimhat(...))."""
    with at(B.headM, "head"):
        with at(T((0, 0.01, z), tilt)):
            bc = brim_c or c
            loft([R(-0.014 - droop, brim * 0.97, brim * squash * 0.97, tone(bc, 0.75)), R(-droop, brim, brim * squash, bc), R(0.012, brim * 0.78, brim * squash * 0.78, bc),
                  R(0.02, cr + 0.012, (cr + 0.012) * 1.08, c), R(0.028, cr, cr * 1.08, band or c, t=band_t), R(0.062, cr * 0.99, cr * 1.07, band or c, t=band_t),
                  R(0.066, cr * 0.99, cr * 1.07, c, t=False if band_t else None), R(ch, cr * top * pinch, cr * top * 1.05, c)], seg=16, caps="fr", dome=0.25, m=m)


def hood(B, c, lining=None, tip=0.12, trim=None):
    if B.o.race == "mosskin":          # no hood over a mushroom cap: the cap wears the colour
        return
    ln = lining or tone(c, 0.45)
    hd = B.o.head
    bone(B, "sp_hood", (0, 0.1 * hd, head_z(B) + 0.1 * hd), "head")
    y0 = 0.09 * hd

    def hw(p):                          # the tip of the hood hangs on its own bone
        t = max(0.0, min(1.0, (p.y - y0) / (0.16 * hd)))
        return {"head": 1 - t, "sp_hood": t}
    with at(B.headM, "head"):
        with at(T((0, 0, 0.01), (-90, 0, 0))):   # loft axis -> +Y (backwards); local +y is down
            loft([R(-0.10, 0.135, 0.165, ln, w=hw), R(-0.168, 0.168, 0.2, ln, y=-0.005), R(-0.19, 0.188, 0.22, trim or c, y=-0.008), R(-0.172, 0.2, 0.23, trim or c, y=-0.008), R(-0.166, 0.202, 0.231, c, y=-0.008), R(-0.15, 0.205, 0.232, c, y=-0.008),
                  R(-0.04, 0.208, 0.232, c, y=-0.005), R(0.08, 0.19, 0.205, c, y=-0.02), R(0.17, 0.12, 0.13, tone(c, 0.9), y=-0.06 - tip * 0.3),
                  R(0.22 + tip * 0.3, 0.05, 0.055, tone(c, 0.85), y=-0.1 - tip * 0.6)], seg=14, caps="fr", n=2.2)


def collar(B, c, z=1.44, r=0.115, h=0.05, gap=50, tilt=0.03):
    with reg("chest", True):
        shell([R(z - 0.03, r + 0.022, r + 0.012, c, y=0.0, w="chest"), R(z + h + 0.012, r + tilt + 0.02, r + tilt + 0.01, c, y=0.0, w={"chest": 0.5, "neck": 0.5})], 270 + gap / 2, 630 - gap / 2, seg=12, thick=0.02)


# ------------------------------------------------------------------ helmets and shoulder pieces (parts "helm" / "shoulders")
# One per armour type; each class calls the one for its armour with its own colours. Region "head" / "shoulders":
# the trim (crest, band, rims) takes the rarity colour of the equipped piece.
def _helm_moss(B, c, m):
    """A mosskin wears its helmet as a band under the cap and a finial on top of it."""
    with at(B.headM, "head"), part("helm"), reg("head"):
        loft([R(0.012, 0.176, 0.184, c), R(0.03, 0.186, 0.194, c, t=True), R(0.085, 0.186, 0.194, c, t=True), R(0.094, 0.176, 0.184, c, t=False)], seg=14, caps="ff", m=m)
        rbox((0.03, 0.03, 0.11), (0, -0.19, 0.0), c, r=0.008, m=m)
        with at(T((0, 0.012, 0.062), (-10, 0, 0)), "sp_cap"), trim():
            loft([R(0.135, 0.06, c=c), R(0.16, 0.044), R(0.2, 0.028), R(0.27, 0.004)], seg=8, caps="fp", m=m)
            ell((0, 0, 0.2), 0.046, c, seg=8, rings=5, m=m)


def helm_plate(B, c="steel", c2="steel_d", crest="red", visor=True):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "metal")
    with at(B.headM, "head"), part("helm"), reg("head"):
        loft([R(-0.04, 0.186, 0.196, c2, y=0.012), R(0.0, 0.192, 0.202, c, y=0.01), R(0.07, 0.19, 0.2, c, y=0.01), R(0.13, 0.172, 0.186, c, y=0.014), R(0.18, 0.128, 0.14, c, y=0.018), R(0.212, 0.066, 0.074, c, y=0.02)],
             seg=14, m="metal", caps="fr", dome=0.3, n=2.15)
        loft([R(0.032, 0.199, 0.209, c2, y=0.01, t=True), R(0.1, 0.199, 0.209, c2, y=0.01, t=True)], seg=14, m="metal", caps="ff")      # brow band
        if visor:
            rbox((0.034, 0.03, 0.15), (0, -0.196, 0.0), c2, r=0.01, m="metal")                                                              # nose guard
        for s in (1, -1):                                                                                                                  # cheek plates
            with at(T((s * 0.168, -0.06, -0.075), (0, 0, s * 18))):
                rbox((0.03, 0.14, 0.13), (0, 0, 0), c, r=0.012, m="metal")
        with at(T(rot=(0, 0, -90))), trim():                                                                                               # the crest
            prism([(-0.17, 0.15), (-0.1, 0.265), (0.02, 0.305), (0.15, 0.26), (0.21, 0.13), (0.1, 0.2), (-0.06, 0.215)], 0.032, crest, bevel=0.008)


def helm_mail(B, c="#93a0b8", c2="#6f7c96", kettle=False):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "metal")
    with at(B.headM, "head"), part("helm"), reg("head"):
        if kettle:      # a brimmed war hat
            with at(T((0, 0.01, 0.07), (-8, 0, 0))):
                loft([R(-0.012, 0.3, 0.32, c2, t=True), R(0.0, 0.31, 0.33, c, t=True), R(0.008, 0.285, 0.303, c, t=False), R(0.02, 0.22, 0.235, c), R(0.03, 0.192, 0.202, c, t=True), R(0.085, 0.186, 0.196, c, t=True),
                      R(0.089, 0.184, 0.194, c, t=False), R(0.14, 0.14, 0.15, c), R(0.17, 0.07, 0.075, c)], seg=16, caps="fr", dome=0.3, m="metal")
        else:           # a coif under a round cap
            shell([R(-0.2, 0.15, 0.14, c2, y=0.03, w={"head": 0.5, "neck": 0.5}), R(-0.13, 0.176, 0.17, c2, y=0.035), R(-0.04, 0.18, 0.19, c, y=0.03), R(0.03, 0.178, 0.19, c, y=0.02)],
                  270 + 62, 630 - 62, seg=12, thick=0.012, m="metal", n=2.15)       # open at the face
            loft([R(0.02, 0.19, 0.2, c, y=0.012), R(0.085, 0.188, 0.198, c, y=0.012), R(0.135, 0.17, 0.184, c, y=0.014), R(0.182, 0.126, 0.138, c, y=0.018), R(0.212, 0.066, 0.074, c, y=0.02)], seg=14, caps="fr", dome=0.3, m="metal")
            loft([R(0.025, 0.199, 0.209, c2, y=0.012, t=True), R(0.09, 0.199, 0.209, c2, y=0.012, t=True)], seg=14, m="metal", caps="ff")
            with trim():
                ell((0, -0.205, 0.058), (0.036, 0.016, 0.042), "red", m="gloss", seg=8, rings=4)
                ell((0, 0.02, 0.215), (0.04, 0.04, 0.03), c2, m="metal", seg=8, rings=4)


def helm_leather(B, c="leather", c2="leather_d", goggles=True, feather=False, over_hood=False):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "cloth")
    k = 1.19 if over_hood else 1.0
    with at(B.headM, "head"), part("helm"), reg("head"):
        loft([R(0.0, 0.186 * k, 0.196 * k, c2, y=0.012), R(0.06, 0.188 * k, 0.198 * k, c, y=0.012), R(0.13, 0.17 * k, 0.184 * k, c, y=0.014), R(0.18, 0.126 * k, 0.138 * k, c, y=0.018), R(0.21, 0.066 * k, 0.074 * k, c, y=0.02)],
             seg=14, caps="fr", dome=0.3, n=2.15)
        loft([R(0.012, 0.194 * k, 0.204 * k, c2, y=0.012, t=True), R(0.072, 0.194 * k, 0.204 * k, c2, y=0.012, t=True)], seg=14, caps="ff")
        if not over_hood:
            for s in (1, -1):       # ear flaps
                with at(T((s * 0.172, 0.0, -0.05), (0, 0, s * 8))):
                    rbox((0.028, 0.13, 0.15), (0, 0, 0), c, r=0.012)
        if goggles:
            for s in (1, -1):
                with at(T((s * 0.07, -0.2 * k, 0.07), (-14, 0, 0))):
                    torus(0.046, 0.012, "brass", (0, 0, 0), rot=(90, 0, 0), seg=10, tseg=5, m="metal")
                    with trim():
                        ell((0, 0.002, 0), (0.04, 0.012, 0.04), "#bfe8ff", m="gloss", seg=10, rings=4)
            rbox((0.05, 0.014, 0.016), (0, -0.204 * k, 0.07), "brass", r=0.004, m="metal")
        if feather:
            with at(T((0.15, 0.04, 0.09), (-28, 14, 0))), trim():
                prism([(-0.012, 0.0), (0.03, 0.06), (0.045, 0.2), (0.02, 0.33), (-0.006, 0.36), (-0.03, 0.22), (-0.03, 0.08)], 0.012, "red", bevel=0.004)


def helm_cloth(B, c="purple_d", kind="circlet", r=0.2):
    if B.o.race == "mosskin":
        return _helm_moss(B, "gold", "metal")
    with at(B.headM, "head"), part("helm"), reg("head"):
        if kind == "circlet":       # a diadem that sits on the hood / the brow, with a gem
            with at(T((0, 0.0, 0.085), (-6, 0, 0))):
                loft([R(-0.026, r, r * 1.06, "gold_d", y=0.012, t=True), R(0.0, r + 0.008, (r + 0.008) * 1.06, "gold", y=0.012, t=True), R(0.026, r, r * 1.06, "gold_d", y=0.012, t=True)], seg=16, m="metal", caps="ff")
                for a in (0, 38, -38):
                    with at(T((sin(radians(a)) * (r + 0.004), -cos(radians(a)) * (r + 0.004) * 1.06 + 0.012, 0.0), (0, 0, -a))):
                        prism([(-0.022, 0.0), (0.022, 0.0), (0.0, 0.075 if a == 0 else 0.05)], 0.014, "gold", bevel=0.004, m="metal")
                with trim():
                    ell((0, -(r + 0.012) * 1.06 + 0.012, 0.024), (0.04, 0.024, 0.048), "glow_b", m="gloss", seg=8, rings=5)
        else:                       # a top hat with a band
            with at(T((0, 0.012, 0.11), (-7, 0, 3))):
                loft([R(-0.012, 0.235, 0.245, tone(c, 0.8)), R(0.0, 0.24, 0.25, c), R(0.012, 0.19, 0.2, c), R(0.02, 0.152, 0.16, c), R(0.026, 0.15, 0.158, c, t=True), R(0.1, 0.15, 0.158, c, t=True),
                      R(0.104, 0.147, 0.155, c, t=False), R(0.22, 0.158, 0.166, c)], seg=16, caps="fr", dome=0.12)


def spaulders(B, c, c2=None, m="cloth", r=(0.115, 0.12, 0.075), dz=0.03, point=False):
    """Light shoulder pieces (cloth / leather / mail), part "shoulders"."""
    with part("shoulders"), reg("shoulders"):
        for n, s in (("L", 1), ("R", -1)):
            w = {"chest": 0.4, "upperarm_" + n: 0.6}
            ell((s * (B.sx + 0.02), 0, B.SH + dz), r, c, c2=c2 or tone(c, 0.78), w=w, m=m, seg=12, rings=6)
            with trim():
                torus(r[1] * 0.97, 0.026, c2 or tone(c, 0.7), (s * (B.sx + 0.026), 0, B.SH + dz - 0.024), rot=(0, s * 16, 0), w=w, m=m, seg=12, tseg=5)
                ell((s * (B.sx + 0.03), 0, B.SH + dz + r[2] * 0.9), (0.034, 0.034, 0.022), c2 or tone(c, 0.7), w=w, m=m, seg=8, rings=4)
            if point:   # a flared point, mage style
                with at(T((s * (B.sx + 0.05), 0, B.SH + dz + 0.02), (0, s * 62, 0))), trim():
                    loft([R(0.0, 0.07, 0.085, c2 or c, w=w), R(0.1, 0.045, 0.06), R(0.19, 0.004, 0.004)], seg=8, caps="fp", m=m)


# ------------------------------------------------------------------ clothing on the torso
def apron(B, c="apron", top=1.33, bot=0.5, hw=64, bib_hw=40, waist=1.0, pocket=True, strap="apron_d"):
    rx, ry, yc = prof_at(B, 0.82)
    k = thigh_out(B)                 # hang clear of the thighs (thick legs stick out past the hips)
    low = [R(bot, rx + 0.03, ry + 0.035 + k, tone(c, 0.92), y=yc, w=skirt_w), R(0.66, rx + 0.022, ry + 0.028 + k, c, y=yc, w=skirt_w)]
    mid = torso_rings(B, 0.82, waist + 0.02, 0.012, c)
    for r in mid:
        r["ry"] += k * max(0.0, min(1.0, (0.97 - r["z"]) / 0.15))
    shell(low + mid, 270 - hw, 270 + hw, seg=10, thick=0.013, n=B.tn)
    if top > waist:
        shell(torso_rings(B, waist, top, 0.012, c), 270 - bib_hw, 270 + bib_hw, seg=8, thick=0.013, n=B.tn)
        with at(None, "chest"):
            torus(0.125, 0.012, strap, (0, 0.0, 1.43), rot=(22, 0, 0), seg=12, tseg=5, squash=0.95)
    rx, ry, yc = prof_at(B, waist)
    loft([R(waist - 0.016, rx + 0.016, ry + 0.016, strap, y=yc, w=torso_w(waist)), R(waist + 0.016, rx + 0.016, ry + 0.016, strap, y=yc)], seg=16, n=B.tn, caps="ff")
    if pocket:
        z = 0.84
        rbox((0.2, 0.02, 0.1), (0, front_y(B, z, 0, 0.03) - k, z), tone(c, 0.93), r=0.008, w="hips")


def thigh_out(B):
    """How far the front of the thighs sits outside the hip profile (0 for slim legs)."""
    rx, ry, yc = prof_at(B, 0.82)
    return max(0.0, B.tl * 1.08 / 0.9 + 0.014 - ry)


def coat(B, c, top=1.47, bot=0.2, off=0.02, flare=0.07, gap=0, trim=None, thick=0.016, low_c=None, region="chest"):
    """Closed robe (gap=0) or open coat (gap = degrees of opening at the front)."""
    rx, ry, yc = prof_at(B, 0.84)
    lc = low_c or c
    low = [R(bot, rx + off + flare, ry + off + flare * 1.15, trim or tone(lc, 0.85), y=yc, w=skirt_w, t=True),
           R(bot + 0.075, rx + off + flare * 0.96, ry + off + flare * 1.1, trim or lc, y=yc, w=skirt_w, t=True),
           R(bot + 0.085, rx + off + flare * 0.95, ry + off + flare * 1.08, lc, y=yc, w=skirt_w, t=False),
           R(0.6, rx + off + flare * 0.45, ry + off + flare * 0.55, lc, y=yc, w=skirt_w)]
    if bot > 0.56:
        low = low[:3]
    rs = low + torso_rings(B, 0.84, top, off, c)
    with reg(region):
        if gap:
            shell(rs, 270 + gap / 2, 630 - gap / 2, seg=18, thick=thick, n=B.tn)
        else:
            under = [R(bot + 0.03, 0.03, 0.03, "black", w="hips", t=False)]
            loft(under + rs, seg=18, n=B.tn, caps="ff")


def vest(B, c, z0=0.97, z1=1.43, gap=34, off=0.014, thick=0.013):
    with reg("chest"):
        shell(torso_rings(B, z0, z1, off, c), 270 + gap / 2, 630 - gap / 2, seg=16, thick=thick, n=B.tn)


def tabard(B, c, top=1.42, bot=0.55, hw=36, trim="gold", back=True, off=0.016):
    rx, ry, yc = prof_at(B, 0.82)
    k = thigh_out(B)
    low = [R(bot, rx + 0.03, ry + 0.04 + k, trim, y=yc, w=skirt_w, t=True), R(bot + 0.07, rx + 0.03, ry + 0.04 + k, trim, y=yc, w=skirt_w, t=True),
           R(bot + 0.08, rx + 0.03, ry + 0.04 + k, c, y=yc, w=skirt_w, t=False), R(0.7, rx + 0.022, ry + 0.03 + k, c, y=yc, w=skirt_w)]
    rs = low + torso_rings(B, 0.82, top, off, c)
    for r in rs:
        if 0.8 < r["z"] < 0.97:
            r["ry"] += k * max(0.0, min(1.0, (0.97 - r["z"]) / 0.15))
    with reg("chest"):
        shell(rs, 270 - hw, 270 + hw, seg=8, thick=0.014, n=B.tn)
        if back:
            shell(rs, 90 - hw, 90 + hw, seg=8, thick=0.014, n=B.tn)


def belt(B, c="leather_d", z=0.955, h=0.05, buckle="gold", off=0.014, m="cloth"):
    rx, ry, yc = prof_at(B, z)
    hb = max(h, 0.062) if B.hero else h
    with reg("waist"), trim():
        loft([R(z - hb / 2, rx + off + 0.004, ry + off + 0.004, c, y=yc, w=torso_w(z)), R(z + hb / 2, rx + off + 0.004, ry + off + 0.004, c, y=yc)], seg=16, n=B.tn, caps="ff", m=m)
        if buckle:
            rbox((0.1, 0.026, hb + 0.04), (0, front_y(B, z, 0, off) - 0.01, z), buckle, r=0.01, m="metal", w=torso_w(z))
        else:
            rbox((0.07, 0.02, hb + 0.02), (0, front_y(B, z, 0, off) - 0.006, z), tone(c, 1.25), r=0.008, w=torso_w(z))


def pauldron(B, n, c, r=(0.13, 0.135, 0.1), dz=0.035, m="metal", rim=None, layers=2):
    s = 1 if n == "L" else -1
    w = {"chest": 0.45, "upperarm_" + n: 0.55}
    with reg("shoulders"):
        ell((s * (B.sx + 0.025), 0, B.SH + dz), r, c, c2=tone(c, 0.8), w=w, m=m, seg=12, rings=6)
        if layers > 1:
            ell((s * (B.sx + 0.06), 0, B.SH - 0.035), (r[0] * 0.85, r[1] * 0.92, r[2] * 0.9), tone(c, 0.88), w={"upperarm_" + n: 1.0}, m=m, seg=12, rings=6)
        if rim:
            with trim():
                torus(r[1] * 0.99, 0.028, rim, (s * (B.sx + 0.032), 0, B.SH + dz - 0.032), rot=(0, s * 18, 0), w=w, m=m, seg=12, tseg=5, squash=1.0)
                ell((s * (B.sx + 0.03), 0, B.SH + dz + r[2] * 0.9), (0.042, 0.042, 0.026), rim, w=w, m=m, seg=8, rings=4)


def cape(B, c, trim_c="gold", z0=1.4, z1=0.5, hw=0.23, lining=None):
    """A cape off the shoulders: three spring bones down its length (chars.js lets it trail and settle)."""
    y0 = prof_at(B, 1.36)[1] + prof_at(B, 1.36)[2] + 0.03
    zs = [z0, z0 - (z0 - z1) * 0.3, z0 - (z0 - z1) * 0.65, z1]
    b1 = bone(B, "sp_cape_1", (0, y0, zs[0]), "chest")
    b2 = bone(B, "sp_cape_2", (0, y0 + 0.03, zs[1]), "sp_cape_1")
    b3 = bone(B, "sp_cape_3", (0, y0 + 0.05, zs[2]), "sp_cape_2")
    ws = [{"chest": 1.0}, {b1: 1.0}, {b2: 1.0}, {b3: 1.0}, {b3: 1.0}, {b3: 1.0}]
    zz = [z0, zs[1], zs[2], z1 + 0.1, z1 + 0.09, z1]
    ln = lining or tone(c, 0.55)
    rows_o, rows_i = [], []
    n = 6
    for i, z in enumerate(zz):
        k = (z0 - z) / (z0 - z1)
        w_ = hw * (0.82 + 0.5 * k)
        yb = y0 + 0.02 + 0.07 * k
        cc = trim_c if i >= len(zz) - 2 else c
        ro, ri = [], []
        for j in range(n + 1):
            u = j / n * 2 - 1
            x = u * w_
            y = yb - 0.09 * (abs(u) ** 2.2) * (1 - 0.5 * k)          # wraps round the shoulders at the top
            ro.append(L.G.vert((x, y + 0.012, z), cc, ws[i], t=(i >= len(zz) - 2)))
            ri.append(L.G.vert((x, y - 0.004, z), ln, ws[i], t=False))
        rows_o.append(ro); rows_i.append(ri)
    for i in range(len(zz) - 1):
        for j in range(n):
            L.G.face((rows_o[i][j], rows_o[i][j + 1], rows_o[i + 1][j + 1], rows_o[i + 1][j]))
            L.G.face((rows_i[i][j], rows_i[i + 1][j], rows_i[i + 1][j + 1], rows_i[i][j + 1]))
    for j in range(n):
        L.G.face((rows_o[0][j], rows_i[0][j], rows_i[0][j + 1], rows_o[0][j + 1]))
        L.G.face((rows_o[-1][j], rows_o[-1][j + 1], rows_i[-1][j + 1], rows_i[-1][j]))
    for i in range(len(zz) - 1):
        L.G.face((rows_o[i][0], rows_o[i + 1][0], rows_i[i + 1][0], rows_i[i][0]))
        L.G.face((rows_o[i][n], rows_i[i][n], rows_i[i + 1][n], rows_o[i + 1][n]))


def nametag(B, x=0.1, z=1.27, c="white", top="red"):
    y = front_y(B, z, x, 0.03)
    rbox((0.085, 0.016, 0.052), (x, y, z), c, r=0.006, w="chest")
    rbox((0.087, 0.018, 0.018), (x, y - 0.001, z + 0.02), top, r=0.005, w="chest")


def badge(B, x=0.1, z=1.27, c="gold", r=0.04, off=0.03):
    y = front_y(B, z, x, off)
    ell((x, y, z), (r, 0.014, r * 1.1), c, m="metal", w="chest", seg=8, rings=4)


def strap(B, x0, x1, c="leather_d", r=0.016, z0=0.98, z1=1.43, back=True):
    """A strap from (x0, z0) at the front, over the shoulder at x1, optionally down the back."""
    pts, ws = [], []
    for i in range(6):
        t = i / 5
        z = z0 + (z1 - z0) * t
        x = x0 + (x1 - x0) * t
        pts.append((x, front_y(B, z, x, 0.02), z)); ws.append(torso_w(z))
    if back:
        pts.append((x1, 0.0, z1 + 0.035)); ws.append("chest")
        for i in range(5, -1, -1):
            t = i / 5
            z = z0 + (z1 - z0) * t
            x = x0 + (x1 - x0) * t
            pts.append((x, -front_y(B, z, x, 0.02) + 2 * prof_at(B, z)[2], z)); ws.append(torso_w(z))
    pipe(pts, r, c, seg=5, w=ws)


# ------------------------------------------------------------------ props (hold frame: +Z up, -Y forward)
def stick(z0, z1, r, c, m="cloth", seg=8, r1=None, caps="rr"):
    loft([R(z0, r, c=c), R(z1, r if r1 is None else r1)], seg=seg, m=m, caps=caps)


def box_cutter(c="orange"):
    rbox((0.032, 0.045, 0.17), (0, 0, 0.02), c, r=0.012, m="gloss")
    rbox((0.034, 0.047, 0.03), (0, 0, 0.075), "grey_d", r=0.01)
    with at(T((0, 0, 0), (0, 0, -90))):
        prism([(-0.02, 0.105), (0.02, 0.105), (0.02, 0.16), (-0.02, 0.215)], 0.008, "steel", bevel=0.003, m="metal", edge="white")


# ------------------------------------------------------------------ the characters
M = {}


def model(name):
    def wrap(f):
        M[name] = f
        return f
    return wrap


HERO = "skin_hero"


def pack_bone(B, pos, parent="chest", name="sp_pack"):
    return bone(B, name, pos, parent)


@model("hero_bouncer")
def _():
    B = body(h=1.07, sw=1.4, bulk=1.22, limb=1.32, hand=1.25, foot=1.18, neck=1.4, jaw=1.25, skin=HERO, shirt="steel", shirt_m="metal",
             sleeve="steel_d", sleeve_len="elbow", fore="steel", fore_m="metal", glove="steel_d", glove_m="metal", pants="steel_d", pants_m="metal",
             boots="steel", boots_m="metal", boot_top=0.36, sole="iron", cap=("charcoal", "grey_l"))
    face(B, brow=-16, brow_c="hair_black", nose=1.15, mouth="line")
    shades(B)
    with at(B.headM, "head"):   # earpiece
        ell((0.168, 0.0, -0.02), (0.02, 0.03, 0.035), "black", m="gloss", seg=6, rings=4)
        pipe([(0.17, 0.02, -0.04), (0.165, 0.05, -0.1), (0.14, 0.06, -0.17)], 0.008, "white", seg=4)
    with reg("chest"):
        apron(B, "apron", top=1.34, bot=0.46, hw=58, bib_hw=38)
    belt(B, "black", z=0.96, h=0.06, buckle="gold", off=0.03)
    for n in "LR":
        with part("shoulders"):
            pauldron(B, n, "steel", r=(0.17, 0.175, 0.125), dz=0.05, rim="gold")
        cuff(B, n, "gold", r=0.112, m="metal", zoff=0.24, h=0.03)
        s = 1 if n == "L" else -1
        with at(None, "shin_" + n), reg("legs", True):   # knee plates
            ell((s * B.hx, -0.085, 0.45), (0.075, 0.05, 0.085), "steel", m="metal", seg=8, rings=5)
    with reg("chest", True):
        loft([R(1.40, 0.14, 0.13, "steel_d", w="chest"), R(1.47, 0.125, 0.118, "steel")], seg=12, m="metal", caps="ff")   # gorget
    with at(None, "hips"):   # the velvet rope, coiled on his hip
        for i in range(3):
            torus(0.1 - i * 0.004, 0.024, "red" if i != 1 else "red_d", (-0.3, 0.02, 0.93 - i * 0.04), rot=(0, 80, 0), seg=12, tseg=5)
        ell((-0.31, -0.09, 0.97), (0.03, 0.03, 0.045), "gold", m="metal", seg=6, rings=4)
    helm_plate(B, "steel", "steel_d", crest="red")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the club
        loft([R(-0.12, 0.034, c="wood_d"), R(-0.09, 0.027), R(0.08, 0.03, c="leather_d"), R(0.1, 0.038, c="wood"), R(0.48, 0.078, c="wood_l"), R(0.6, 0.084, c="wood")], seg=10, caps="rr")
        with trim():
            for z in (0.3, 0.5):
                loft([R(z - 0.022, 0.006 + 0.04 + (z - 0.1) * 0.105, c="steel_d"), R(z + 0.022, 0.006 + 0.04 + (z + 0.02 - 0.1) * 0.105)], seg=10, m="metal", caps="ff")
        for i in range(6):
            a = i * pi / 3
            ell((cos(a) * 0.082, sin(a) * 0.082, 0.4 + (i % 2) * 0.14), 0.022, "steel", m="metal", seg=6, rings=4)
    with at(B.hold["L"], "hand_L"), part("prop_off"), reg("off_hand"):   # the tower shield
        bands = [(-0.45, "steel"), (-0.4, "steel"), (-0.395, "wood"), (-0.03, "wood"), (-0.025, "steel_d"), (0.045, "steel_d"), (0.05, "wood"), (0.42, "wood"),
                 (0.425, "steel"), (0.5, "steel"), (0.535, "steel")]
        with at(T((0, 0.36, 0.06))):
            shell([R(z, 0.5 if abs(z - 0.03) < 0.46 else 0.47, c=c, t=(c == "steel")) for z, c in bands], 270 - 35, 270 + 35, seg=8, thick=0.035, n=2.0)
        with trim():
            ell((0, -0.178, 0.07), (0.1, 0.05, 0.1), "gold", m="metal", seg=10, rings=5)
        ell((0, -0.215, 0.07), (0.045, 0.03, 0.045), "red", m="gloss", seg=8, rings=4)
        for x in (-0.2, 0.2):
            for z in (-0.24, 0.36):
                ell((x, -0.125, z), 0.026, "steel", m="metal", seg=6, rings=4)
    return B


@model("hero_hexer")
def _():
    B = body(h=1.1, sw=0.86, bulk=0.9, limb=0.86, skin=HERO, shirt="purple", pants="purple_d", boots="purple_d", toe=1.3, neck=0.9, cap=("purple", "gold"))
    face(B, brow=-8, brow_c="purple_d", nose=0.9, mouth="line")
    coat(B, "purple", bot=0.1, flare=0.11, trim="gold", low_c="purple")
    hood(B, "purple", "#1c1030", tip=0.25, trim="gold")
    belt(B, "gold_d", z=1.0, h=0.05, buckle="gold", off=0.026)
    # mantle over the shoulders
    with reg("chest"):
        loft([R(1.262, 0.272, 0.206, "gold", w="chest", t=True), R(1.31, 0.262, 0.198, "gold", t=True), R(1.316, 0.258, 0.195, "purple_d", t=False), R(1.4, 0.2, 0.15, "purple_d"), R(1.45, 0.12, 0.11, "purple_d")], seg=16, n=2.4, caps="ff")
    for n in "LR":
        cuff(B, n, "purple", r=0.105, h=0.12)
        cuff(B, n, "gold", r=0.108, h=0.012, zoff=-0.004)
    with at(None, "hips"):   # pouches of receipts
        rbox((0.09, 0.07, 0.1), (0.17, -0.13, 0.93), "leather", r=0.02)
        rbox((0.07, 0.012, 0.11), (-0.14, -0.175, 0.9), "cream", r=0.004, rot=(8, 0, 6))
        rbox((0.07, 0.012, 0.11), (-0.1, -0.18, 0.88), "white", r=0.004, rot=(8, 0, -10))
    helm_cloth(B, kind="circlet", r=0.208)
    spaulders(B, "purple_d", "gold", point=True, r=(0.12, 0.125, 0.07), dz=0.035)
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the price-gun staff
        stick(-1.12, 0.78, 0.022, "wood_d")
        with trim():
            for z in (-0.6, 0.2, 0.62):
                loft([R(z - 0.02, 0.03, c="gold"), R(z + 0.02, 0.03)], seg=8, m="metal", caps="ff")
        rbox((0.085, 0.25, 0.13), (0, -0.03, 0.86), "orange", r=0.03, m="gloss")
        rbox((0.07, 0.1, 0.09), (0, -0.19, 0.89), "grey_d", r=0.02)
        rbox((0.05, 0.05, 0.16), (0, 0.05, 0.75), "grey_d", r=0.015, rot=(-25, 0, 0))
        with at(T((0, 0.03, 0.95), (0, 90, 0))):
            loft([R(-0.05, 0.055, c="cream"), R(0.05, 0.055)], seg=10, caps="ff")   # label roll
        ell((0, -0.27, 0.9), 0.07, "glow", m="glow", seg=10, rings=6)
        pipe([(0, 0.0, 0.76), (0.02, 0.01, 0.68)], 0.005, "rope", seg=4)
        rbox((0.07, 0.008, 0.09), (0.02, 0.012, 0.63), "cream", r=0.003, rot=(0, 12, 20))
        rbox((0.05, 0.008, 0.02), (0.02, 0.008, 0.655), "red", r=0.003, rot=(0, 12, 20))
    return B


@model("hero_stocker")
def _():
    B = body(h=1.0, sw=1.06, skin=HERO, shirt="green", sleeve_len="short", glove="leather", pants="khaki_d", boots="boot", boot_top=0.26, cap=("green", "cream"))
    face(B, brow=-4, mouth="line")
    hair(B, "short", "hair_brown")
    ballcap(B, "green", brim="green_d", logo="cream", back=True)
    vest(B, "khaki", z0=0.96, z1=1.43, gap=40)
    belt(B, "leather_d", z=0.945, buckle="steel")
    with reg("chest"):
        for x in (-0.12, 0.12):   # vest pockets
            rbox((0.11, 0.03, 0.1), (x, front_y(B, 1.08, x, 0.035), 1.08), "khaki_d", r=0.012, w=torso_w(1.08))
            with trim():
                rbox((0.115, 0.032, 0.03), (x, front_y(B, 1.12, x, 0.037), 1.125), "khaki", r=0.01, w=torso_w(1.12))
    for n, s in (("L", 1), ("R", -1)):   # knee pads
        with at(None, "shin_" + n), reg("legs", True):
            ell((s * B.hx, -0.075, 0.44), (0.065, 0.04, 0.07), "charcoal", seg=8, rings=5)
    with at(None, "hips"):   # tape roll and a price gun on the belt
        torus(0.055, 0.026, "#e8d6a8", (0.24, -0.02, 0.9), rot=(0, 80, 0), seg=10, tseg=5)
        rbox((0.05, 0.14, 0.09), (-0.235, -0.03, 0.9), "orange", r=0.018, m="gloss")
        rbox((0.04, 0.05, 0.1), (-0.235, 0.03, 0.83), "grey_d", r=0.012)
    pack_bone(B, (0, 0.2, 1.05))
    with at(None, "sp_pack"):   # the crate on his back
        rbox((0.46, 0.3, 0.4), (0, 0.33, 1.2), "card", r=0.02)
        rbox((0.47, 0.31, 0.07), (0, 0.33, 1.23), "#e8d6a8", r=0.01)
        rbox((0.1, 0.012, 0.1), (0.1, 0.485, 1.1), "red", r=0.004)
        rbox((0.4, 0.26, 0.18), (0.01, 0.33, 1.47), "card_d", r=0.02, rot=(0, 0, 9))
        rbox((0.41, 0.07, 0.185), (0.01, 0.33, 1.47), "#e8d6a8", r=0.01, rot=(0, 0, 9))
    for x in (-0.13, 0.13):
        strap(B, x, x * 1.25, "leather_d", r=0.02, z0=1.0, z1=1.425, back=False)
    helm_leather(B, "leather", "leather_d", goggles=True)
    spaulders(B, "leather", "leather_d")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):
        with at(T(scale=1.4)):
            box_cutter("yellow")
    with at(B.hold["L"], "hand_L"), part("prop_ranged"), reg("ranged"):   # a can to throw
        loft([R(-0.05, 0.047, c="steel"), R(-0.045, 0.05, c="red"), R(0.0, 0.05, c="red"), R(0.005, 0.05, c="white", t=True), R(0.05, 0.05, c="white", t=True),
              R(0.055, 0.05, c="red", t=False), R(0.1, 0.05, c="red"), R(0.105, 0.047, c="steel")], seg=10, caps="ff", m="gloss")
    return B


@model("hero_mender")
def _():
    B = body(h=0.95, sw=0.98, bulk=1.13, belly=0.045, hipw=1.12, skin=HERO, shirt="red", pants="#8e9ab0", boots="brown", boot_top=0.2, head=1.05, cap=("red", "cream"))
    face(B, brow=7, brow_c="hair_grey", mouth="smile", blush=True, nose=0.95)
    hair(B, "bun", "hair_grey")
    glasses(B, "gold_d")
    coat(B, "#93a0b8", top=1.0, bot=0.2, flare=0.085, trim="#6f7c96", off=0.012, region="legs")        # mail skirt
    vest(B, "red", z0=0.86, z1=1.44, gap=26, off=0.022, thick=0.016)                      # the cardigan
    shell(torso_rings(B, 0.98, 1.43, 0.008, "cream"), 270 - 16, 270 + 16, seg=4, thick=0.008, n=B.tn)
    with reg("chest", True):
        for z in (1.06, 1.16, 1.26):
            ell((0.062, front_y(B, z, 0.062, 0.04), z), (0.018, 0.012, 0.018), "gold", m="metal", w=torso_w(z), seg=6, rings=4)
    collar(B, "red_d", z=1.43, r=0.12, h=0.04, gap=70)
    for n in "LR":
        cuff(B, n, "red_d", r=0.085, h=0.04)
    strap(B, 0.2, -0.13, "leather", r=0.018, z0=0.98, z1=1.42)
    pack_bone(B, (0.2, 0.0, 1.0), "hips")
    with at(None, "sp_pack"):   # snack satchel
        rbox((0.13, 0.24, 0.2), (0.265, -0.02, 0.87), "tan", r=0.03)
        rbox((0.14, 0.25, 0.09), (0.27, -0.02, 0.94), "leather", r=0.03)
        ell((0.335, -0.02, 0.9), (0.012, 0.02, 0.02), "gold", m="metal", seg=6, rings=4)
        with at(T((0.25, 0.04, 0.95), (0, 12, 0))):
            loft([R(0.0, 0.034, c="#d9a04e"), R(0.2, 0.03, c="#e8bd6a")], seg=8, caps="fr")   # baguette
        ell((0.25, -0.09, 0.99), (0.04, 0.04, 0.045), "red", m="gloss", seg=8, rings=5)       # apple
    helm_mail(B, "#93a0b8", "#6f7c96")
    spaulders(B, "#93a0b8", "#6f7c96", m="metal", r=(0.105, 0.11, 0.065))
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # ladle wand
        stick(-0.12, 0.58, 0.019, "steel", m="metal", seg=6)
        with trim():
            ell((0, 0, -0.12), 0.034, "gold", m="metal", seg=6, rings=4)
            loft([R(0.44, 0.028, c="gold"), R(0.51, 0.028)], seg=6, m="metal", caps="ff")
        with at(T((0, -0.1, 0.63), (-15, 0, 0))):
            loft([R(-0.07, 0.04, c="steel_d"), R(-0.03, 0.1, c="steel"), R(0.025, 0.128, c="steel"), R(0.04, 0.118, c="steel"), R(0.03, 0.104, c="glow")], seg=12, m="metal", caps="rf")
            ell((0, 0, 0.03), (0.106, 0.106, 0.034), "glow", m="glow", seg=10, rings=4)
    # skill props (part "skill_*": chars.js shows one only while that skill plays). Hold frame: -Y is past the knuckles.
    with at(B.hold["L"], "hand_L"), part("skill_lunchbox"):              # Lunchbox Toss (the basic attack)
        rbox((0.3, 0.15, 0.2), (0, 0, -0.17), "red", r=0.03, m="gloss")
        rbox((0.305, 0.155, 0.05), (0, 0, -0.1), "white", r=0.02, m="gloss")
        pipe([(-0.08, 0, -0.07), (-0.08, 0, 0.0), (0.08, 0, 0.0), (0.08, 0, -0.07)], 0.014, "steel", seg=5, m="metal")
        rbox((0.07, 0.016, 0.05), (0, -0.078, -0.18), "gold", r=0.006, m="metal")
    with at(B.hold["L"], "hand_L"), part("skill_snack"):                 # Quick Bite: an apple out of the satchel
        ell((0, -0.05, 0.04), (0.1, 0.1, 0.095), "red", c2="red_d", m="gloss", seg=10, rings=6)
        stick(0.12, 0.17, 0.008, "wood_d", seg=4)
        ell((0.035, -0.05, 0.16), (0.045, 0.016, 0.022), "green", seg=6, rings=4, rot=(0, -24, 0))
        ell((0.07, -0.1, 0.07), (0.04, 0.035, 0.04), "cream", seg=6, rings=4)                         # the bite
    with at(B.hold["L"], "hand_L"), part("skill_jar"):                   # Sticky Floor: a jar of jam, tipped out
        loft([R(-0.1, 0.085, c="#c0283c"), R(0.08, 0.09, c="#d83a4c"), R(0.1, 0.075, c="#f0e8e0"), R(0.12, 0.075, c="#f0e8e0")], seg=10, m="gloss", caps="rf")
        loft([R(0.12, 0.085, c="gold"), R(0.16, 0.085)], seg=10, m="metal", caps="ff")
        rbox((0.11, 0.012, 0.08), (0, -0.088, 0.0), "white", r=0.004)
        pipe([(0.05, -0.05, 0.12), (0.07, -0.13, 0.08), (0.08, -0.17, -0.06)], [0.03, 0.026, 0.016], "#c0283c", seg=5, m="gloss")
    with at(B.hold["L"] @ T(scale=1.4), "hand_L"), part("skill_spray"):   # Sanitize: a spray bottle (a big one)
        loft([R(-0.16, 0.06, c="sky"), R(0.02, 0.064, c="sky"), R(0.07, 0.03, c="white"), R(0.11, 0.03, c="white")], seg=10, m="gloss", caps="rf")
        rbox((0.06, 0.2, 0.07), (0, -0.06, 0.14), "white", r=0.02, m="gloss")
        rbox((0.035, 0.05, 0.035), (0, -0.18, 0.15), "red", r=0.01, m="gloss")
        rbox((0.02, 0.03, 0.09), (0, -0.09, 0.07), "white", r=0.006, rot=(-20, 0, 0))
        rbox((0.09, 0.012, 0.09), (0, -0.064, -0.07), "white", r=0.004)
        ell((0, -0.068, -0.07), (0.03, 0.008, 0.03), "green", seg=8, rings=4)
    with at(B.hold["L"], "hand_L"), part("skill_pack"):                  # Family Pack: the big box, held up on the palm
        rbox((0.5, 0.13, 0.5), (-0.12, -0.15, 0.0), "red", r=0.02)
        rbox((0.505, 0.04, 0.505), (-0.12, -0.2, 0.0), "white", r=0.012)
        ell((-0.12, -0.225, 0.0), (0.13, 0.012, 0.13), "yellow", seg=12, rings=4)
        rbox((0.34, 0.132, 0.06), (-0.12, -0.15, 0.225), "white", r=0.006)
    return B


@model("hero_butcher")
def _():
    B = body(h=1.04, sw=1.32, bulk=1.25, belly=0.04, limb=1.32, hand=1.25, foot=1.15, neck=1.3, jaw=1.2, forearm=1.18, skin=HERO, shirt="blood",
             sleeve_len="short", pants="charcoal", boots="black", boots_m="gloss", boot_top=0.38, cap=("blood", "white"), legband=True)
    face(B, brow=-14, brow_c="hair_black", nose=1.2)
    beard(B, "hair_black", chin=False, big=1.35)
    hair(B, "short", "hair_black")
    with at(B.headM, "head"), part("hat"):   # paper hat
        loft([R(0.085, 0.165, 0.176, "white"), R(0.2, 0.15, 0.17, "white"), R(0.21, 0.13, 0.15, "apron_d")], seg=14, caps="ff")
        loft([R(0.085, 0.172, 0.182, "red"), R(0.11, 0.171, 0.181, "red")], seg=14, caps="ff")
    with reg("chest"):
        apron(B, "white", top=1.36, bot=0.42, hw=66, bib_hw=44)
        for x, z, r in ((0.08, 1.12, 0.05), (-0.1, 0.9, 0.065), (0.03, 0.7, 0.05), (-0.04, 1.22, 0.03), (0.13, 0.82, 0.03), (-0.13, 0.62, 0.035)):
            ell((x, front_y(B, max(z, 0.8), x, 0.036 + (0.02 if z < 0.8 else 0)), z), (r, 0.012, r * 1.15), "blood" if r > 0.04 else "red_d", w=skirt_w, seg=8, rings=4)
    with part("shoulders"):
        pauldron(B, "L", "steel_d", r=(0.16, 0.165, 0.115), dz=0.045, rim="steel")
        pauldron(B, "R", "leather_d", r=(0.115, 0.12, 0.075), dz=0.03, rim="steel", m="cloth", layers=1)
    strap(B, -0.16, 0.2, "leather_d", r=0.02, z0=1.0, z1=1.43)
    for n in "LR":
        cuff(B, n, "leather_d", r=0.1, h=0.09, zoff=0.01)
    bone(B, "sp_links", (-0.1, -0.16, 0.95), "hips")
    with at(None, "sp_links"):   # a string of sausages
        for i in range(4):
            a = radians(-150 + i * 22)
            rx_, ry_, yc_ = prof_at(B, 0.9)
            x, y = cos(a) * (rx_ + 0.06), yc_ + sin(a) * (ry_ + 0.07)
            ell((x, y, 0.84 - (i % 2) * 0.05), (0.038, 0.038, 0.075), "#d9705c", c2="#b0483c", seg=8, rings=5, rot=(0, 12 - i * 9, 0), m="gloss")
    belt(B, "leather_d", z=0.975, h=0.05, buckle="steel", off=0.034)
    helm_plate(B, "steel_d", "iron", crest="blood")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the cleaver-axe
        stick(-0.5, 0.92, 0.026, "wood")
        with trim():
            for z in (-0.5, 0.36, 0.9):
                loft([R(z - 0.025, 0.036, c="iron"), R(z + 0.025, 0.036)], seg=8, m="metal", caps="ff")
        with at(T((0, 0, 0), (0, 0, -90))):
            prism([(0.0, 0.42), (0.36, 0.38), (0.4, 0.46), (0.4, 0.86), (0.34, 0.93), (0.0, 0.88)], 0.035, "steel", bevel=0.014, m="metal", edge="white")
            prism([(-0.14, 0.6), (0.0, 0.52), (0.0, 0.76)], 0.03, "steel_d", bevel=0.01, m="metal")
        ell((0, -0.31, 0.83), (0.022, 0.035, 0.035), "black", seg=6, rings=4)
    return B


@model("hero_shift_lead")
def _():
    B = body(h=1.05, sw=1.22, bulk=1.1, limb=1.15, hand=1.1, foot=1.1, skin=HERO, shirt="steel", shirt_m="metal", sleeve="steel_d", sleeve_len="elbow",
             fore="steel", fore_m="metal", glove="uniform_d", pants="steel_d", pants_m="metal", boots="steel", boots_m="metal", boot_top=0.37, sole="iron",
             cap=("uniform", "gold"))
    face(B, brow=-6, mouth="smile")
    hair(B, "short", "hair_brown")
    beard(B, "hair_brown", stache=False, big=0.8)
    with at(B.headM, "head"), part("hat"):   # headset
        pipe([(-0.175, 0.0, 0.0), (-0.165, 0.0, 0.12), (-0.09, 0.0, 0.2), (0.0, 0.0, 0.225), (0.09, 0.0, 0.2), (0.165, 0.0, 0.12), (0.175, 0.0, 0.0)], 0.014, "black", seg=5, m="gloss")
        ell((0.175, 0.0, -0.01), (0.03, 0.05, 0.06), "black", m="gloss", seg=8, rings=5)
        pipe([(0.18, -0.02, -0.03), (0.17, -0.12, -0.08), (0.08, -0.19, -0.09)], 0.008, "black", seg=4)
        ell((0.07, -0.195, -0.09), 0.022, "uniform", seg=6, rings=4)
    tabard(B, "uniform", top=1.425, bot=0.5, hw=40, trim="gold", back=False)
    belt(B, "leather_d", z=0.97, h=0.06, buckle="gold", off=0.034)
    badge(B, 0.1, 1.27, "gold", r=0.045, off=0.034)
    pipe([(-0.09, front_y(B, 1.42, -0.09, 0.03), 1.42), (-0.06, front_y(B, 1.28, -0.06, 0.036), 1.28), (-0.09, front_y(B, 1.2, -0.09, 0.036), 1.2)], 0.008, "yellow", seg=4, w="chest")
    pipe([(-0.16, front_y(B, 1.42, -0.16, 0.03), 1.42), (-0.13, front_y(B, 1.28, -0.13, 0.036), 1.28), (-0.1, front_y(B, 1.2, -0.1, 0.036), 1.2)], 0.008, "yellow", seg=4, w="chest")
    rbox((0.075, 0.014, 0.1), (-0.095, front_y(B, 1.14, -0.095, 0.04), 1.14), "white", r=0.006, w="chest")
    rbox((0.04, 0.016, 0.04), (-0.095, front_y(B, 1.155, -0.095, 0.042), 1.155), "skin_tan", r=0.004, w="chest")
    for n in "LR":
        with part("shoulders"):
            pauldron(B, n, "steel", r=(0.145, 0.15, 0.105), dz=0.04, rim="uniform")
        s = 1 if n == "L" else -1
        with at(None, "shin_" + n), reg("legs", True):
            ell((s * B.hx, -0.08, 0.45), (0.07, 0.045, 0.08), "steel", m="metal", seg=8, rings=5)
    with part("shoulders"), reg("shoulders"):     # the manager's cape comes with the shoulder plates
        cape(B, "uniform", "gold", z0=1.41, z1=0.52, hw=0.25, lining="uniform_d")
    with reg("chest", True):
        loft([R(1.40, 0.13, 0.12, "steel_d", w="chest"), R(1.46, 0.118, 0.11, "steel")], seg=12, m="metal", caps="ff")
    helm_plate(B, "steel", "steel_d", crest="uniform")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # mace
        stick(-0.12, 0.5, 0.022, "iron", m="metal")
        with trim():
            ell((0, 0, -0.12), 0.032, "gold", m="metal", seg=6, rings=4)
            ell((0, 0, 0.7), (0.025, 0.025, 0.05), "gold", m="metal", seg=6, rings=4)
        loft([R(0.07, 0.03, c="leather_d"), R(0.1, 0.03)], seg=8, caps="ff")
        ell((0, 0, 0.58), (0.075, 0.075, 0.095), "gold_d", m="metal", seg=10, rings=6)
        for k in range(4):
            with at(T((0, 0, 0.58), (0, 0, k * 45))):
                prism([(-0.13, 0.0), (-0.09, 0.09), (0.09, 0.09), (0.13, 0.0), (0.09, -0.09), (-0.09, -0.09)], 0.03, "gold", bevel=0.008, m="metal")
    with at(B.hold["L"], "hand_L"), part("prop_off"), reg("off_hand"):   # heater shield
        with at(T((0, -0.1, 0.08))):
            prism([(-0.25, 0.36), (0.25, 0.36), (0.25, 0.0), (0.16, -0.24), (0.0, -0.4), (-0.16, -0.24), (-0.25, 0.0)], 0.05, "uniform", bevel=0.022, edge="gold")
            with trim():
                ell((0, -0.03, 0.06), (0.1, 0.02, 0.1), "gold", m="metal", seg=10, rings=4)
            ell((0, -0.045, 0.06), (0.05, 0.02, 0.05), "uniform_d", seg=8, rings=4)
    return B


@model("hero_shoplifter")
def _():
    B = body(h=0.97, sw=0.92, bulk=0.9, limb=0.9, skin=HERO, shirt="hood", pants="#3b3b4c", glove="black", boots="hood_l", sole="white", boot_top=0.2,
             cap=("hood", "hood_l"), legband=True)
    face(B, brow=-10, brow_c="hair_black", nose=0.01, ears=False)
    hood(B, "hood", "#101018", tip=0.0, trim="hood_l")
    with at(B.headM, "head"):   # mask
        ell((0, -0.03, -0.085), (0.168, 0.158, 0.1), "wine", c2="red_d", seg=12)
        for s in (1, -1):
            pipe([(s * 0.05, -0.2, -0.16), (s * 0.06, -0.2, -0.3)], 0.009, "cream", seg=4, w=["head", "chest"])
    with reg("chest"):
        rbox((0.26, 0.04, 0.12), (0, front_y(B, 1.05, 0, 0.02), 1.05), "hood_l", r=0.02, w=torso_w(1.05))   # hoodie pouch
    belt(B, "hood_l", z=0.955, h=0.03, buckle=None, off=0.012)
    pack_bone(B, (0.02, 0.14, 1.3))
    with at(None, "sp_pack"):   # the swag bag
        ell((0.02, 0.24, 1.14), (0.19, 0.15, 0.23), "tan", c2="khaki_d", seg=12, rings=7)
        torus(0.07, 0.016, "rope", (0.02, 0.24, 1.35), seg=10, tseg=4)
        ell((0.02, 0.24, 1.4), (0.07, 0.06, 0.05), "tan", seg=8, rings=4)
        ell((-0.06, 0.36, 1.12), (0.05, 0.02, 0.06), "gold", m="metal", seg=8, rings=4)
    strap(B, -0.14, 0.16, "rope", r=0.014, z0=1.0, z1=1.42, back=False)
    helm_leather(B, "#4a3a34", "#2e2420", goggles=True, over_hood=True)
    spaulders(B, "#4a3a34", "hood_l", r=(0.1, 0.105, 0.06))
    for n, slot in (("R", "main_hand"), ("L", "off_hand")):
        with at(B.hold[n], "hand_" + n), part("prop_main" if n == "R" else "prop_off"), reg(slot):
            with at(T(scale=1.5)):
                box_cutter("orange")
    return B


@model("hero_auditor")
def _():
    B = body(h=1.05, sw=0.94, bulk=0.92, limb=0.88, skin=HERO, shirt="charcoal", pants="charcoal_d", boots="black", boots_m="gloss", boot_top=0.16, neck=0.95,
             cap=("green_d", "white"))
    face(B, brow=-5, brow_c="hair_black", mouth="line", nose=1.05)
    hair(B, "slick", "hair_black")
    glasses(B, "black", lens="#d8f4ff", square=True)
    with at(B.headM, "head"), part("hat"):   # the green eyeshade
        loft([R(0.07, 0.172, 0.18, "green_d", y=0.005), R(0.1, 0.17, 0.178, "green_d", y=0.005)], seg=14, caps="ff")
        ell((0, -0.195, 0.1), (0.15, 0.085, 0.014), "#2fae5e", rot=(-12, 0, 0), seg=12, rings=4)
    with reg("chest"):
        shell(torso_rings(B, 0.8, 0.99, 0.018, "charcoal"), 270 + 14, 630 - 14, seg=16, thick=0.014, n=B.tn)    # jacket skirt
    shell(torso_rings(B, 1.1, 1.44, 0.006, "white"), 270 - 15, 270 + 15, seg=4, thick=0.01, n=B.tn)          # shirt front
    bone(B, "sp_tie", (0, front_y(B, 1.38, 0, 0.024), 1.38), "chest")
    with at(T((0, front_y(B, 1.25, 0, 0.024), 0))):   # tie: knotted at the collar, the blade swings
        prism([(-0.03, 1.4), (0.03, 1.4), (0.022, 1.36), (0.042, 1.16), (0.0, 1.1), (-0.042, 1.16), (-0.022, 1.36)], 0.014, "red", bevel=0.004,
              w=lambda p: {"chest": 1.0} if p.z > 1.35 else {"sp_tie": 1.0})
    for s in (1, -1):         # lapels
        with at(T((0, front_y(B, 1.25, 0.085, 0.02), 0)), "chest"), reg("chest"):
            prism([(s * 0.04, 1.08), (s * 0.125, 1.2), (s * 0.14, 1.43), (s * 0.06, 1.41)], 0.018, "charcoal_d", bevel=0.005)
    collar(B, "white", z=1.44, r=0.092, h=0.035, gap=60)
    with at(None, "chest"):
        rbox((0.07, 0.014, 0.014), (0.115, front_y(B, 1.3, 0.115, 0.022), 1.3), "white", r=0.004)   # pocket square
        for i, c_ in enumerate(("blue", "red", "gold")):
            rbox((0.012, 0.012, 0.05), (0.095 + i * 0.02, front_y(B, 1.31, 0.095 + i * 0.02, 0.026), 1.325), c_, r=0.004)
    for n in "LR":
        cuff(B, n, "white", r=0.074, h=0.03, zoff=-0.01)
    belt(B, "black", z=0.985, h=0.035, buckle="gold", off=0.022, m="gloss")
    helm_cloth(B, "charcoal_d", kind="tophat")
    spaulders(B, "charcoal_d", "gold", r=(0.1, 0.105, 0.05), dz=0.04)
    with at(B.hold["L"], "hand_L"), part("prop_off"), reg("off_hand"):   # clipboard
        with at(T((0, -0.09, 0.13), (-38, 0, 0))):
            rbox((0.32, 0.42, 0.022), (0, 0, 0), "wood", r=0.01)
            rbox((0.27, 0.36, 0.012), (0, 0.006, 0.014), "white", r=0.004)
            for i in range(5):
                rbox((0.19 if i % 2 else 0.22, 0.018, 0.005), (-0.012, -0.125 + i * 0.058, 0.022), "grey", r=0)
            rbox((0.09, 0.03, 0.005), (0.06, -0.15, 0.022), "red", r=0)
            with trim():
                rbox((0.15, 0.05, 0.04), (0, 0.185, 0.026), "steel", r=0.012, m="metal")
                for sx_ in (1, -1):
                    rbox((0.03, 0.426, 0.03), (sx_ * 0.158, 0, 0.0), "wood_d", r=0)
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the glowing red pen (it is a big pen)
        stick(-0.1, 0.25, 0.023, "red_d", m="gloss", seg=8)
        with trim():
            ell((0, 0, -0.1), 0.03, "gold", m="metal", seg=6, rings=4)
            loft([R(0.11, 0.028, c="gold"), R(0.16, 0.028)], seg=8, m="metal", caps="ff")
            loft([R(0.25, 0.024, c="gold"), R(0.29, 0.02), R(0.36, 0.004)], seg=6, m="metal", caps="fp")
        rbox((0.012, 0.016, 0.2), (0, 0.026, 0.02), "gold", r=0.004, m="metal")        # the clip
        ell((0, 0, 0.385), 0.06, "#ff9a84", m="glow_r", seg=8, rings=5)
    # skill props (part "skill_*": chars.js shows one only while that skill plays)
    with at(B.hold["R"], "hand_R"), part("skill_stamp"):                   # Compound Interest: the big rubber stamp
        stick(-0.02, 0.1, 0.03, "wood_d", seg=8)
        ell((0, 0, 0.13), (0.055, 0.055, 0.045), "wood", seg=8, rings=5)
        loft([R(-0.02, 0.05, c="wood"), R(-0.07, 0.085, c="wood")], seg=8, caps="ff")
        rbox((0.26, 0.2, 0.09), (0, 0, -0.115), "wood_l", r=0.02)
        rbox((0.27, 0.21, 0.04), (0, 0, -0.175), "red", r=0.012, m="glow_r")
    with at(B.hold["L"], "hand_L"), part("skill_bill"):                    # Itemized Bill: the list unrolls off the clipboard
        if True:                                                           # off the far edge of the board, out and down toward the target
            pts = [(0, -0.25, 0.25), (0, -0.4, 0.23), (0, -0.55, 0.1), (0, -0.68, -0.1), (0, -0.82, -0.34), (0, -0.95, -0.58), (0, -1.1, -0.8)]
            for i in range(len(pts) - 1):
                a, b = Vector(pts[i]), Vector(pts[i + 1])
                mid, d = (a + b) / 2, (b - a)
                ang = math.degrees(math.atan2(d.z, -d.y))
                with at(T(tuple(mid), (-ang, 0, 0))):
                    rbox((0.24, d.length + 0.01, 0.008), (0, 0, 0), "white" if i % 2 else "cream", r=0)
                    for j in (-1, 0, 1):
                        rbox((0.16 if j else 0.19, 0.016, 0.01), (-0.01, j * d.length * 0.27, 0.0), "grey", r=0)
            with at(T(pts[-1], (-60, 0, 0))):
                rbox((0.2, 0.06, 0.014), (0, 0.02, 0), "red", r=0, m="glow_r")
    return B


@model("hero_greeter")
def _():
    B = body(h=1.0, sw=1.0, skin=HERO, shirt="blue", pants="khaki", boots="brown", boot_top=0.2, cap=("yellow", "red"), legband=True)
    face(B, brow=9, brow_c="hair_red", mouth="smile", blush=True)
    hair(B, "curly", "hair_red")
    with part("hat"):
        brimhat(B, "#f3e2a4", band="red", brim=0.25, cr=0.15, ch=0.105, z=0.13, top=1.0, tilt=(-6, 0, 4))
    vest(B, "yellow", z0=0.93, z1=1.43, gap=38, off=0.016)
    nametag(B, 0.115, 1.27)
    ell((-0.115, front_y(B, 1.28, -0.115, 0.034), 1.28), (0.04, 0.012, 0.04), "orange", w="chest", seg=10, rings=4)   # a "how am I doing" button
    belt(B, "brown_d", z=0.94, buckle="gold")
    collar(B, "blue_d", z=1.44, r=0.1, h=0.03, gap=70)
    helm_leather(B, "#8a5a34", "leather_d", goggles=False, feather=True)
    spaulders(B, "#8a5a34", "leather_d")
    with at(B.hold["R"], "hand_R"), part("prop_instrument"), reg("instrument"):   # megaphone
        rbox((0.04, 0.05, 0.14), (0, 0.0, 0.05), "grey_d", r=0.012)
        with at(T((0, 0.08, 0.14), (90, 0, 0))):
            loft([R(-0.0, 0.05, c="red"), R(0.03, 0.06, c="red"), R(0.12, 0.068, c="red"), R(0.125, 0.07, c="white", t=True), R(0.34, 0.165, c="white", t=True), R(0.345, 0.172, c="red", t=False),
                  R(0.37, 0.176, c="red"), R(0.365, 0.15, c="#3a2020"), R(0.16, 0.05, c="#1a1010")], seg=14, caps="rf", m="gloss")
    # a store balloon tied to his belt: the string and the balloon ride two spring bones
    b1 = bone(B, "sp_balloon_1", (0.12, 0.14, 1.0), "chest")
    b2 = bone(B, "sp_balloon_2", (0.2, 0.28, 1.6), "sp_balloon_1")
    pipe([(0.12, 0.14, 1.0), (0.2, 0.26, 1.5), (0.22, 0.3, 2.0), (0.2, 0.3, 2.18)], 0.006, "white", seg=4, w=[{"chest": 1.0}, {b1: 1.0}, {b2: 1.0}, {b2: 1.0}])
    with at(None, b2):
        ell((0.2, 0.3, 2.37), (0.17, 0.17, 0.2), "yellow", c2="orange", seg=14, rings=8, m="gloss")
        ell((0.2, 0.3, 2.17), (0.03, 0.03, 0.025), "orange", seg=6, rings=4)
        for s in (1, -1):
            ell((0.2 + s * 0.06, 0.145, 2.41), (0.022, 0.012, 0.035), "eye", seg=6, rings=4)
        torus(0.07, 0.01, "eye", (0.2, 0.15, 2.34), rot=(78, 0, 0), seg=10, tseg=4, squash=0.6)
    with at(B.hold["L"], "hand_L"):   # a stack of flyers
        with at(T((0, -0.04, 0.09), (-30, 0, 0))):
            rbox((0.16, 0.22, 0.03), (0, 0, 0), "white", r=0.005)
            rbox((0.12, 0.05, 0.006), (0, -0.05, 0.016), "red", r=0.002)
            rbox((0.12, 0.012, 0.006), (0, 0.02, 0.016), "grey", r=0.002)
            rbox((0.1, 0.012, 0.006), (-0.01, 0.05, 0.016), "grey", r=0.002)
    return B


@model("hero_wrangler")
def _():
    B = body(h=1.03, sw=1.1, bulk=1.04, limb=1.05, skin=HERO, shirt="#b5533a", sleeve="coat", pants="denim", glove="leather", boots="leather_d", boot_top=0.36,
             cap=("brown", "cream"), legband=True)
    face(B, brow=-7, brow_c="hair_brown", mouth="line")
    beard(B, "hair_brown", chin=False, big=1.2)
    hair(B, "short", "hair_brown")
    with part("hat"):
        brimhat(B, "brown", band="cream", brim=0.33, cr=0.15, ch=0.17, z=0.1, squash=1.1, top=0.8, pinch=0.8, tilt=(-11, 0, 0), brim_c="brown")
    coat(B, "coat", top=1.44, bot=0.3, flare=0.085, gap=52, trim="coat_d", off=0.022)
    collar(B, "coat_d", z=1.43, r=0.125, h=0.055, gap=90, tilt=0.04)
    belt(B, "leather_d", z=0.955, h=0.055, buckle="gold")
    with at(None, "neck"):   # bandana
        loft([R(1.42, 0.1, 0.095, "red"), R(1.5, 0.092, 0.088, "red")], seg=10, caps="ff")
    with at(None, "chest"):
        prism([(-0.1, 1.46), (0.1, 1.46), (0.0, 1.29)], 0.02, "red", bevel=0.006)
    with at(None, "hips"):   # rope coil
        for i in range(3):
            torus(0.095 - i * 0.004, 0.02, "rope", (-0.28, 0.0, 0.9 - i * 0.035), rot=(0, 78, 0), seg=12, tseg=5)
    for n, s in (("L", 1), ("R", -1)):   # spurs
        with at(None, "foot_" + n), reg("feet", True):
            ell((s * B.hx, 0.11, 0.09), (0.03, 0.035, 0.03), "gold", m="metal", seg=6, rings=4)
    helm_mail(B, "#93a0b8", "#6f7c96", kettle=True)
    spaulders(B, "#93a0b8", "#6f7c96", m="metal", r=(0.11, 0.115, 0.07))
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the catch pole
        stick(-1.1, 0.86, 0.022, "wood_l")
        with trim():
            loft([R(0.8, 0.032, c="iron"), R(0.88, 0.032)], seg=8, m="metal", caps="ff")
            loft([R(-0.3, 0.03, c="iron"), R(-0.24, 0.03)], seg=8, m="metal", caps="ff")
        torus(0.2, 0.02, "rope", (0, -0.1, 1.06), rot=(0, 90, 0), seg=14, tseg=5, squash=1.15)
        ell((0, 0, 0.88), 0.035, "rope", seg=6, rings=4)
        pipe([(0, 0.0, 0.84), (0.0, 0.03, 0.5), (0.0, 0.02, 0.12)], 0.012, "rope", seg=4)
    return B


# ---------------------------------------------------------------- staff
@model("staff_cashier")
def _():
    B = body(h=0.97, sw=0.9, bulk=0.92, limb=0.88, hipw=1.06, skin="skin", shirt="uniform", sleeve_len="short", pants="charcoal", boots="white", boot_top=0.16, sole="grey", cap=("visor", "uniform"))
    face(B, brow=6, mouth="smile", blush=True)
    hair(B, "pony", "hair_brown")
    visor_hat(B, "visor")
    apron(B, "apron", top=1.3, bot=0.62, hw=58, bib_hw=36)
    nametag(B, 0.085, 1.24)
    collar(B, "uniform_d", z=1.44, r=0.1, h=0.03, gap=70)
    with at(B.hold["R"], "hand_R"):   # barcode scanner
        rbox((0.045, 0.05, 0.16), (0, 0, 0.03), "grey_d", r=0.014)
        rbox((0.07, 0.15, 0.075), (0, -0.05, 0.13), "charcoal", r=0.022, m="gloss")
        rbox((0.055, 0.012, 0.05), (0, -0.128, 0.13), "red", r=0.004, m="glow_r")
    return B


@model("staff_stocker")
def _():
    B = body(h=1.0, sw=1.08, bulk=1.04, skin="skin_tan", shirt="uniform", sleeve_len="short", glove="leather", pants="khaki_d", boots="boot", boot_top=0.26, cap=("uniform", "visor"))
    face(B, brow=-3, brow_c="hair_black", mouth="line")
    hair(B, "short", "hair_black")
    ballcap(B, "uniform", brim="uniform_d", logo="visor")
    belt(B, "black", z=1.0, h=0.14, buckle="grey", off=0.016)
    for x in (-0.12, 0.12):
        strap(B, x, x * 1.3, "black", r=0.02, z0=1.05, z1=1.425)
    nametag(B, 0.105, 1.3)
    collar(B, "uniform_d", z=1.44, r=0.105, h=0.03, gap=70)
    with at(None, "chest"):   # the box he carries
        rbox((0.46, 0.34, 0.3), (0, -0.36, 1.08), "card", r=0.018)
        rbox((0.47, 0.08, 0.305), (0, -0.36, 1.08), "#e8d6a8", r=0.01)
        rbox((0.14, 0.012, 0.09), (0.1, -0.535, 1.06), "red", r=0.004)
        rbox((0.1, 0.012, 0.03), (-0.12, -0.535, 1.14), "black", r=0.004)
    return B


@model("staff_janitor")
def _():
    B = body(h=0.98, sw=1.0, bulk=1.06, belly=0.03, skin="skin", shirt="#4d6cb8", pants="#4d6cb8", glove="yellow", glove_m="gloss", boots="black", boots_m="gloss", boot_top=0.3, cap=("#5a6478", "yellow"))
    face(B, brow=4, brow_c="hair_grey", nose=1.2)
    beard(B, "hair_grey", chin=False, big=1.3)
    hair(B, "short", "hair_grey")
    ballcap(B, "#5a6478", brim="#434b5c")
    with at(None, "chest"):
        rbox((0.1, 0.02, 0.09), (0.1, front_y(B, 1.26, 0.1, 0.012), 1.26), "#3f5a9e", r=0.008)
        rbox((0.014, 0.02, 0.36), (0, front_y(B, 1.2, 0, 0.008), 1.22), "gold_d", r=0.004, m="metal")   # zip
    collar(B, "#3f5a9e", z=1.44, r=0.105, h=0.04, gap=70)
    belt(B, "leather_d", z=0.97, h=0.04, buckle="steel")
    with at(None, "hips"):   # rag and keys
        rbox((0.08, 0.02, 0.16), (-0.17, 0.14, 0.86), "cream", r=0.006, rot=(-6, 0, 8))
        torus(0.035, 0.007, "gold", (0.2, -0.08, 0.9), rot=(0, 70, 0), seg=8, tseg=4, m="metal")
        rbox((0.015, 0.01, 0.06), (0.21, -0.08, 0.85), "gold", r=0.003, m="metal")
    with at(B.hold["R"], "hand_R"):   # mop
        stick(-1.02, 0.8, 0.02, "wood_l")
        loft([R(-1.0, 0.045, c="steel_d"), R(-0.95, 0.03)], seg=8, m="metal", caps="ff")
        for i in range(9):
            a = i * 2 * pi / 9
            pipe([(cos(a) * 0.03, sin(a) * 0.03, -0.98), (cos(a) * 0.1, sin(a) * 0.1 - 0.02, -1.06), (cos(a) * 0.15, sin(a) * 0.15 - 0.03, -1.105)],
                 [0.03, 0.036, 0.03], ["mop", "mop", "grey_l"], seg=5)
        ell((0, -0.01, -1.05), (0.11, 0.11, 0.05), "mop", seg=8, rings=4)
    return B


@model("staff_guard")
def _():
    B = body(h=1.04, sw=1.2, bulk=1.14, belly=0.02, limb=1.15, hand=1.1, skin="skin_brown", shirt="navy", pants="#232733", boots="black", boots_m="gloss", boot_top=0.3, cap=("navy", "gold"))
    face(B, brow=-12, brow_c="hair_black", mouth="line", nose=1.1)
    beard(B, "hair_black", chin=False, big=1.1)
    hair(B, "short", "hair_black")
    with at(B.headM, "head"), part("hat"):   # peaked cap
        loft([R(0.07, 0.172, 0.182, "black", y=0.008), R(0.11, 0.174, 0.184, "black", y=0.008), R(0.115, 0.176, 0.186, "navy", y=0.008),
              R(0.17, 0.215, 0.215, "navy", y=0.0), R(0.19, 0.2, 0.2, "navy", y=0.0)], seg=14, caps="fr", dome=0.12)
        ell((0, -0.19, 0.088), (0.14, 0.08, 0.016), "black", rot=(-6, 0, 0), seg=12, rings=4, m="gloss")
        ell((0, -0.2, 0.15), (0.035, 0.014, 0.04), "gold", m="metal", seg=8, rings=4)
    badge(B, 0.11, 1.28, "gold", r=0.04)
    collar(B, "navy", z=1.44, r=0.112, h=0.04, gap=70)
    belt(B, "black", z=0.96, h=0.07, buckle="gold", off=0.018, m="gloss")
    with at(None, "hips"):
        rbox((0.08, 0.06, 0.1), (0.2, -0.1, 0.93), "black", r=0.015, m="gloss")
        rbox((0.07, 0.06, 0.12), (-0.21, 0.1, 0.91), "black", r=0.015, m="gloss")
    with at(None, "chest"):   # shoulder radio + epaulettes
        rbox((0.06, 0.04, 0.09), (0.2, -0.1, 1.38), "black", r=0.012, m="gloss")
        pipe([(0.215, -0.1, 1.42), (0.22, -0.1, 1.52)], 0.006, "black", seg=4)
        for s in (1, -1):
            rbox((0.12, 0.06, 0.02), (s * 0.2, 0.0, 1.455), "gold_d", r=0.006, rot=(0, s * 12, 0))
    with at(B.hold["R"], "hand_R"):   # flashlight
        with at(T((0, 0.1, 0.0), (90, 0, 0))):
            loft([R(0.0, 0.026, c="black"), R(0.2, 0.026), R(0.22, 0.05), R(0.3, 0.052), R(0.305, 0.045, c="#fff2b0")], seg=10, caps="rf", m="gloss")
            ell((0, 0, 0.31), (0.044, 0.044, 0.018), "#fff2b0", m="glow_w", seg=8, rings=4)
    return B


@model("staff_barker")
def _():
    B = body(h=0.99, sw=0.98, skin="skin", shirt="uniform", sleeve_len="short", pants="charcoal", boots="boot", boot_top=0.24, cap=("red", "white"))
    face(B, brow=10, brow_c="hair_blond", mouth="open", blush=True)
    hair(B, "short", "hair_blond")
    ballcap(B, "red", brim="red_d", logo="white")
    collar(B, "uniform_d", z=1.44, r=0.1, h=0.03, gap=70)
    bone(B, "sp_board_f", (0, -0.2, 1.42), "chest")
    bone(B, "sp_board_b", (0, 0.2, 1.42), "chest")
    with at(None, "chest"):   # the sandwich board: each board swings from the shoulder straps
        for sy, rx in ((-1, -7), (1, 7)):
            with at(T((0, sy * 0.255, 0.99), (rx, 0, 0)), "sp_board_f" if sy < 0 else "sp_board_b"):
                rbox((0.6, 0.035, 0.84), (0, 0, 0), "yellow", r=0.012)
                rbox((0.52, 0.012, 0.2), (0, sy * 0.02, 0.24), "red", r=0.005)
                rbox((0.44, 0.012, 0.045), (0, sy * 0.02, 0.05), "black", r=0.004)
                rbox((0.36, 0.012, 0.045), (0, sy * 0.02, -0.04), "black", r=0.004)
                ell((0, sy * 0.02, -0.24), (0.12, 0.012, 0.12), "red", seg=12, rings=4)
                ell((0, sy * 0.03, -0.24), (0.07, 0.01, 0.07), "white", seg=10, rings=4)
        for s in (1, -1):
            pipe([(s * 0.2, -0.2, 1.4), (s * 0.2, -0.1, 1.46), (s * 0.2, 0.1, 1.46), (s * 0.2, 0.2, 1.4)], 0.02, "cream", seg=5)
    with at(B.hold["R"], "hand_R"):   # hand bell
        stick(-0.04, 0.08, 0.018, "wood_d", seg=6)
        loft([R(-0.05, 0.03, c="gold"), R(-0.1, 0.05), R(-0.18, 0.075), R(-0.21, 0.1, c="gold"), R(-0.2, 0.08, c="gold_d")], seg=12, m="metal", caps="rf")
        ell((0, 0, -0.22), 0.025, "iron", m="metal", seg=6, rings=4)
    return B


# ---------------------------------------------------------------- customers
@model("customer_villager")
def _():
    B = body(h=0.96, sw=0.9, bulk=0.95, limb=0.9, hipw=1.08, skin="skin", shirt="#5b86cc", pants="brown", boots="brown_d", boot_top=0.22, cap=("#5b86cc", "cream"))
    face(B, brow=6, mouth="smile", blush=True)
    hair(B, "long", "hair_brown")
    with at(B.headM, "head"), part("hat"):   # headscarf
        ell((0, 0.03, 0.07), (0.178, 0.186, 0.14), "cream", c2="apron_d", seg=14)
        ell((0, 0.2, 0.0), (0.05, 0.04, 0.05), "cream", seg=6, rings=4)
    coat(B, "#5b86cc", top=0.99, bot=0.56, flare=0.05, trim="#3f64a6", off=0.01)   # tunic skirt
    belt(B, "leather", z=0.97, h=0.045, buckle="brass", off=0.02)
    apron(B, "cream", top=0.99, bot=0.6, hw=42, bib_hw=30, waist=1.0, pocket=False, strap="apron_d")
    collar(B, "#3f64a6", z=1.44, r=0.1, h=0.03, gap=80)
    for n in "LR":
        cuff(B, n, "#3f64a6", r=0.078, h=0.03)
    with at(B.hold["L"], "hand_L"):   # shopping basket
        loft([R(-0.34, 0.13, 0.1, "wood"), R(-0.3, 0.15, 0.115, "wood_l"), R(-0.14, 0.185, 0.14, "wood_l"), R(-0.12, 0.195, 0.15, "wood"), R(-0.13, 0.17, 0.125, "wood_d")], seg=12, caps="rf", n=2.6)
        pipe([(-0.18, 0, -0.13), (-0.16, 0, -0.03), (-0.08, 0, 0.035), (0.08, 0, 0.035), (0.16, 0, -0.03), (0.18, 0, -0.13)], 0.014, "wood", seg=5)
        ell((-0.07, -0.03, -0.12), 0.06, "red", m="gloss", seg=8, rings=5)
        ell((0.06, 0.03, -0.12), 0.065, "green", seg=8, rings=5)
        ell((0.05, -0.06, -0.11), 0.05, "orange", seg=8, rings=5)
        with at(T((-0.04, 0.06, -0.1), (30, 20, 0))):
            loft([R(0.0, 0.03, c="#d9a04e"), R(0.22, 0.026, c="#e8bd6a")], seg=6, caps="fr")
    return B


@model("customer_adventurer")
def _():
    B = body(h=1.02, sw=1.12, bulk=1.05, limb=1.08, skin="skin_tan", shirt="leather", sleeve="cream", fore="leather_d", sleeve_len="elbow", glove="leather_d",
             pants="olive", boots="leather_d", boot_top=0.36, cap=("olive", "red"))
    face(B, brow=-8, brow_c="hair_blond", mouth="smile")
    hair(B, "spiky", "hair_blond")
    belt(B, "leather_d", z=0.955, h=0.06, buckle="brass", off=0.018)
    pauldron(B, "L", "leather_d", r=(0.13, 0.135, 0.095), dz=0.035, m="cloth", rim="brass")
    strap(B, -0.17, 0.19, "leather_d", r=0.02, z0=1.0, z1=1.425)
    with at(None, "neck"):   # scarf
        loft([R(1.41, 0.115, 0.11, "red"), R(1.49, 0.105, 0.1, "red")], seg=10, caps="rr", dome=0.3)
    with at(None, "chest"):
        prism([(-0.02, 1.44), (-0.14, 1.42), (-0.16, 1.2), (-0.09, 1.16)], 0.03, "red", bevel=0.008)
    for n in "LR":
        cuff(B, n, "brass", r=0.092, m="metal", h=0.025, zoff=0.2)
    pack_bone(B, (0, 0.17, 1.38))
    with at(None, "sp_pack"):   # backpack + bedroll
        rbox((0.36, 0.22, 0.44), (0, 0.27, 1.16), "green", r=0.05)
        rbox((0.3, 0.06, 0.2), (0, 0.39, 1.1), "green_d", r=0.02)
        rbox((0.37, 0.23, 0.05), (0, 0.27, 1.3), "green_d", r=0.015)
        with at(T((0, 0.27, 1.45), (0, 90, 0))):
            loft([R(-0.23, 0.075, c="tan"), R(-0.1, 0.08, c="tan"), R(-0.095, 0.083, c="leather_d"), R(-0.06, 0.083, c="leather_d"), R(-0.055, 0.08, c="tan"),
                  R(0.055, 0.08, c="tan"), R(0.06, 0.083, c="leather_d"), R(0.095, 0.083, c="leather_d"), R(0.1, 0.08, c="tan"), R(0.23, 0.075, c="tan")], seg=10, caps="rr", dome=0.3)
        ell((0.2, 0.3, 1.02), (0.05, 0.05, 0.07), "steel", m="metal", seg=8, rings=5)   # tin cup
    with at(None, "hips"):   # sheathed short sword
        with at(T((0.25, 0.02, 0.88), (-62, 0, 0))):
            rbox((0.035, 0.06, 0.5), (0, 0, -0.22), "leather_d", r=0.012)
            rbox((0.04, 0.065, 0.05), (0, 0, -0.46), "brass", r=0.012, m="metal")
            rbox((0.04, 0.16, 0.035), (0, 0, 0.045), "brass", r=0.012, m="metal")
            stick(0.06, 0.17, 0.018, "leather", seg=6)
            ell((0, 0, 0.19), 0.03, "brass", m="metal", seg=6, rings=4)
    return B


@model("customer_disguised")
def _():
    B = body(h=1.0, sw=1.22, bulk=1.25, belly=0.07, limb=1.15, hand=1.15, foot=1.1, skin="#1b2420", shirt="coat", pants="coat_d", boots="black", boot_top=0.2,
             glove="black", hands=("R",), neck=1.2, norace=True)
    face(B, eyes="void")
    coat(B, "coat", bot=0.035, flare=0.13, trim="coat_d", off=0.03)
    belt(B, "coat_d", z=1.0, h=0.07, buckle="brass", off=0.05)
    # lumps that are definitely not shoulders
    ell((-0.14, 0.16, 1.3), (0.17, 0.13, 0.15), "coat", w="chest", c2="coat_d")
    ell((0.2, 0.1, 0.72), (0.13, 0.14, 0.16), "coat", w=skirt_w, c2="coat_d")
    # popped collar and lapels
    shell([R(1.38, 0.2, 0.15, "coat_d", w="chest"), R(1.5, 0.2, 0.175, "coat", w={"chest": 0.6, "neck": 0.4}), R(1.64, 0.215, 0.195, "coat", w={"chest": 0.4, "neck": 0.6})],
          270 + 34, 630 - 34, seg=14, thick=0.02, n=2.3)
    for s in (1, -1):
        with at(None, "chest"):
            prism([(s * 0.03, 1.1), (s * 0.15, 1.24), (s * 0.17, 1.42), (s * 0.06, 1.38)], 0.02, "coat_d", bevel=0.006)
    for z in (1.08, 0.86, 0.64):
        for x in (-0.06, 0.06):
            ell((x, front_y(B, max(z, 0.84), x, 0.05 + (0.84 - min(z, 0.84)) * 0.25), z), (0.022, 0.014, 0.022), "brown_d", w=skirt_w, seg=6, rings=4)
    brimhat(B, "brown", band="black", brim=0.29, cr=0.165, ch=0.16, z=0.11, squash=1.05, top=0.86, pinch=0.82, tilt=(-20, 0, 6), droop=0.02)
    for n in "LR":
        cuff(B, n, "coat_d", r=0.115, h=0.07)
    # a tentacle where the left hand should be, and a tail under the hem
    pts = [(0, 0, 0.06), (0.01, -0.02, -0.04), (0.04, -0.06, -0.12), (0.03, -0.12, -0.17), (-0.02, -0.16, -0.16), (-0.05, -0.15, -0.1)]
    with at(B.grip["L"], "hand_L"):
        pipe(pts, [0.07, 0.065, 0.055, 0.045, 0.035, 0.02], ["slime_d", "slime", "slime", "slime", "slime", "#a8f078"], seg=7, m="gloss")
        for p in pts[2:5]:
            ell((p[0] - 0.035, p[1] - 0.01, p[2]), 0.018, "pink", seg=6, rings=4, m="gloss")
    t1 = bone(B, "sp_tail_1", (0.08, 0.3, 0.12), "hips")
    t2 = bone(B, "sp_tail_2", (0.27, 0.54, 0.05), "sp_tail_1")
    with at(None, "hips"):
        tail = [(0.05, 0.2, 0.2), (0.1, 0.38, 0.06), (0.2, 0.52, 0.05), (0.34, 0.56, 0.05), (0.42, 0.5, 0.08), (0.43, 0.42, 0.14)]
        pipe(tail, [0.09, 0.085, 0.07, 0.055, 0.04, 0.02], ["slime_d", "slime_d", "slime", "slime", "slime", "#a8f078"], seg=7, m="gloss",
             w=[{"hips": 1.0}, {t1: 1.0}, {t1: 0.5, t2: 0.5}, {t2: 1.0}, {t2: 1.0}, {t2: 1.0}])
    return B


# ------------------------------------------------------------------ the gear kit (char_gear.glb)
# Plain weapons of every type, for when what is equipped is not the class's signature piece. Rigid meshes in the
# hold frame (origin in the fist, +Z up, -Y forward); chars.js hangs them on the hand, the hip or the back.
# Everything is region "main_hand" (chars.js sets that slot's style on the mesh); the trim takes the rarity colour.
KIT = {}


def kit(name):
    def wrap(f):
        KIT[name] = f
        return f
    return wrap


@kit("gear_sword")
def _():
    with at(T(rot=(0, 0, -90))):
        prism([(-0.036, 0.1), (0.036, 0.1), (0.042, 0.6), (0.0, 0.74), (-0.042, 0.6)], 0.022, "steel", bevel=0.009, m="metal", edge="white")
        prism([(-0.008, 0.12), (0.008, 0.12), (0.008, 0.56), (-0.008, 0.56)], 0.028, "steel_d", m="metal")
    with trim():
        rbox((0.05, 0.22, 0.04), (0, 0, 0.085), "gold", r=0.014, m="metal")
        ell((0, 0, -0.115), 0.034, "gold", m="metal", seg=8, rings=5)
    stick(-0.09, 0.07, 0.021, "leather_d", seg=8)


@kit("gear_mace")
def _():
    stick(-0.12, 0.46, 0.021, "iron", m="metal")
    loft([R(-0.04, 0.027, c="leather_d"), R(0.07, 0.027)], seg=8, caps="ff")
    ell((0, 0, 0.54), (0.07, 0.07, 0.09), "steel_d", m="metal", seg=10, rings=6)
    for k in range(4):
        with at(T((0, 0, 0.54), (0, 0, k * 45))):
            prism([(-0.12, 0.0), (-0.08, 0.085), (0.08, 0.085), (0.12, 0.0), (0.08, -0.085), (-0.08, -0.085)], 0.028, "steel", bevel=0.008, m="metal")
    with trim():
        ell((0, 0, -0.12), 0.03, "gold", m="metal", seg=6, rings=4)
        loft([R(0.4, 0.03, c="gold"), R(0.44, 0.03)], seg=8, m="metal", caps="ff")
        ell((0, 0, 0.655), (0.024, 0.024, 0.045), "gold", m="metal", seg=6, rings=4)


@kit("gear_dagger")
def _():
    with at(T(rot=(0, 0, -90))):
        prism([(-0.028, 0.07), (0.028, 0.07), (0.03, 0.26), (0.0, 0.37), (-0.03, 0.26)], 0.018, "steel", bevel=0.007, m="metal", edge="white")
    with trim():
        rbox((0.04, 0.13, 0.03), (0, 0, 0.06), "gold", r=0.01, m="metal")
        ell((0, 0, -0.09), 0.025, "gold", m="metal", seg=6, rings=4)
    stick(-0.07, 0.05, 0.018, "leather_d", seg=6)


@kit("gear_wand")
def _():
    stick(-0.08, 0.34, 0.015, "wood_d", seg=6, r1=0.011)
    with trim():
        loft([R(0.3, 0.02, c="gold"), R(0.34, 0.024), R(0.36, 0.016)], seg=8, m="metal", caps="ff")
        ell((0, 0, -0.085), 0.02, "gold", m="metal", seg=6, rings=4)
    ell((0, 0, 0.405), (0.04, 0.04, 0.052), "glow_b", m="glow_b", seg=8, rings=5)


@kit("gear_tome")
def _():
    with at(T((0, -0.06, 0.1), (-38, 0, 0))):
        rbox((0.25, 0.32, 0.07), (0, 0, 0), "purple_d", r=0.012)
        rbox((0.23, 0.3, 0.05), (0.012, 0, 0), "cream", r=0.006)
        rbox((0.03, 0.325, 0.074), (-0.115, 0, 0), "purple", r=0.01)
        with trim():
            for x in (-0.09, 0.09):
                for y in (-0.125, 0.125):
                    rbox((0.05, 0.05, 0.078), (x, y, 0), "gold", r=0.008, m="metal")
            ell((0, 0, 0.036), (0.04, 0.05, 0.012), "gold", m="metal", seg=8, rings=4)


@kit("gear_relic")
def _():
    # a hand lantern on a ring: the holy light the Mender carries
    torus(0.04, 0.01, "gold_d", (0, 0, 0.0), rot=(90, 0, 0), seg=10, tseg=4, m="metal")
    pipe([(0, 0, -0.04), (0, 0, -0.09)], 0.008, "gold_d", seg=4, m="metal")
    with trim():
        loft([R(-0.09, 0.02, c="gold"), R(-0.11, 0.07), R(-0.125, 0.075)], seg=8, m="metal", caps="ff")
        loft([R(-0.275, 0.075, c="gold"), R(-0.29, 0.07), R(-0.31, 0.03)], seg=8, m="metal", caps="fr")
    for k in range(4):
        a = k * pi / 2 + pi / 4
        pipe([(cos(a) * 0.066, sin(a) * 0.066, -0.125), (cos(a) * 0.066, sin(a) * 0.066, -0.275)], 0.008, "gold_d", seg=4, m="metal")
    ell((0, 0, -0.2), (0.052, 0.052, 0.07), "#fff2b0", m="glow_w", seg=8, rings=5)


@kit("gear_bow")
def _():
    pts, rs, cs = [], [], []
    for i in range(13):
        t = i / 12 * 2 - 1
        pts.append((0, 0.16 * t * t, t * 0.62))
        rs.append(0.03 - 0.016 * abs(t))
        cs.append("wood" if abs(t) > 0.2 else "leather_d")
    pipe(pts, rs, cs, seg=6)
    pipe([(0, 0.16, -0.62), (0, 0.16, 0.62)], 0.007, "cream", seg=4)
    with trim():
        for z in (-0.62, 0.62):
            ell((0, 0.16, z), (0.028, 0.032, 0.045), "gold", m="metal", seg=6, rings=4)
        for z in (-0.12, 0.12):
            loft([R(z - 0.022, 0.036, c="gold", y=0.16 * (z / 0.62) ** 2), R(z + 0.022, 0.036, y=0.16 * (z / 0.62) ** 2)], seg=6, m="metal", caps="ff")


@kit("gear_thrown")
def _():
    # a quiver of throwing darts (worn on the back)
    with at(T(rot=(0, 0, 0))):
        loft([R(-0.3, 0.05, 0.04, "leather_d"), R(-0.28, 0.062, 0.05, "leather"), R(0.12, 0.07, 0.056, "leather"), R(0.14, 0.074, 0.06, "leather_d")], seg=10, caps="rf")
        with trim():
            loft([R(0.1, 0.074, 0.06, "gold"), R(0.135, 0.076, 0.062, "gold")], seg=10, caps="ff", m="metal")
            loft([R(-0.2, 0.066, 0.053, "gold"), R(-0.17, 0.067, 0.054, "gold")], seg=10, caps="ff", m="metal")
        for x, y, h, a in ((-0.03, 0.0, 0.3, 30), (0.03, 0.015, 0.27, -40), (0.0, -0.02, 0.33, 80)):
            with at(T((x, y, 0))):
                stick(0.1, h, 0.008, "wood_l", seg=4)
                with at(T((0, 0, h), (0, 0, a))):
                    prism([(-0.032, -0.08), (0.032, -0.08), (0.0, 0.03)], 0.006, "red", bevel=0.0)


@kit("gear_lute")
def _():
    # carried by the neck, the bowl hanging below the hand
    stick(-0.12, 0.2, 0.02, "wood_d", seg=6)
    ell((0, 0.0, -0.3), (0.15, 0.085, 0.2), "wood_l", c2="wood", seg=12, rings=7)
    ell((0, -0.078, -0.3), (0.05, 0.012, 0.05), "#2a1a10", seg=10, rings=4)
    with trim():
        torus(0.056, 0.008, "gold", (0, -0.082, -0.3), rot=(90, 0, 0), seg=12, tseg=4, m="metal")
        rbox((0.07, 0.03, 0.022), (0, -0.07, -0.42), "gold", r=0.006, m="metal")
    rbox((0.055, 0.03, 0.13), (0, 0.012, 0.26), "wood_d", r=0.01, rot=(18, 0, 0))
    for s in (1, -1):
        for z in (0.23, 0.29):
            ell((s * 0.04, 0.02, z), 0.014, "cream", seg=6, rings=4)
    for x in (-0.012, 0.0, 0.012):
        pipe([(x, -0.088, -0.42), (x, -0.024, 0.2)], 0.0025, "cream", seg=3)


@kit("gear_drum")
def _():
    stick(-0.06, 0.06, 0.02, "wood_d", seg=6)
    with at(T((0, -0.04, 0.2), (90, 0, 0))):
        loft([R(-0.05, 0.17, c="wood"), R(0.05, 0.17)], seg=14, caps="ff")
        ell((0, 0, 0.05), (0.16, 0.16, 0.012), "cream", seg=14, rings=4)
        with trim():
            loft([R(0.036, 0.176, c="gold"), R(0.056, 0.176)], seg=14, caps="ff", m="metal")
            loft([R(-0.056, 0.176, c="gold"), R(-0.036, 0.176)], seg=14, caps="ff", m="metal")
        for k in range(6):
            a = k * pi / 3
            ell((cos(a) * 0.178, sin(a) * 0.178, 0.0), (0.018, 0.018, 0.03), "red", seg=6, rings=4)


# ------------------------------------------------------------------ build
def main():
    global RACE
    os.makedirs(OUT, exist_ok=True)
    names = [n for n in M if not ONLY or n in ONLY]
    L.clear_scene()
    count = 0
    for n in names:
        hero = n.startswith("hero_")
        races = [r for r in RACES if not ONLY_RACES or r in ONLY_RACES] if n != "customer_disguised" else ["hearthfolk"]
        for race in races:
            RACE = race
            L.reset()
            B = M[n]()
            zmap(B)
            if not hero:                       # staff and customers stay one mesh (a mosskin's cap is its hat)
                for i in range(len(L.G.fp)):
                    if not (race == "mosskin" and L.G.fp[i] == "hat"):
                        L.G.fp[i] = "body"
            fname = n if race == "hearthfolk" else "%s__%s" % (n, race)
            objs, arm, tris = L.build_character(fname, B.J, scale=B.o.h, drop=("hat",) if race == "mosskin" else ())
            L.export_glb(os.path.join(OUT, fname + ".glb"), [arm] + objs)
            hgt = max(max(v.co.z for v in o_.data.vertices) for o_ in objs)
            tot = sum(tris.values())
            # what is on screen at once: never the hat and the helmet together, and one skill prop at most
            sk = [v for k, v in tris.items() if k.startswith("skill_")]
            shown = tot - min(tris.get("hat", 0), tris.get("helm", 0)) - (sum(sk) - max(sk) if sk else 0)
            print("CHAR %-30s %5d tris shown (%5d in file: %s)  %.2f m%s" % (fname, shown, tot, " ".join("%s %d" % kv for kv in tris.items()), hgt, "  OVER BUDGET" if shown > 10000 else ""))
            L.clear_scene()
            count += 1
    if not ONLY or "char_gear" in ONLY:
        RACE = "hearthfolk"
        objs = []
        for kn, fn in KIT.items():
            L.reset()
            with reg("main_hand"):
                fn()
            ob, tris = L.build_rigid(kn)
            objs.append(ob)
            print("GEAR %-16s %5d tris" % (kn, tris))
        L.export_glb(os.path.join(OUT, "char_gear.glb"), objs)
        L.clear_scene()
    print("CHARACTERS", count, "->", OUT)


main()
