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
  kit       char_gear*.glb, the weapons of every type and tier, are GEAR's (gear.py, sculta/gear): not written here.

Round 3 (docs/MODELS.md "Characters, round 3"):
  races     staff and customers are built once per race too (staff_guard__tuskling.glb ...; not customer_disguised).
  trim      wider trim everywhere (helmet bands, pauldron rims, belts, armbands, hems, boot cuffs) so a rarity reads
            at the default zoom; legband=True gives a class a band above the knee.
  skills    part("skill_<name>"): a prop for one skill (the auditor's stamp and bill, the mender's lunchbox, apple,
            jam jar, spray bottle and family pack). chars.js shows it only while that skill plays.
  AOTD_CHAR_OUT=<dir> builds somewhere else (to look before replacing what the game loads).
"""
import bpy, os, sys, math
import numpy as np
from math import sin, cos, pi, radians

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import charlib as L
import charforms as F
from charlib import R, T, at, loft, ell, rbox, pipe, torus, shell, prism, tone, mixc, col, reg, trim, part, clay, patch, lock
from charsdf import noise, fbm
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
                      skin="#d6a84a", skin_m="brass"),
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
        o.sleeve_len, o.fore, o.fore_m = o.sleeve_len, o.fore, o.fore_m
    B = O(o=o)
    B.hero = o.hero
    b, sw, be = o.bulk, o.sw, o.belly
    sm = o.skin_m
    B.prof = [
        (0.76, 0.125 * b, 0.105 * b, 0.0),
        (0.82, 0.178 * b * o.hipw, 0.134 * b, 0.004),
        (0.90, 0.182 * b * o.hipw, 0.136 * b + be * 0.5, 0.002 - be * 0.3),
        (1.02, 0.156 * b + be, 0.118 * b + be * 1.3, -be * 0.9),
        (1.14, 0.188 * b * (0.5 + 0.5 * sw) + be * 0.6, 0.138 * b + be * 0.9, -0.006 - be * 0.6),
        (1.27, 0.226 * b * sw, 0.156 * b, -0.014),
        (1.36, 0.238 * b * sw, 0.140 * b, -0.004),
        (1.425, 0.188 * b * sw, 0.110 * b, 0.006),
        (1.465, 0.090 * o.neck, 0.084 * o.neck, 0.010),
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
    # ---- torso: the trouser seat, then the shirt bloused over it. Hard shirts (metal) are a sculpted breastplate.
    plate = o.shirt_m == "metal"
    core = F.lathe(B.prof, n=B.tn)
    sz = o.shirt_z

    def shirt_h(P):                                       # pleats above the belt, pulls from the armpits
        a = np.arctan2(P[:, 0], -P[:, 1]); z = P[:, 2]; ax = np.abs(P[:, 0])
        h1 = 0.0055 * F.ridge(a * 9 + 5 * noise(P, 7, 21)) * F.smooth(sz + 0.2, sz + 0.02, z)
        h2 = 0.0045 * F.ridge(z * 60 + ax * 46 + 3 * noise(P, 8, 22)) * F.bell(z, 1.27, 0.07) * F.smooth(0.07, 0.16, ax)
        return (h1 + h2 + 0.006 * F.bell(z, sz + 0.045, 0.03)) * (1 - 0.5 * min(1, be * 12))
    if plate:
        def shirt_h(P):
            ax = np.abs(P[:, 0]); z = P[:, 2]; fr = F.smooth(0.0, -0.06, P[:, 1])
            pec = 0.010 * np.exp(-(((ax - 0.085 * b) / 0.08) ** 2 + ((z - 1.29) / 0.075) ** 2)) * fr
            keel = 0.008 * np.exp(-(ax / 0.018) ** 2) * F.bell(z, 1.22, 0.16) * fr
            lame = 0.006 * ((((z - 0.95) / 0.062) % 1.0) - 0.5) * F.smooth(1.16, 1.13, z)
            dent = -0.006 * np.clip((noise(P, 9, 31) - 0.72) * 6, 0, 1)
            return pec + keel + lame + dent
    if o.shirt_m == "cloth" and not plate and o.pecs is not False:
        chest = F.sym(F.SE((0.085 * b, -0.115 * b, 1.29), (0.085 * b, 0.05, 0.075)))
        shp = F.soft(0.06, core, chest)
    else:
        shp = core
    shirt = F.bump(shp, shirt_h)
    X, Y = 0.30 * b * max(1, sw) + be, 0.26 * b + be * 2
    with reg("legs"):
        clay(F.both(0, core, lambda P: P[:, 2] - (sz + 0.02)), (-X, -Y, 0.68), (X, Y, sz + 0.05), F.dye(o.pants, mott=0.12, seed=3) if o.pants_m != "metal" else F.dye(o.pants, mott=0.2, seed=3), w=lambda p: torso_w(p.z), m=o.pants_m, h=0.012, tris=170)
    with reg("chest"):
        clay(F.both(0.004, shirt, lambda P: (sz - 0.004) - P[:, 2]), (-X, -Y, sz - 0.03), (X, Y, 1.56), F.dye(o.shirt, shirt_h, 0.006, mott=0.12 if not plate else 0.22, seed=5, z0=sz, z1=sz + 0.22, low=0.86),
             w=lambda p: torso_w(p.z), m=o.shirt_m, h=0.0105, tris=o.torso_tris or 620)
    B.skin = shirt
    nk = 0.076 * o.neck
    neck = F.cone((0, 0.012, 1.40), (0, 0.0, 1.60), nk * 1.06, nk * 0.94, (1, 1.02, 1))
    neck = F.soft(0.03, neck, F.sym(F.cone((0.03, -0.03 - 0.02 * o.neck, 1.44), (0.075, 0.03, 1.57), 0.022, 0.024)), F.SE((0, -nk * 0.95, 1.525), (0.018, 0.018, 0.022)))
    clay(F.both(0, neck, lambda P: np.maximum(1.40 - P[:, 2], P[:, 2] - 1.60)), (-0.17, -0.17, 1.38), (0.17, 0.17, 1.62), F.dye(tone(o.skin, 0.94), mott=0.08, seed=6),
         w=lambda p: {"chest": max(0, 1 - (p.z - 1.40) / 0.06), "neck": min(1, (p.z - 1.38) / 0.06)}, m=sm, h=0.01, tris=170)
    # ---- arms (straight down; chars.js poses them)
    B.armM, B.grip, B.hold = {}, {}, {}
    dl = 0.086 * o.limb
    fo = o.forearm
    zend = -L1 - L2
    # (z, rx, ry, y): deltoid, biceps, elbow, the bulge of the forearm, a narrow wrist
    atab = [(zend - 0.02, dl * 0.62 * fo, dl * 0.54 * fo, 0.0), (zend + 0.05, dl * 0.70 * fo, dl * 0.62 * fo, 0.0), (-L1 - 0.075, dl * 0.93 * fo, dl * 0.86 * fo, -0.004), (-L1 - 0.02, dl * 0.80, dl * 0.80, 0.004),
            (-L1 + 0.045, dl * 0.78, dl * 0.82, 0.004), (-0.13, dl * 0.92, dl * 0.98, -0.003), (-0.04, dl * 1.02, dl * 1.04, 0.0), (0.02, dl * 0.92, dl * 0.96, 0.0), (0.06, dl * 0.52, dl * 0.60, 0.0)]
    B.atab = atab
    arm = F.lathe(atab)
    zs_ = {"long": zend, "short": -0.15, "elbow": -L1 - 0.02, "none": 0.5}[o.sleeve_len]
    A = dl * 1.5 + 0.03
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
        B.aw = aw
        aW = lambda p, aw=aw: aw(p.z - SH)
        with at(B.armM[n]):
            if zs_ > zend + 0.001:       # some bare / armoured forearm shows
                top = min(0.035, zs_ + 0.03)
                metal = (o.fore_m or "") == "metal" or (not o.fore and sm in ("metal", "brass"))

                def fh(P, s=s, metal=metal):
                    if metal:            # a bracer: a raised spine and a flared rim
                        a = np.arctan2(P[:, 0] * s, -P[:, 1])
                        return 0.006 * F.bell(a, 1.2, 0.22) + 0.005 * F.bell(P[:, 2], zend + 0.055, 0.012) + 0.005 * F.bell(P[:, 2], -L1 - 0.055, 0.012)
                    return 0.004 * F.bell(P[:, 2], -L1 - 0.09, 0.05) * np.cos(np.arctan2(P[:, 0] * s, -P[:, 1]) - 0.9)
                base = F.C(o.fore or o.skin)

                def fpaint(P, N, s=s, metal=metal):
                    k = 1 + 0.1 * (fbm(P, 18, 7, 2) - 0.5)
                    out = np.tile(base, (len(P), 1)) * k[:, None]
                    if not o.fore and sm == "skin":     # warm elbows, darker hair on the outside
                        e_ = F.bell(P[:, 2], -L1, 0.03) * F.smooth(-0.01, 0.04, P[:, 1])
                        out = out * (1 - 0.6 * e_[:, None] * (1 - np.array((1, 0.74, 0.66))))
                    return out
                with reg("hands" if o.fore else "none"):
                    clay(F.both(0, F.bump(arm, fh), lambda P: np.maximum(P[:, 2] - top, zend - 0.012 - P[:, 2])), (-A, -A, zend - 0.03), (A, A, top + 0.03), fpaint, w=aW, m=o.fore_m or (sm if not o.fore else "leather"), h=0.0085, tris=230 if zs_ > -0.2 else 170)
            if zs_ < 0.4:                # a sleeve
                sm_ = o.sleeve_m or o.shirt_m
                hard = sm_ == "metal"

                def sh_(P, s=s, hard=hard):
                    a = np.arctan2(P[:, 0] * s, -P[:, 1]); z = P[:, 2]
                    if hard:
                        return 0.007 * ((((z + 0.4) / 0.05) % 1.0) - 0.5)
                    q = noise(P, 10, 41 + (s > 0))
                    e1 = 0.0062 * F.ridge(z * 120 + 1.8 * np.cos(a - 0.4) + 3 * q) * F.bell(z, -L1 + 0.005, 0.05)
                    e2 = 0.0052 * F.ridge(z * 105 + 1.4 * np.sin(a) + 3 * q) * F.bell(z, max(zs_, zend) + 0.045, 0.04)
                    e3 = 0.0042 * F.ridge(a * 3 + z * 34 + 2 * q) * F.bell(z, -0.09, 0.06)
                    return e1 + e2 * (zs_ < -0.2) + e3 + 0.004
                flare = F.bump(F.grow(arm, 0.007 + (o.loose or 0)), sh_)
                sl = F.both(0.003, flare, lambda P: zs_ - P[:, 2] - (0.01 if zs_ > zend + 0.001 else 0.0))
                with reg("chest"):
                    clay(sl, (-A - 0.02, -A - 0.02, zs_ - 0.03), (A + 0.02, A + 0.02, 0.13), F.dye(o.sleeve or o.shirt, sh_, 0.006, mott=0.12, seed=8), w=aW, m=sm_, h=0.0085, tris=280 if zs_ < -0.2 else 170)
                    if zs_ > zend + 0.001 and o.hem is not False:   # a rolled hem where the sleeve stops
                        rx_, ry_ = limb_r(B, zs_)
                        band(zs_ + 0.022, rx_ + 0.016, ry_ + 0.016, 0.052, o.hem or tone(o.sleeve or o.shirt, 0.72), aw(zs_), m=sm_, th=0.007)
                    elif o.hero and o.hem is not False:             # long sleeves: an armband below the shoulder
                        rx_, ry_ = limb_r(B, -0.165)
                        band(-0.165, rx_ + 0.014, ry_ + 0.014, 0.058, o.hem or tone(o.sleeve or o.shirt, 0.72), aw(-0.165), m=sm_, th=0.005)
        if n in o.hands:
            with at(B.grip[n], "hand_" + n), reg("hands" if o.glove else "none"):
                k = o.hand * 1.02
                race = o.race
                F.hand(s, o.glove or o.skin, k, m=(o.glove_m if o.glove_m != "cloth" else "leather") if o.glove else sm, fingers=3 if race in ("tuskling", "mosskin") else 4,
                       thin=1.14 if race in ("tuskling", "brassborn") else 0.92 if race == "glimmerfae" else 1.0, tris=310)
                if race == "tuskling" and not o.glove:              # blunt dark nails
                    for i in range(3):
                        ell((-s * 0.037 * k, (-0.05 + 0.1 * (i + 0.5) / 3) * k, -0.012 * k), (0.007 * k, 0.013 * k, 0.012 * k), "#3a2a26", seg=6, rings=4, m="gloss")
    # ---- legs: trousers that crease behind the knee and stack on the boot
    tl = B.tl = 0.105 * o.limb * (0.55 + 0.45 * b)
    bt = o.boot_top
    B.ltab = ltab = [(0.05, tl * 0.60, tl * 0.62, 0.0), (0.12, tl * 0.60, tl * 0.64, 0.002), (0.20, tl * 0.70, tl * 0.78, 0.008), (0.31, tl * 0.82, tl * 0.92, 0.012), (0.40, tl * 0.74, tl * 0.82, 0.0), (0.46, tl * 0.78, tl * 0.88, -0.006),
                     (0.58, tl * 0.88, tl * 0.98, -0.004), (0.72, tl * 0.99, tl * 1.10, 0.0), (0.82, tl * 0.98, tl * 1.06, 0.004), (0.89, tl * 0.80, tl * 0.88, 0.004)]
    leg = F.lathe(ltab)
    A = tl * 1.35 + 0.035
    bm_ = "leather" if o.boots_m in ("cloth", "gloss") else o.boots_m
    kind = o.boot or ("plate" if o.boots_m == "metal" else "riding" if bt > 0.33 else "dress" if o.boots_m == "gloss" else "work")
    hardp = o.pants_m == "metal"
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
            t = min(1.0, max(0.0, (0.15 - z) / 0.05))
            return {"shin_" + n: 1 - t, "foot_" + n: t}
        B.lw = lw
        lW = lambda p, lw=lw: lw(p.z)

        def ph(P, s=s):
            a = np.arctan2(P[:, 0] * s, -P[:, 1]); z = P[:, 2]; q = noise(P, 9, 51 + (s > 0))
            if hardp:
                return 0.008 * ((((z - 0.02) / 0.075) % 1.0) - 0.5) * (np.abs(z - 0.44) > 0.05)
            k1 = 0.0068 * F.ridge(z * 88 + 1.5 * np.cos(a) + 3 * q) * F.bell(z, 0.43, 0.055) * (0.55 - 0.45 * np.cos(a))
            k2 = 0.0085 * F.ridge(z * 92 + 1.6 * np.sin(a + 1) + 3 * q) * F.bell(z, bt + 0.05, 0.045)
            k3 = 0.005 * F.ridge(z * 44 - np.abs(a) * 2.2 + 3 * q) * F.bell(z, 0.72, 0.08)
            return k1 + k2 + k3 + 0.013 * F.bell(z, bt + 0.045, 0.04)
        with at((s * hx, 0, 0)):
            with reg("legs"):
                pl = F.both(0.0, F.bump(leg, ph), lambda P: np.maximum(bt - 0.035 - P[:, 2], P[:, 2] - (0.36 if o.robe else 0.885)))      # under a closed robe only the shins exist
                clay(pl, (-A, -A, bt - 0.06), (A, A, 0.9), F.dye(o.pants, ph, 0.0075, mott=0.14, seed=9, z0=0.2, z1=0.7, low=0.74), w=lW, m=o.pants_m, h=0.0105, tris=int((280 if bt < 0.33 else 230) * (o.leg_k or 1)))
            if o.legband and not o.robe:                                                 # a band above the knee (the legs slot's trim)
                i_ = F.lathe(ltab).cub
                rx_, ry_ = float(i_(np.array([0.555]), 1)[0]), float(i_(np.array([0.555]), 2)[0])
                with reg("legs", True):
                    band(0.555, rx_ + 0.013, ry_ + 0.013, 0.052, tone(o.pants, 0.7), lw(0.555), m="leather", th=0.005, y=-0.004)
            with reg("feet"):
                bo = 0.012 * o.foot

                def bh(P, s=s):
                    z = P[:, 2]; a = np.arctan2(P[:, 0] * s, -P[:, 1])
                    if bm_ == "metal":
                        return 0.007 * F.bell(a, 0, 0.25) + 0.004 * F.bell(z, 0.2, 0.012)
                    return 0.0036 * F.ridge(z * 120 + 2 * np.cos(a) + 3 * noise(P, 10, 61)) * F.bell(z, 0.17, 0.04) + 0.012 * F.smooth(bt - 0.06, bt, z)
                if bt > 0.19:
                    clay(F.both(0.004, F.bump(F.grow(leg, bo), bh), lambda P: np.maximum(0.15 - P[:, 2], P[:, 2] - bt)), (-A, -A, 0.12), (A, A, bt + 0.03),
                         F.dye(o.boots, bh, 0.005, mott=0.22, seed=10, z0=0.05, z1=0.3, low=0.8), w=lW, m=bm_, h=0.0095, tris=160)
                F.boot(B, n, s, 0.0, o.boots, bm_, kind=kind, f=o.foot, top=max(bt, 0.21), sole=o.sole, w=lW, toe=o.toe, ankle_r=tl * 0.62 + bo, tris=240)
                rx_, ry_ = (float(leg.cub(np.array([bt - 0.005]), i)[0]) for i in (1, 2))
                band(bt - 0.004, rx_ + bo + 0.018, ry_ + bo + 0.018, 0.062, tone(o.boots, 0.8), lw(bt), m=bm_, th=0.008, y=float(leg.cub(np.array([bt]), 3)[0]))
    # ---- the head (built by face())
    B.headM = T((0, 0, 1.645 + (o.neck - 1) * 0.02 + (o.head - 1) * 0.15), scale=o.head)
    race_body(B)
    return B


def limb_r(B, z):
    """Half widths of the arm at z below the shoulder."""
    c = F.lathe(B.atab).cub
    return float(c(np.array([z]), 1)[0]), float(c(np.array([z]), 2)[0])


def band(z, rx, ry, h, c, w, m="cloth", th=0.006, y=0.0, x=0.0, seg=12, n=2.0, t=True, stitch=None):
    """A rounded band round a limb or the waist, by default the trim of the current slot: bevelled edges, a crease
    down the middle and (stitch) a row of stitches or studs."""
    c1 = tone(c, 1.12); c0 = tone(c, 0.72)
    loft([R(z - h / 2, rx - th, ry - th, c0, x=x, y=y, w=w, t=t), R(z - h * 0.34, rx + th, ry + th, c1, x=x, y=y, t=t),
          R(z + h * 0.34, rx + th, ry + th, c1, x=x, y=y, t=t), R(z + h / 2, rx - th, ry - th, c0, x=x, y=y, t=t)], seg=seg, m=m, n=n, caps="nn")
    if stitch:
        for i in range(seg):
            a = 2 * pi * (i + 0.5) / seg
            ell((x + cos(a) * (rx + th) * 0.99, y + sin(a) * (ry + th) * 0.99, z), 0.008, stitch, seg=5, rings=3, w=w, m="metal")


def cuff(B, n, c, r=0.085, zoff=0.0, m="cloth", h=0.05):
    """A flared cuff / bracer rim at the wrist (the hands slot's trim)."""
    z = -B.L1 - B.L2 + 0.02 + zoff
    sleeved = B.o.sleeve_len == "long"
    lr = limb_r(B, z + h * 0.5)[0] + (0.016 if sleeved else 0.010)
    r = max(lr * 1.08, min(r, lr * 1.1 + 0.014 * (h > 0.06)))
    mm = "leather" if m == "cloth" and (c in ("leather", "leather_d", "brown_d")) else m
    c1, c0 = tone(c, 1.14), tone(c, 0.7)
    with at(B.armM[n], "forearm_" + n), reg("hands", True):
        lt = limb_r(B, z + h)[0] + (0.012 if sleeved else 0.004)
        loft([R(z + h + 0.004, lt * 0.9, c=c0), R(z + h, lt + 0.010, c=c1), R(z + h * 0.5, (lt + r) / 2 + 0.004, c=c), R(z, r, c=c1), R(z - 0.014, r * 0.7, c=c0)], seg=12, m=mm, caps="nn")


def head_z(B):
    return 1.645 + (B.o.neck - 1) * 0.02 + (B.o.head - 1) * 0.15


# ------------------------------------------------------------------ races: what each adds to the shared body
def race_body(B):
    """Body features of the hero's race (called at the end of body()). Head features are in face()."""
    race, o = B.o.race, B.o
    sk, sm = o.skin, o.skin_m
    if race == "mosskin":
        # the cap: the top of the head, in the class's colour, on its own springy bone. Gills under it.
        cc, sc = o.cap
        bone(B, "sp_cap", (0, 0.0, head_z(B) + 0.07 * o.head), "head")
        spots = [(20, 0.185, 1.0), (95, 0.14, 0.85), (160, 0.21, 0.9), (228, 0.13, 0.75), (292, 0.2, 1.1), (338, 0.07, 0.8), (128, 0.255, 0.55), (258, 0.25, 0.6), (55, 0.25, 0.6), (195, 0.255, 0.5), (318, 0.262, 0.5)]
        cap = F.lathe([(-0.045, 0.262, 0.262, 0), (-0.02, 0.287, 0.287, 0), (0.02, 0.29, 0.29, 0), (0.07, 0.258, 0.258, 0), (0.115, 0.2, 0.2, 0.004), (0.15, 0.13, 0.13, 0.008), (0.17, 0.065, 0.065, 0.01), (0.176, 0.02, 0.02, 0.01)])
        SP = np.array([(cos(radians(a)) * r_, sin(radians(a)) * r_, k) for a, r_, k in spots])

        def spot(P):
            m_ = np.zeros(len(P))
            for x, y, k in SP:
                d = np.sqrt((P[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2) / (0.040 * k)
                m_ = np.maximum(m_, F.smooth(1.15, 0.8, d))
            return m_ * (P[:, 2] > -0.03)

        def caph(P):
            a = np.arctan2(P[:, 1], P[:, 0]); r_ = np.hypot(P[:, 0], P[:, 1])
            rim = 0.008 * np.sin(a * 5 + 1) * F.smooth(0.2, 0.3, r_) + 0.004 * np.sin(a * 11) * F.smooth(0.24, 0.3, r_)
            return rim + 0.011 * spot(P) + 0.012 * (fbm(P, 7, 71, 2) - 0.5)
        under = F.cut(0.012, F.bump(cap, caph), F.SE((0, 0, -0.062), (0.25, 0.25, 0.052)))
        a1, a2, sp = F.C(cc), F.C(tone(cc, 0.55)), F.C(sc)

        def capp(P, N):
            r_ = np.hypot(P[:, 0], P[:, 1]); a = np.arctan2(P[:, 1], P[:, 0])
            c = F.mixp(np.tile(a1 * 1.12, (len(P), 1)), np.tile(a2, (len(P), 1)), F.smooth(0.12, 0.3, r_) * 0.9) * (1 + 0.24 * (fbm(P, 13, 72, 2) - 0.5))[:, None]
            c = F.mixp(c, np.tile(sp, (len(P), 1)), spot(P))
            gill = np.tile(F.C("#e8d8b0"), (len(P), 1)) * (0.72 + 0.4 * np.abs(np.cos(a * 16)))[:, None]
            return F.mixp(c, gill, (N[:, 2] < -0.25) * (P[:, 2] < 0.0) * 1.0)
        with at(B.headM, "sp_cap"):
            with at(T((0, 0.026, 0.092), (-17, 0, 0))):
                clay(under, (-0.33, -0.33, -0.08), (0.33, 0.33, 0.22), capp, m="skin", h=0.012, tris=760)
        # little shelf caps up the back of the neck, moss on the shoulders
        with at(None, "chest"):
            for i, (x, z, r_) in enumerate(((-0.07, 1.4, 0.055), (0.06, 1.35, 0.045), (-0.01, 1.29, 0.036))):
                y = prof_at(B, z)[1] + prof_at(B, z)[2] + 0.012
                loft([R(z - 0.012, r_ * 0.6, c="#d8c698", x=x, y=y), R(z, r_, r_ * 0.85, c="#eadcb6", x=x, y=y), R(z + 0.006, r_ * 1.02, r_ * 0.87, c=tone(cc, 0.7), x=x, y=y), R(z + 0.02, r_ * 0.7, r_ * 0.6, c=cc, x=x, y=y)], seg=10, caps="fr", dome=0.4, m="skin")
    elif race == "brassborn":
        # the wind-up key between the shoulder blades (chars.js turns the bone, a tick at a time) and rivets
        ky = prof_at(B, 1.3)[1] + prof_at(B, 1.3)[2]
        bone(B, "key", (0, ky + 0.02, 1.3), "chest")
        with at(T((0, ky, 1.3)), "key"):
            with at(T(rot=(-90, 0, 0))):
                loft([R(0.0, 0.05, c="#6d4f1e"), R(0.014, 0.05), R(0.018, 0.03, c="#8a6a2c"), R(0.2, 0.021, c="#a87f36")], seg=10, m="metal", caps="ff")
            with at(T((0, 0.21, 0), (90, 0, 0))):          # the bow of the key: two lobes, bevelled
                for sx_ in (1, -1):
                    pipe([(sx_ * (0.075 + 0.062 * cos(2 * pi * i / 9)), 0.062 * sin(2 * pi * i / 9), 0) for i in range(9)], 0.0205, "#eec25a", seg=5, m="metal", closed=True)
                rbox((0.07, 0.055, 0.05), (0, 0, 0), "#b98a35", r=0.014, m="metal")
        for s in (1, -1):
            n = "L" if s > 0 else "R"
            for z in (0.0, -0.11):
                ell((s * (B.sx + 0.088 * o.limb), 0, B.SH + z), (0.012, 0.022, 0.022), "#6d4f1e", m="metal", w={"upperarm_" + n: 1.0}, seg=6, rings=3)
        for i, z in enumerate((1.425, 1.455, 1.485)):       # a collar of neck rings
            r_ = (0.104 - i * 0.004) * o.neck
            loft([R(z - 0.012, r_ * 0.9, c="#5a4018", w="neck"), R(z - 0.006, r_, c="#a87f36"), R(z + 0.006, r_), R(z + 0.012, r_ * 0.9, c="#5a4018")], seg=12, m="metal", caps="nn")
    elif race == "tuskling":
        # a bristly mane down the back of the neck and a tufted tail
        with at(B.headM, "head"):
            for i in range(11):
                t = i / 10; z = 0.165 - 0.35 * t; y = 0.10 + 0.085 * sin(min(1, t * 1.6) * pi / 2) + 0.012 * t
                for s in ((0,) if i % 2 else (-1, 1)):
                    lock([(s * 0.02, y - 0.02, z), (s * 0.026, y + 0.04, z + 0.035), (s * 0.022, y + 0.085, z + 0.028), (s * 0.014, y + 0.115, z - 0.004)], 0.03, "#4a3428", "#241813", flat=0.8, up=(0, 1, 0.4))
        ty = prof_at(B, 0.88)[1] + prof_at(B, 0.88)[2]
        bone(B, "sp_tail", (0, ty, 0.88), "hips")
        pipe([(0, ty - 0.03, 0.9), (0.02, ty + 0.07, 0.87), (0.04, ty + 0.13, 0.80), (0.02, ty + 0.16, 0.71), (-0.01, ty + 0.17, 0.66)], [0.024, 0.019, 0.015, 0.012, 0.010], sk, seg=6, m=sm,
             w=[{"hips": 1.0}, {"sp_tail": 1.0}, {"sp_tail": 1.0}, {"sp_tail": 1.0}, {"sp_tail": 1.0}])
        for a in range(5):
            x, y = cos(a * 1.257) * 0.02, sin(a * 1.257) * 0.02
            lock([(-0.01 + x * 0.4, ty + 0.17 + y * 0.4, 0.68), (-0.01 + x, ty + 0.17 + y, 0.64), (-0.01 + x * 0.4, ty + 0.175 + y * 0.5, 0.56)], 0.02, "#4a3428", "#241813", w="sp_tail", up=(x * 10, y * 10, 0.1), flat=0.9)
    elif race == "glimmerfae":
        # two pairs of veined wings (wing_L / wing_R: chars.js flutters them)
        zy = prof_at(B, 1.3)[1] + prof_at(B, 1.3)[2]
        for s, n in ((1, "L"), (-1, "R")):
            bone(B, "wing_" + n, (s * 0.04, zy, 1.32), "chest")
            with at(T((s * 0.04, zy, 1.32), (0, 0, -s * 34)), "wing_" + n):
                fae_wing(s, 0.60, 0.21, 34, 0.0, "#aee0ff", "#e6c8ff", 1)
                fae_wing(s, 0.42, 0.15, -30, 0.012, "#e6c8ff", "#a9f0ea", 2)


def fae_wing(s, ln, wd, deg, y, c0, c1, seed):
    """One dragonfly wing: a scalloped membrane that fades to its tip, a stout leading vein and branching veins."""
    a = radians(deg); ca, sa = cos(a), sin(a)
    P = lambda t, k: (s * (ca * t * ln - sa * k * wd * 0.5), y + 0.012 * sin(t * 5), sa * t * ln + ca * k * wd * 0.5)
    N = 9
    hw = lambda t: (sin(pi * min(1, t * 1.02) ** 0.75) ** 0.62) * (1 + 0.10 * sin(t * 21 + seed)) + 0.05
    rows = []
    for i in range(N + 1):
        t = i / N; cc = mixc(c0, c1, t)
        rows.append([L.G.vert(P(t, k * hw(t)), tone(cc, 1.0 if k else 1.25)) for k in (0.75, 0.05, -1.05)])
    for r0, r1 in zip(rows, rows[1:]):
        for j in range(2):
            L.G.face((r0[j], r0[j + 1], r1[j + 1], r1[j]), "wing")
    vein = lambda pts, r: pipe(pts, r, "#f2ecff", seg=4, m="wing")
    vein([P(t / 6, 0.75 * hw(t / 6)) for t in range(7)], [0.013, 0.012, 0.010, 0.009, 0.007, 0.005, 0.003])
    for t0, t1, k in ((0.02, 0.92, 0.12), (0.12, 0.66, -0.98), (0.4, 0.88, -0.82)):
        vein([P(t0, 0.05), P((t0 + t1) / 2, k * hw((t0 + t1) / 2) * 0.62), P(t1, k * hw(t1))], [0.007, 0.005, 0.0025])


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
            if g.n[i] is not None and z0 < v.z < z1:
                n = Vector((g.n[i].x, g.n[i].y, g.n[i].z / k)); g.n[i] = n.normalized()
            v.z = f(v.z)
    for b, (p, par) in list(B.J.items()):
        B.J[b] = ((p[0], p[1], f(p[2])), par)


# ------------------------------------------------------------------ faces, hair, hats (head frame)
def face(B, brow=0.0, brow_c="hair_brown", nose=1.0, mouth=None, eyes="dot", blush=False, ears=True, iris="#6a4424", jaw=None, cheek=1.0, chin=1.0, nose_w=1.0,
         stubble=0.0, freckles=0.0, lip=1.0, lips=None, gaunt=0.0, open_=1.0, heavy=1.0, lash=None, tris=980, lips_c=None):
    """The head: a sculpted skull with the race's anatomy, painted, with lidded eyes and combed brows.
    brow: degrees, negative = stern. open_: how open the eyes are."""
    sk, sm, race = B.o.skin, B.o.skin_m, B.o.race
    mouth = mouth or "line"
    tilt = -brow / 18.0 if brow < 0 else -brow / 40.0                       # stern brows slant the lids too
    jw = B.o.jaw if jaw is None else jaw
    box = ((-0.25, -0.30, -0.23), (0.25, 0.23, 0.23))
    dens = lambda P: np.clip(0.18 + 0.75 * F.smooth(-0.02, -0.12, P[:, 1]) + 0.35 * F.smooth(0.15, 0.165, np.abs(P[:, 0])), 0, 1)
    with at(B.headM, "head"):
        if eyes == "void":
            f = F.soft(0.06, F.SE((0, 0.016, 0.04), (0.156, 0.166, 0.158)), F.SE((0, -0.045, -0.055), (0.122, 0.108, 0.116)))
            clay(f, *box, F.dye(sk, seed=2), m=sm, h=0.01, tris=300)
            for s in (1, -1):
                ell((s * 0.07, -0.146, 0.005), (0.05, 0.03, 0.036), "glow", m="glow", seg=10, rings=6, rot=(0, -s * 16, 0))
            return
        if race == "mosskin":
            return moss_face(B, brow, mouth, tilt)
        if race == "brassborn":
            return brass_face(B, brow, mouth)
        if race == "tuskling":
            return tusk_face(B, brow, brow_c, mouth, tilt, iris, dens, box, open_)
        fae = race == "glimmerfae"
        f = F.human_head(jaw=jw * (0.86 if fae else 1), cheek=cheek * (1.05 if fae else 1), nose=nose, nose_w=nose_w, brow=0.55 if fae else heavy, chin=chin * (0.8 if fae else 1), mouth=mouth, ears=ears, fae=fae, lip=lip, gaunt=gaunt)
        lc = lips or ((0.80, 0.50, 0.46) if not fae else (0.92, 0.52, 0.78))
        clay(f, *box, F.human_paint(sk, mouth, 0.95 if (blush or fae) else 0.55, stubble if not fae else 0, lips=lc, fae=fae, freckles=0.8 if fae else freckles), m=sm, h=0.0062, tris=tris, dens=dens)
        if mouth in ("grin", "open"):
            ell((0, -0.142, -0.0925), (0.032, 0.016, 0.0075), "#f4efe2", m="gloss", seg=8, rings=4)
            if mouth == "open":
                ell((0, -0.136, -0.115), (0.022, 0.016, 0.008), "#c25a5c", m="gloss", seg=8, rings=4)
        ek = 1.24 if fae else 1.0
        for s in (1, -1):
            y = F.surf_y(f, f.ew, f.ez)
            F.eye(f.ew, f.ez, y + 0.0145, s, rx=0.0370 * ek, rz=0.0318 * ek, iris="#7a48e0" if fae else iris, tilt=tilt, open_=open_, lid=tone(sk, 0.9), lash="#3a1c4a" if fae else (lash or "#2a1a14"), skm=sm, iris_k=1.32 if fae else 1.08)
            if brow is not None:
                F.brow_tuft(f, s, brow_c if not fae else mixc(brow_c, "#8a5ac0", 0.5), tilt=max(-0.35, -brow / 9.0) if brow > 0 else min(1.15, -brow / 9.0), thick=0.7 if fae else 1.0 * heavy, z=0.06 + (0.012 if fae else 0) - min(0, brow) * 0.0 - (0.004 if brow < -9 else 0))
            if fae:         # long leaf-shaped ears, and feelers with a glowing tip
                base = Vector((s * 0.146, 0.018, -0.006)); tip = Vector((s * 0.335, 0.075, 0.112)); d = tip - base
                up_ = Vector((-s * 0.42, 0.1, 0.9)).normalized()

                def earf(u, v, base=base, d=d, s=s, up_=up_):
                    k = (sin(pi * min(1, v ** 0.62)) * 0.044 + 0.012 * (1 - v)) * (u * 2 - 1)
                    p = base + d * v + up_ * k * (1 if s > 0 else 1) + Vector((0, 0.022 * (1 - (u * 2 - 1) ** 2) * (1 - v), -0.018 * sin(v * 2.4)))
                    return tuple(p)
                patch(earf, 4, 6, lambda u, v: mixc(tone(sk, 1.0), "#f08ad0", (0.55 * (1 - abs(u * 2 - 1)) + 0.5 * v ** 2)), thick=0.009, m=sm, inner=tone(sk, 0.86))
                pipe([(s * 0.045, -0.125, 0.14), (s * 0.06, -0.175, 0.215), (s * 0.095, -0.2, 0.285), (s * 0.135, -0.185, 0.325)], [0.0075, 0.006, 0.005, 0.004], tone(sk, 0.8), seg=5, m=sm)
                ell((s * 0.142, -0.18, 0.334), 0.021, "glow_b", m="glow_b", seg=8, rings=5)
        B.headf = f


def moss_face(B, brow, mouth, tilt):
    """Mosskin: a stout mushroom stem of a face, wide mouth, button nose, big wet eyes, a beard of moss."""
    sk = B.o.skin
    stem = F.lathe([(-0.19, 0.115, 0.11, 0.0), (-0.15, 0.150, 0.140, -0.004), (-0.08, 0.166, 0.158, -0.008), (0.0, 0.158, 0.156, -0.004), (0.08, 0.140, 0.142, 0.0), (0.17, 0.12, 0.12, 0.0)], n=2.2)
    f = F.soft(0.05, stem, F.sym(F.SE((0.088, -0.105, -0.05), (0.045, 0.04, 0.04))), F.SE((0, -0.115, -0.115), (0.07, 0.05, 0.035)))
    f = F.soft(0.025, f, F.SE((0, -0.172, -0.038), (0.022, 0.02, 0.017)), F.sym(F.cone((0.045, -0.148, 0.058), (0.108, -0.115, 0.055), 0.018, 0.015)))
    f = F.cut(0.025, f, F.sym(F.SE((0.074, -0.178, 0.004), (0.04, 0.03, 0.04))))
    wide = 0.062
    f = F.cut(0.010, f, F.chain([(-wide, -0.142, -0.083 + (0.006 if mouth == "smile" else 0)), (0, -0.172, -0.096), (wide, -0.142, -0.083 + (0.006 if mouth == "smile" else 0))], [0.005, 0.0075 if mouth not in ("open", "grin") else 0.02, 0.005], 0.004))
    sc = F.C(sk)

    def paint(P, N):
        ax = np.abs(P[:, 0]); z = P[:, 2]; fr = F.smooth(-0.04, -0.11, P[:, 1])
        c = np.tile(sc, (len(P), 1)) * (1 + 0.16 * (fbm(P, 13, 4, 2) - 0.5))[:, None]
        c = F.mixp(c, np.tile(F.C("#efe6c4"), (len(P), 1)), F.bell(z, -0.04, 0.07) * fr * F.smooth(0.12, 0.04, ax) * 0.55)          # paler round the muzzle
        c = F.mixp(c, np.tile(F.C("#e09a7a"), (len(P), 1)), np.exp(-(((ax - 0.1) / 0.03) ** 2 + ((z + 0.045) / 0.025) ** 2)) * fr * 0.55)
        eye_ = np.exp(-(((ax - 0.074) / 0.05) ** 2 + ((z - 0.004) / 0.05) ** 2)) * fr
        c = c * (1 - 0.32 * eye_)[:, None]
        m_ = np.exp(-(((ax) / 0.066) ** 4 + ((z + 0.092) / 0.010) ** 2)) * fr
        c = F.mixp(c, np.tile(F.C("#4a3a2a"), (len(P), 1)), m_ * 0.85)
        lich = np.clip((fbm(P, 15, 77, 2) - 0.54) * 9, 0, 1) * F.smooth(-0.02, 0.06, P[:, 1])
        return F.mixp(c, np.tile(F.C("#7fa858"), (len(P), 1)), lich * 0.7)
    clay(f, (-0.22, -0.24, -0.23), (0.22, 0.2, 0.2), paint, m="skin", h=0.0068, tris=860, dens=lambda P: np.clip(0.2 + 0.8 * F.smooth(-0.02, -0.11, P[:, 1]), 0, 1))
    for s in (1, -1):
        F.eye(0.074, 0.004, F.surf_y(f, 0.074, 0.004) + 0.013, s, rx=0.035, rz=0.036, iris="#7a5a1e", tilt=tilt * 0.8, lid=tone(sk, 0.85), lash="#2c2a16", iris_k=1.45)
        if brow is not None:                      # brows of moss
            F.brow_tuft(f, s, "#6f9a3e", x0=0.03, x1=0.118, z=0.062, tilt=-brow / 9.0, thick=1.25)
        for i in range(5):                        # and a moss beard along the jaw
            a = radians(28 + i * 26); x = s * 0.15 * sin(a); y = -0.138 * cos(a) - 0.004; z = -0.125 - 0.022 * cos(a)
            lock([(x * 0.94, y * 0.94, z + 0.03), (x * 1.05, y * 1.06, z), (x * 1.04, y * 1.08, z - 0.034), (x * 0.96, y * 1.0, z - 0.07 + 0.012 * (i % 2))], 0.034, "#86b04a", "#4f7a2c", up=(x, y, 0.02), flat=0.7)
    B.headf = f


def brass_face(B, brow, mouth):
    """Brassborn: a riveted diving-bell of a head, lit lens eyes behind shutters, a hinged jaw with a grille."""
    sk = B.o.skin
    d, mid, dk = "#5f4318", "#a87f36", "#8a6a2c"
    f = F.soft(0.03, F.SE((0, 0.012, 0.035), (0.164, 0.170, 0.158)), F.box_((0, -0.01, -0.05), (0.145, 0.145, 0.09), 0.055))
    f = F.soft(0.02, f, F.sym(F.cone((0.02, -0.158, 0.066), (0.105, -0.118, 0.07), 0.02, 0.018)), F.SE((0, -0.162, -0.02), (0.02, 0.022, 0.035)))
    seam = lambda P: -0.006 * np.exp(-(P[:, 0] / 0.006) ** 2) * (P[:, 2] > 0.075) - 0.006 * F.bell(P[:, 2], -0.062, 0.006) + 0.004 * F.bell(P[:, 2], 0.088, 0.012) - 0.004 * np.clip((noise(P, 10, 33) - 0.7) * 5, 0, 1)
    f = F.bump(f, seam)
    f = F.cut(0.01, f, F.sym(F.SE((0.068, -0.18, 0.012), (0.044, 0.045, 0.044))))
    sc = F.C(sk)

    def paint(P, N):
        c = np.tile(sc, (len(P), 1)) * (1 + 0.3 * (fbm(P, 12, 14, 2) - 0.5))[:, None]
        pat = np.clip((fbm(P, 9, 15, 3) - 0.55) * 7, 0, 1) * F.smooth(0.05, -0.12, P[:, 2] - 0.02)
        c = F.mixp(c, np.tile(F.C("#5f9a86"), (len(P), 1)), pat * 0.45)                                    # verdigris in the low spots
        c = c * (1 - 0.5 * F.bell(P[:, 2], -0.062, 0.008))[:, None]
        ax = np.abs(P[:, 0]); soc = np.exp(-(((ax - 0.068) / 0.044) ** 4 + ((P[:, 2] - 0.012) / 0.044) ** 4)) * (P[:, 1] < -0.09)
        return c * (1 - 0.75 * soc)[:, None]
    clay(f, (-0.22, -0.24, -0.2), (0.22, 0.22, 0.22), paint, m="metal", h=0.0068, tris=860, dens=lambda P: np.clip(0.3 + 0.7 * F.smooth(-0.02, -0.11, P[:, 1]), 0, 1))
    for s in (1, -1):
        with at(T((s * 0.068, -0.142, 0.012), (90, 0, s * 12))):          # the lens: a bezel, glass, the lit filament
            loft([R(-0.015, 0.05, c=d), R(0.006, 0.05, c=mid), R(0.013, 0.046, c="#e2b85a"), R(0.013, 0.037, c=d), R(0.002, 0.036, c=d)], seg=12, m="metal", caps="nn")
            ell((0, 0, 0.004), (0.036, 0.036, 0.011), "#ffd878", c2="#e08a20", m="glow_w", seg=10, rings=3)
            ell((0.0, 0.0, 0.0135), (0.0135, 0.0135, 0.004), "#3a1c08", m="gloss", seg=8, rings=4)
            ell((0.012, 0.014, 0.0135), (0.007, 0.007, 0.003), "#ffffff", m="gloss", seg=6, rings=3)
            if brow is not None:                                          # the shutter is its eyebrow
                tl = radians(-brow * 1.3) * s

                def sh(u, v, tl=tl):
                    a = pi * (0.02 + 0.96 * u) ; r = 0.051 * (1 - v) + 0.051 * v
                    x, y = 0.05 * cos(a), 0.05 * sin(a) * (1 - v) + (0.018 + 0.02 * 0) * v
                    x, y = (0.05 * cos(a), 0.018 + (0.05 * sin(a) - 0.018 if 0.05 * sin(a) > 0.018 else 0.0) * (1 - v))
                    return (x * cos(tl) - y * sin(tl), x * sin(tl) + y * cos(tl), 0.014 + 0.010 * (1 - (x / 0.05) ** 2))
                patch(sh, 8, 1, lambda u, v: dk if v < 0.5 else d, thick=0.005, m="metal")
        with at(T((s * 0.152, 0.012, -0.012), (0, s * 90, 0))):           # bolts for ears
            loft([R(-0.02, 0.046, c=d), R(0.012, 0.046, c=mid), R(0.016, 0.04, c="#e2b85a")], seg=6, m="metal", caps="ff")
            loft([R(0.012, 0.024, c=d), R(0.036, 0.022, c=mid)], seg=8, m="metal", caps="fr", dome=0.4)
    for i in range(5):                                                    # rivets along the brow band
        a = radians(-72 + i * 36)
        ell((sin(a) * 0.163, 0.012 - cos(a) * 0.172, 0.09), (0.010, 0.010, 0.010), "#e2b85a", m="metal", seg=5, rings=3)
    up_ = 0.014 if mouth == "smile" else 0.0                              # the jaw plate: hinged, with a grille for a mouth
    patch(lambda u, v: ((u * 2 - 1) * (0.088 - 0.016 * (1 - v)), -0.150 - 0.016 * cos((u * 2 - 1) * 1.3) + 0.022 * (1 - v), -0.150 + 0.072 * v + up_ * (u * 2 - 1) ** 2), 8, 3,
          lambda u, v: "#c99a40" if 0.1 < v < 0.9 else "#e6bc60", thick=0.012, m="metal", crown=0.004)
    for i in range(6):
        u = (i + 0.5) / 6 * 2 - 1
        pipe([(u * 0.058, -0.171 - 0.012 * cos(u * 1.1), -0.128 + up_ * u * u), (u * 0.06, -0.181 - 0.010 * cos(u * 1.1), -0.098 + up_ * u * u)], 0.0052, "#2c1e0c", seg=5, m="gloss")
    B.headf = f


def tusk_face(B, brow, brow_c, mouth, tilt, iris, dens, box, open_):
    """Tuskling: a boar's long snout and tusks, a heavy brow over small bright eyes, ragged ears."""
    sk, sm = B.o.skin, B.o.skin_m
    f = F.soft(0.06, F.SE((0, 0.016, 0.035), (0.158, 0.166, 0.15)), F.SE((0, -0.04, -0.06), (0.135, 0.108, 0.108)))
    f = F.soft(0.04, f, F.sym(F.SE((0.09, -0.06, -0.1), (0.055, 0.07, 0.05))), F.SE((0, -0.115, -0.142), (0.062, 0.06, 0.034)))
    f = F.soft(0.035, f, F.cone((0, -0.12, 0.012), (0, -0.215, -0.045), 0.056, 0.054, (1.12, 1, 0.92)))
    f = F.soft(0.02, f, F.sym(F.cone((0.018, -0.158, 0.062), (0.108, -0.118, 0.064), 0.026, 0.022)), F.SE((0, -0.258, -0.042), (0.058, 0.020, 0.046)))
    f = F.cut(0.010, f, F.sym(F.SE((0.024, -0.284, -0.040), (0.0125, 0.02, 0.017), (0, 18, 0))))
    f = F.cut(0.022, f, F.sym(F.SE((0.078, -0.176, 0.016), (0.034, 0.028, 0.026))))
    f = F.cut(0.010, f, F.chain([(-0.074, -0.142, -0.098), (0, -0.225, -0.110), (0.074, -0.142, -0.098)], [0.005, 0.006, 0.005], 0.004))
    f = F.bump(f, lambda P: 0.0045 * F.ridge(P[:, 1] * 210) * F.bell(P[:, 1], -0.185, 0.035) * (P[:, 2] > -0.02))      # wrinkles over the snout
    sc = F.C(sk)

    def paint(P, N):
        ax = np.abs(P[:, 0]); y, z = P[:, 1], P[:, 2]
        c = np.tile(sc, (len(P), 1)) * (1 + 0.2 * (fbm(P, 15, 4, 2) - 0.5))[:, None]
        c = F.mixp(c, np.tile(F.C("#e8a898"), (len(P), 1)), F.smooth(-0.2, -0.262, y) * 0.9)
        c = F.mixp(c, np.tile(sc * 0.55, (len(P), 1)), F.smooth(0.075, 0.16, z) * 0.6 + F.smooth(0.0, 0.1, y) * 0.3)
        nos = np.exp(-(((ax - 0.024) / 0.013) ** 2 + ((z + 0.04) / 0.017) ** 2)) * (y < -0.25)
        c = c * (1 - 0.85 * nos)[:, None]
        eye_ = np.exp(-(((ax - 0.076) / 0.045) ** 2 + ((z - 0.016) / 0.034) ** 2)) * (y < -0.07)
        c = c * (1 - 0.42 * eye_)[:, None]
        mo = F.bell(z, -0.102 - 0.05 * np.clip(-y - 0.2, 0, 1), 0.010) * (y < -0.12)
        return c * (1 - 0.5 * mo)[:, None]
    clay(f, (-0.25, -0.31, -0.23), (0.25, 0.23, 0.23), paint, m=sm, h=0.0068, tris=980, dens=dens)
    for s in (1, -1):
        F.eye(0.077, 0.016, F.surf_y(f, 0.077, 0.016) + 0.013, s, rx=0.029, rz=0.023, iris="#c8701e", tilt=tilt + 0.25, open_=open_, lid=tone(sk, 0.82), lash="#241410", skm=sm, iris_k=0.95)
        if brow is not None:
            F.brow_tuft(f, s, brow_c if brow_c != "hair_brown" else "#4a3428", x0=0.026, x1=0.118, z=0.074, tilt=-brow / 9.0, thick=1.45)
        pipe([(s * 0.062, -0.19, -0.114), (s * 0.084, -0.226, -0.106), (s * 0.104, -0.250, -0.062), (s * 0.104, -0.250, -0.012), (s * 0.092, -0.240, 0.026)], [0.021, 0.022, 0.018, 0.0115, 0.0025],
             ["#c9a878", "#e2cfa6", "#f2e6c8", "#fbf4e2", "#fffaf0"], seg=8, m="gloss")
        # ragged leaf ears, out and up, with a notch in the left one
        base = Vector((s * 0.128, 0.03, 0.085)); d = Vector((s * 0.155, 0.02, 0.10)); side = Vector((-s * 0.5, 0.35, 0.72)).normalized()
        if B.o.low_ears:                          # under a brim they lie out to the side and droop
            base = Vector((s * 0.140, 0.03, 0.030)); d = Vector((s * 0.165, 0.03, -0.045)); side = Vector((s * 0.15, 0.45, 0.80)).normalized()

        def earf(u, v, base=base, d=d, side=side, s=s):
            nk = 0.7 if (s > 0 and 0.45 < v < 0.62 and u > 0.7) else 1.0
            k = (sin(pi * min(1, (v * 0.94 + 0.06) ** 0.8)) * 0.058 + 0.03 * (1 - v) ** 2) * (u * 2 - 1) * nk
            return tuple(base + d * v + side * k + Vector((0, 0.05 * (1 - (u * 2 - 1) ** 2) * (1 - v * 0.6), -0.05 * v * v)))
        patch(earf, 5, 5, lambda u, v: mixc(tone(sk, 0.95), "#d98a7c", 0.75 * (1 - abs(u * 2 - 1)) * (1 - v * 0.5)), thick=0.012, m=sm, inner=tone(sk, 0.62))
    B.headf = f


def _hairc(B, c):
    """Hair colour for the race: brassborn hair is cast copper, fae hair is pastel."""
    if B.o.race == "brassborn":
        return "#c06c3a"
    if B.o.race == "glimmerfae":
        return mixc(mixc(c, "#c8a0f0", 0.45), "#f2e6ff", 0.3)
    return c


def hair(B, style="short", c="hair_brown", hat=False):
    """Hair in combed locks. The low base stays under helmets and hats; what stands up goes in the "hat" part.
    hat=True: the class wears a hat, so nothing may rise above the crown."""
    if B.o.race == "mosskin":          # the cap is its hair
        return
    c = _hairc(B, c)
    hm = "brass" if B.o.race == "brassborn" else "hair"
    cd = tone(c, 0.6)
    LK = lambda pts, r, **k: lock(pts, r, c, k.pop("c2", cd), m=hm, **k)
    with at(B.headM, "head"):
        if style == "bald":
            return
        if style == "slick":
            h = lambda P: 0.0045 * ((np.abs(np.cos(P[:, 0] * 95 + 2 * noise(P, 6, 3))) ** 0.7) * 2 - 1.2) * F.smooth(-0.2, 0.0, P[:, 1])
            F.hair_mesh(F.scalp(0.021, 0.083, -0.002, -0.10), h, c, tris=480, m="gloss" if hm == "hair" else hm, amp=0.006)
            with part("hat"):         # the quiff, combed back
                q = F.soft(0.02, F.cone((-0.05, -0.135, 0.115), (0.06, -0.12, 0.13), 0.03, 0.034), F.SE((0.0, -0.06, 0.155), (0.10, 0.10, 0.05)))
                F.hair_mesh(q, lambda P: 0.005 * ((np.abs(np.cos(P[:, 0] * 95)) ** 0.7) * 2 - 1.2), c, tris=300, m="gloss" if hm == "hair" else hm, amp=0.006)
            return
        long_ = style in ("bob", "long")
        base = F.scalp(0.027, 0.088 if not hat else 0.094, 0.002 if not hat else 0.012, {"bob": -0.12, "long": -0.14}.get(style, -0.105))
        if style in ("bun", "pony"):
            h = lambda P: 0.0055 * ((np.abs(np.cos(np.arctan2(P[:, 0], P[:, 2] - 0.02) * 9 + 2 * noise(P, 8, 4))) ** 0.7) * 2 - 1.2)
        else:
            h = F.strands(11, 0.0075)
        if long_:
            z0 = -0.115 if style == "bob" else -0.23
            sides = F.sym(F.cone((0.138, 0.0, 0.03), (0.150, 0.01, z0 + 0.05), 0.045, 0.036, (1, 1.5, 1)))
            back = F.box_((0, 0.10, (0.04 + z0) / 2), (0.135, 0.062, (0.10 - z0) / 2), 0.05)
            base = F.soft(0.04, base, sides, back)
        F.hair_mesh(base, h, c, tris=700 if long_ else 420 if hat else 520, m=hm)
        # loose locks at the hairline: sideburns, nape and (without a hat) a swept fringe
        for s in (1, -1):
            if not long_:
                LK([(s * 0.150, -0.045, 0.045), (s * 0.160, -0.05, 0.0), (s * 0.156, -0.056, -0.05)], 0.017, up=(s, 0, 0))
            for i in range(4 if style not in ("bun", "pony") else 2):
                x = s * (0.03 + 0.035 * i); y = 0.165 - 0.012 * i * i * 0.6
                if not long_:
                    LK([(x, y, -0.03), (x * 1.04, y + 0.014, -0.08), (x * 1.1, y + 0.006, -0.128 + 0.008 * i)], 0.026, up=(x * 3, 1, 0))
                else:
                    zt = z0 - 0.004 * (i % 2)
                    LK([(x * 1.25, y - 0.01, z0 + 0.09), (x * 1.3, y + 0.0, z0 + 0.03), (x * 1.18, y - 0.016, zt - 0.03)], 0.034, up=(x * 3, 1, 0))
            if long_:
                LK([(s * 0.135, -0.075, 0.10), (s * 0.166, -0.080, 0.03), (s * 0.170, -0.072, -0.05), (s * 0.150, -0.080, z0 + 0.015)], 0.030, up=(s, -0.5, 0))
        fr = {"short": 0.10, "curly": 0.10, "spiky": 0.1}.get(style)
        if fr and not hat:
            pass
        with part("hat"):               # everything that would poke through a helmet
            if style in ("bun", "pony", "bob", "long") and not hat:        # a parted fringe
                for s, x0, n in ((1, -0.02, 5), (-1, -0.03, 4)):
                    for i in range(n):
                        t = i / n; x = x0 + s * (0.018 + 0.028 * i)
                        LK([(x0 + s * 0.012 * i, -0.105, 0.168 - 0.004 * i), (x + s * 0.02, -0.155 + 0.02 * t, 0.142 - 0.012 * i), (x + s * 0.05, -0.150 + 0.045 * t, 0.088 - 0.012 * i)], 0.030, up=(0, -1, 0.7))
            if style == "bun":
                g = lambda P: 0.007 * ((np.abs(np.cos(np.arctan2(P[:, 0], P[:, 1] - 0.10) * 3.5 + (P[:, 2] - 0.2) * 34)) ** 0.7) * 2 - 1.2)
                F.hair_mesh(F.SE((0, 0.10, 0.215), (0.080, 0.080, 0.062)), g, tone(c, 1.06), tris=360, m=hm, tip=1)
                torus(0.058, 0.014, cd, (0, 0.092, 0.168), rot=(8, 0, 0), seg=12, tseg=5, m=hm)
            if style == "short" and not hat:                               # a tousled top swept to one side
                for i, (x, y, z, dx, dy, dz, r) in enumerate(((-0.10, -0.07, 0.145, 0.06, -0.085, 0.012, 0.036), (-0.055, -0.09, 0.165, 0.07, -0.085, 0.02, 0.04), (0.0, -0.095, 0.172, 0.075, -0.078, 0.014, 0.042), (0.05, -0.08, 0.166, 0.075, -0.06, -0.004, 0.038),
                                                              (-0.07, -0.02, 0.182, 0.085, -0.055, 0.032, 0.042), (0.0, -0.02, 0.196, 0.085, -0.05, 0.022, 0.044), (0.06, 0.0, 0.18, 0.08, -0.03, -0.01, 0.04), (-0.09, 0.04, 0.17, 0.05, 0.02, 0.034, 0.04), (0.0, 0.06, 0.19, 0.055, 0.045, 0.016, 0.044), (0.07, 0.08, 0.155, 0.055, 0.045, -0.01, 0.04))):
                    LK([(x - dx * 0.35, y - dy * 0.5, z - 0.02), (x, y, z + 0.018), (x + dx * 0.6, y + dy * 0.6, z + dz + 0.014), (x + dx, y + dy, z + dz - 0.02)], r, up=(0, -0.2, 1))
            if style == "spiky":
                for i, (a, r_, h_, k) in enumerate(((0, 0.0, 0.11, 1.0), (180, 0.075, 0.10, 1.0), (120, 0.09, 0.095, 0.95), (240, 0.09, 0.095, 0.95), (60, 0.085, 0.09, 0.95), (300, 0.085, 0.09, 0.95), (0, 0.09, 0.085, 0.9), (150, 0.13, 0.08, 0.8), (210, 0.13, 0.08, 0.8), (90, 0.14, 0.07, 0.8), (270, 0.14, 0.07, 0.8), (30, 0.135, 0.07, 0.8), (330, 0.135, 0.07, 0.8))):
                    x, y = sin(radians(a)) * r_, cos(radians(a)) * r_ + 0.01; z = 0.036 + 0.165 * (max(0, 1 - (r_ / 0.18) ** 2)) ** 0.5
                    LK([(x * 0.9, y * 0.9, z - 0.03), (x * 1.1, y * 1.1 - 0.01, z + h_ * 0.4), (x * 1.32, y * 1.3 - 0.03, z + h_)], 0.052 * k, up=(x + 0.001, y, 0.0) if r_ else (0, -1, 0), c2=tone(c, 1.25))
            if style == "curly" and not hat:
                for i in range(18):
                    a = i * 2.4; r_ = 0.155 * (i / 18) ** 0.5; x, y = cos(a) * r_, sin(a) * r_ + 0.01; z = 0.04 + 0.155 * (max(0, 1 - (r_ / 0.17) ** 2)) ** 0.5
                    curl(c, (x, y, z), 0.044, i, hm)
        if style == "curly":
            for i in range(14):                                            # curls all round, under the hat brim too
                a = radians(-128 + 256 * i / 13) + pi / 2; z = 0.05 - 0.075 * (i % 2) - 0.02 * abs(cos(a))
                curl(c, (cos(a) * 0.168, sin(a) * 0.168 + 0.012, z), 0.045, i, hm)
    if style == "pony":                 # the tail swings on its own bone
        bone(B, "sp_hair", (0, 0.19 * B.o.head, head_z(B) + 0.06 * B.o.head), "head")
        with at(B.headM, "sp_hair"):
            torus(0.034, 0.014, "red", (0, 0.192, 0.062), rot=(70, 0, 0), seg=10, tseg=5, w="head")
            tail = F.soft(0.03, F.chain([(0, 0.185, 0.066), (0, 0.24, 0.05), (0, 0.258, -0.03), (0, 0.235, -0.13), (0.01, 0.22, -0.20)], [0.026, 0.044, 0.05, 0.038, 0.008], 0.02))
            F.hair_mesh(tail, lambda P: 0.006 * ((np.abs(np.cos(P[:, 0] * 80 + 2 * np.sin(P[:, 2] * 14))) ** 0.7) * 2 - 1.2), c, tris=300, lo=(-0.1, 0.13, -0.24), hi=(0.1, 0.34, 0.13), m=hm, tip=0.8)


def curl(c, p, r, i, m="hair"):
    """A tight curl: a lumpy little ball with a twist in it."""
    a = i * 1.7
    with at(T(p, (i * 53 % 360, i * 91 % 360, i * 37 % 360))):
        pts = [(r * 0.55 * cos(t * 2.1 + a), r * 0.55 * sin(t * 2.1 + a), r * (t * 0.42 - 0.62)) for t in range(4)]
        pipe(pts, [r * 0.42, r * 0.6, r * 0.58, r * 0.3], [tone(c, 0.8), tone(c, 1.1 + 0.12 * (i % 3 - 1)), tone(c, 1.0), tone(c, 0.8)], seg=5, m=m)


def beard(B, c="hair_brown", stache=True, chin=True, big=1.0, style="curl"):
    if B.o.race == "mosskin":
        return
    c = _hairc(B, c)
    hm = "brass" if B.o.race == "brassborn" else "hair"
    tusk, brass = B.o.race == "tuskling", B.o.race == "brassborn"
    with at(B.headM, "head"):
        if chin:
            f = F.soft(0.03, F.SE((0, -0.105, -0.155), (0.075 * big, 0.052, 0.062 * big)), F.sym(F.cone((0.128, -0.018, -0.03), (0.07, -0.085, -0.135), 0.024, 0.044 * big)))
            if not brass and not tusk:
                f = F.cut(0.014, f, F.SE((0, -0.185, -0.098), (0.040, 0.05, 0.017)))
            elif brass:
                f = F.cut(0.014, f, F.box_((0, -0.2, -0.105), (0.095, 0.07, 0.045), 0.02))
            h = lambda P: 0.007 * ((np.abs(np.cos(np.arctan2(P[:, 0], -P[:, 1] + 0.02) * 9 + 2.2 * noise(P, 9, 12) + P[:, 2] * 8)) ** 0.7) * 2 - 1.2)
            F.hair_mesh(f, h, c, tris=420, lo=(-0.2, -0.22, -0.28), hi=(0.2, 0.06, 0.05), m=hm, tip=0.8)
        if stache and not tusk and not brass:
            for s in (1, -1):
                k = big
                pts = [(s * 0.004, -0.196, -0.068), (s * 0.030 * k, -0.196, -0.078), (s * 0.062 * k, -0.176, -0.092 - 0.004 * k), (s * 0.090 * k, -0.150, -0.088), (s * 0.106 * k, -0.140, -0.066)] if style == "curl" else \
                      [(s * 0.004, -0.194, -0.068), (s * 0.030 * k, -0.192, -0.080), (s * 0.055 * k, -0.176, -0.102), (s * 0.066 * k, -0.160, -0.136)]
                g = F.chain(pts, [0.013 * k, 0.0185 * k, 0.0145 * k, 0.008 * k, 0.003] if style == "curl" else [0.013 * k, 0.018 * k, 0.014 * k, 0.004], 0.012)
                h = lambda P: 0.0032 * ((np.abs(np.cos((P[:, 2] + np.abs(P[:, 0]) * 0.35) * 240)) ** 0.7) * 2 - 1.2)
                F.hair_mesh(g, h, c, tris=130, lo=(-0.16, -0.24, -0.17), hi=(0.16, -0.1, -0.03), m=hm, tip=1.0, amp=0.0035, root=0.95)


def glasses(B, c="black", lens=None, square=False):
    if B.o.race == "brassborn":         # it has lenses already
        return
    ey = {"mosskin": 0.074, "tuskling": 0.077, "glimmerfae": 0.066}.get(B.o.race, 0.063)
    y = -0.186 if B.o.race != "tuskling" else -0.2
    c1 = tone(c, 1.5)
    mm = "metal" if c in ("gold_d", "gold", "steel") else "gloss"
    with at(B.headM, "head"):
        for s in (1, -1):
            rx, rz = (0.047, 0.035) if square else (0.043, 0.041)
            e = 0.5 if square else 1.0
            with at(T((s * ey, y, 0.008), (0, 0, s * 9))):
                pts = []
                for i in range(14):
                    a = 2 * pi * i / 14; ca, sa = cos(a), sin(a)
                    pts.append((rx * math.copysign(abs(ca) ** e, ca), 0, rz * math.copysign(abs(sa) ** e, sa)))
                pipe(pts, 0.0062 if square else 0.005, [c1 if p[2] > 0 else c for p in pts], seg=5, m=mm, closed=True)
                if lens:                                   # a bright streak of glare instead of a sheet of glass, so the eyes stay
                    L.prism([(-0.030, -0.018), (-0.021, -0.018), (0.004, 0.024), (-0.005, 0.024)], 0.002, lens, m="gloss")
            pipe([(s * (ey + rx * 0.98), y + 0.006, 0.016), (s * 0.160, -0.10, 0.02), (s * 0.172, 0.0, 0.016)], 0.005, c, seg=4, m=mm)
        pipe([(-(ey - rx), y, 0.016), (0, y - 0.005, 0.024), (ey - rx, y, 0.016)], 0.0055, c1, seg=4, m=mm)


def shades(B, c="black"):
    if B.o.race == "brassborn":
        with at(B.headM, "head"):      # a tinted visor bar over the lenses instead
            patch(lambda u, v: ((u * 2 - 1) * 0.14, -0.212 + 0.05 * (u * 2 - 1) ** 2, -0.012 + 0.058 * v), 8, 2, c, thick=0.012, m="gloss", crown=0.004)
        return
    y = -0.172 - (0.02 if B.o.race == "tuskling" else 0)
    with at(B.headM, "head"):          # wrap-round shades: one bevelled lens a side, a glint, a brow bar
        for s in (1, -1):
            def lens(u, v, s=s):
                a = (0.10 + 1.0 * (u if s > 0 else 1 - u))
                top_, bot = 0.040, -0.026 + 0.018 * max(0, a - 0.75)
                return (s * 0.162 * sin(a) * 1.0, y * 1.0 + 0.118 * (1 - cos(a)) - 0.004, bot + (top_ - bot) * v)
            patch(lens, 7, 3, lambda u, v: "#08080c" if v < 0.4 else "#1a1c28" if v < 0.8 else "#3c4258", thick=0.012, m="gloss", crown=0.005)
            pipe([(s * 0.150, -0.10, 0.03), (s * 0.166, -0.04, 0.026), (s * 0.170, 0.02, 0.016)], 0.008, c, seg=5, m="gloss")
        pipe([(-0.03, y - 0.004, 0.022), (0, y - 0.012, 0.027), (0.03, y - 0.004, 0.022)], 0.008, c, seg=5, m="gloss")


# Class hats live in the "hat" part: chars.js hides it when a helmet is equipped, and a mosskin (whose cap is
# its hat) is built without it.
def ballcap(B, c, brim=None, logo=None, back=False, up=16):
    bc = brim or tone(c, 0.8)
    dome = F.lathe([(0.048, 0.180, 0.190, 0.008), (0.09, 0.181, 0.191, 0.008), (0.14, 0.166, 0.176, 0.006), (0.18, 0.132, 0.142, 0.006), (0.205, 0.088, 0.096, 0.008), (0.222, 0.03, 0.034, 0.01)])

    def h(P):                                  # six panels with a pressed seam between them, a slouch at the back
        a = np.arctan2(P[:, 0], P[:, 1]); r_ = np.hypot(P[:, 0], P[:, 1])
        return -0.0055 * np.exp(-((np.abs(((a / (pi / 3)) % 1.0) - 0.5) - 0.5) / 0.07) ** 2) * F.smooth(0.02, 0.07, r_) + 0.008 * (fbm(P, 9, 81, 2) - 0.5) + 0.003 * F.ridge(P[:, 2] * 150) * F.bell(P[:, 2], 0.07, 0.025)
    with at(B.headM, "head"), at(T((0, 0, 0)) if back else T((0, 0.012, 0.026), (-13, 0, 0))), part("hat"):      # pushed back: the eyes must show from the camera
        clay(F.both(0.004, F.bump(dome, h), lambda P: 0.052 - P[:, 2]), (-0.21, -0.22, 0.03), (0.21, 0.22, 0.25), F.dye(c, h, 0.006, mott=0.12, seed=12, z0=0.05, z1=0.12, low=0.75), h=0.009, tris=520)
        sg = 1 if back else -1
        y0 = 0.150 if back else -0.148

        def bill(u, v):                        # a curved peak
            a = (u * 2 - 1); wx = 0.132 * (1 - 0.10 * v ** 2)
            ln = (0.135 if back else 0.112) * (1 - abs(a) ** 2.6 * 0.75)
            return (a * wx, y0 + 0.055 * (abs(a) ** 2) * -sg + sg * ln * v, 0.066 - 0.030 * a * a * (0.4 + 0.6 * v) - (0.022 if not back else 0.034) * v ** 1.6 + (0 if not back else 0.0))
        if back:
            patch(lambda u, v: bill(1 - u, v), 8, 4, lambda u, v: tone(bc, 1.15) if v > 0.9 else bc, thick=0.012, inner=tone(bc, 0.45))
        else:
            patch(lambda u, v: bill(1 - u, v), 8, 4, lambda u, v: tone(bc, 0.45), thick=0.010, inner=bc)
        ell((0, 0.01, 0.226), (0.017, 0.017, 0.009), bc, seg=8, rings=4)
        if logo:                               # an embroidered patch
            if back:
                return
            with at(T((0, -0.183, 0.125), (-26, 0, 0))):
                loft_disc((0, 0, 0), 0.040, 0.034, logo, tone(bc, 0.9))


def loft_disc(c, rx, rz, color, edge=None, t=0.008, m="cloth", seg=12, w=None, n=2.0):
    """A flat, bevelled disc / patch that faces -Y."""
    e = edge or tone(color, 0.7)
    with at(T(c, (90, 0, 0))):
        loft([R(-0.004, rx, rz, e, w=w), R(t * 0.55, rx, rz, e), R(t, rx * 0.9, rz * 0.9, e), R(t, rx * 0.84, rz * 0.84, color)], seg=seg, m=m, caps="ff", n=n)


def visor_hat(B, c="visor"):
    with at(B.headM, "head"), at(T((0, 0.010, 0.030), (-13, 0, 0))), part("hat"):
        loft([R(0.052, 0.166, 0.174, tone(c, 0.6), y=0.008), R(0.056, 0.180, 0.190, c, y=0.008), R(0.085, 0.183, 0.193, tone(c, 1.08), y=0.006), R(0.112, 0.178, 0.188, c, y=0.006), R(0.116, 0.162, 0.172, tone(c, 0.6), y=0.006)], seg=18, caps="ff")

        def bill(u, v):
            a = (1 - u) * 2 - 1; ln = 0.112 * (1 - abs(a) ** 2.4 * 0.7)
            return (a * 0.142 * (1 - 0.08 * v), -0.150 + 0.05 * a * a - ln * v, 0.080 - 0.034 * a * a * (0.4 + 0.6 * v) - 0.018 * v ** 1.6)
        patch(bill, 9, 4, tone(c, 0.5), thick=0.010, inner=c)
        with at(T((0, -0.186, 0.085), (-4, 0, 0))):
            loft_disc((0, 0, 0), 0.026, 0.020, "uniform", "white")


def brimhat(B, c, band=None, brim=0.3, cr=0.15, ch=0.14, z=0.085, squash=1.0, tilt=(0, 0, 0), top=0.92, brim_c=None, pinch=1.0, droop=0.0, m="cloth", band_t=None, curl_=0.03, straw=False, feather=None, plume=False):
    """A brimmed hat, felt or straw: a curled, uneven brim, a creased crown, a band. Callers put it in the "hat"
    part themselves (with part("hat"): brimhat(...))."""
    bc = brim_c or c
    with at(B.headM, "head"):
        with at(T((0, 0.01, z), tilt)):
            cw = max(cr, 0.166)
            wob = lambda a: 0.010 * sin(a * 3 + 0.7) + 0.006 * sin(a * 5 + 2)

            def br(u, v):
                a = 2 * pi * u; rx = cw * 0.96 + (brim - cw * 0.96) * v; ry = cw * 1.02 + (brim * squash - cw * 1.02) * v
                side = abs(cos(a)) ** 2.2
                return (rx * cos(a), ry * sin(a), 0.004 - droop * v * 2 + curl_ * v ** 2.2 * side * 1.6 - 0.014 * v * (1 - side) + wob(a) * v ** 1.5)
            wv = (lambda u, v: tone(bc, (1.12 if int(v * 5 + 0.5) % 2 else 0.86) * (1 + 0.05 * sin(u * 60)))) if straw else (lambda u, v: tone(bc, 1.18 if v > 0.95 else 0.88 + 0.1 * v))
            patch(br, 26, 5 if straw else 4, wv, thick=0.011, wrap=True, inner=tone(bc, 0.55), m=m)
            tk = top * pinch
            crown = F.lathe([(0.0, cw, cw * 1.06, 0), (0.05, cw * 0.985, cw * 1.05, 0), (ch * 0.72, cw * (0.35 + 0.6 * top) * (0.5 + 0.5 * pinch), cw * 1.02, 0.0), (ch, cw * tk * 0.86, cw * top * 0.96, 0.002), (ch + 0.022, cw * tk * 0.55, cw * top * 0.62, 0.002)], n=2.2)
            if pinch < 0.95 or not straw:      # the dent along the top and the two pinches at the front
                crown = F.cut(0.03, crown, F.SE((0, 0.01, ch + 0.034), (cw * 0.24, cw * 0.78, 0.034)), F.sym(F.SE((cw * 0.80, -cw * 0.88, ch * 0.92), (0.05, 0.06, 0.06))) if pinch < 0.95 else F.SE((0, 0, 9), 0.01))
            hh = (lambda P: 0.0035 * np.cos(P[:, 2] * 210)) if straw else (lambda P: 0.008 * (fbm(P, 8, 88, 2) - 0.5))
            clay(F.both(0.003, F.bump(crown, hh), lambda P: -0.004 - P[:, 2]), (-0.24, -0.25, -0.02), (0.24, 0.25, ch + 0.06), F.dye(c, hh if straw else None, 0.004, mott=0.16, seed=14, z0=0.0, z1=0.09, low=0.75), m=m, h=0.0095, tris=460)
            bd = band or tone(c, 0.6)
            with (trim(bool(band_t))):
                loft([R(0.008, cw * 0.99, cw * 1.05, tone(bd, 0.65)), R(0.012, cw + 0.009, cw * 1.06 + 0.009, bd), R(0.046, cw + 0.006, cw * 1.05 + 0.007, tone(bd, 1.1)), R(0.050, cw * 0.98, cw * 1.03, tone(bd, 0.65))], seg=20, caps="ff", n=2.1)
            if feather:
                with at(T((cw + 0.004, 0.02, 0.03), (9, 34, -62) if plume else (-24, 14, 0))):
                    feather_(feather, .32 if plume else .24, .06 if plume else .05)


def feather_(c, ln=0.3, wd=0.05):
    """A quill feather standing along +Z, curling back."""
    def f(u, v):
        k = (u * 2 - 1) * wd * (sin(pi * min(1, v * 0.9 + 0.08)) ** 0.7) * (0.8 if int(v * 11) % 4 == 3 else 1)
        return (0.006 * abs(u * 2 - 1), k + 0.10 * v * v, ln * v)
    patch(f, 2, 9, lambda u, v: tone(c, 0.7 if abs(u - 0.5) < 0.1 else 1.05 + 0.25 * v), thick=0.006, crown=0.004)


def hood(B, c, lining=None, tip=0.12, trim=None):
    if B.o.race == "mosskin":          # no hood over a mushroom cap: the cap wears the colour
        return
    ln = lining or tone(c, 0.45)
    hd = B.o.head
    bone(B, "sp_hood", (0, 0.1 * hd, head_z(B) + 0.1 * hd), "head")
    y0 = 0.09 * hd
    z_neck = head_z(B) - 0.13 * hd

    def hw(p):                          # the tip of the hood hangs on its own bone, the cowl on the shoulders
        t = max(0.0, min(1.0, (p.y - y0) / (0.16 * hd))) * max(0.0, min(1.0, (p.z - z_neck) / 0.1))
        q = max(0.0, min(1.0, (z_neck - p.z) / 0.09))
        return {"head": (1 - t) * (1 - q), "sp_hood": t * (1 - q), "neck": q * 0.5, "chest": q * 0.5}
    out = F.soft(0.06, F.SE((0, 0.02, 0.035), (0.198, 0.200, 0.205)), F.cone((0, 0.10, 0.12), (0, 0.20 + tip * 0.45, 0.10 - tip * 0.25), 0.12, 0.028 + 0.02 * (tip < 0.1)), F.cone((0, 0.03, -0.12), (0, 0.03, -0.20), 0.165, 0.185, (1, 0.86, 1)))
    out = F.soft(0.03, out, F.cone((0, -0.10, 0.205), (0, 0.02, 0.24), 0.03, 0.03))                             # a peak over the brow
    hole = F.soft(0.05, F.SE((0, -0.02, 0.012), (0.163, 0.215, 0.172)), F.cone((0, -0.2, 0.0), (0, -0.2, -0.15), 0.12, 0.11))
    inner = F.SE((0, 0.0, 0.02), (0.17, 0.185, 0.175))

    def h(P):
        a = np.arctan2(P[:, 0], -P[:, 1]); q = noise(P, 7, 91)
        return 0.0085 * F.ridge(P[:, 1] * 44 + np.abs(P[:, 0]) * 26 + 3 * q) * F.smooth(-0.1, 0.06, P[:, 1]) + 0.009 * F.ridge(P[:, 2] * 62 + 2 * np.cos(a) + 3 * q) * F.smooth(-0.07, -0.14, P[:, 2])
    f = F.cut(0.012, F.bump(out, h), F.soft(0.04, hole, inner))
    f = F.both(0.004, f, lambda P: -0.225 - P[:, 2])
    dyec = F.dye(c, h, 0.009, mott=0.12, seed=15); lnc = F.C(ln)

    def paint(P, N):
        o_ = dyec(P, N); ins = (inner(P) < 0.012) | (hole(P) < 0.004)
        return F.mixp(o_, np.tile(lnc, (len(P), 1)), ins * 1.0)
    with at(B.headM, "head"):
        clay(f, (-0.25, -0.26, -0.24), (0.25, 0.36 + tip, 0.29), paint, w=hw, h=0.0095, tris=1050)
        # the hem round the face, rolled and stitched
        pts = []
        for i in range(18):
            a = -2.45 + 4.9 * i / 17
            d = np.array([sin(a), 0, cos(a)])
            # walk outwards to where the cloth begins
            y = -0.125 - 0.035 * max(0, cos(a)); rr = np.linspace(0.08, 0.27, 120); Q = np.stack([d[0] * rr, np.full(120, y), 0.012 + d[2] * rr], 1); v_ = f(Q)
            j = int(np.argmax(v_ < 0)) if (v_ < 0).any() else 60
            pts.append((d[0] * (rr[j] + 0.012), y - 0.012, 0.012 + d[2] * (rr[j] + 0.012)))
        tc = trim or tone(c, 1.25)
        pipe(pts, 0.0135, tc, seg=6, w=hw)


def collar(B, c, z=1.44, r=0.115, h=0.05, gap=50, tilt=0.03):
    """A turned-down collar: a stand round the neck and two pointed leaves that fold over it."""
    rr = max(r, 0.094 * B.o.neck)
    g = radians(gap / 2)
    with reg("chest", True):
        def leaf(u, v):
            a = g + (2 * pi - 2 * g) * u - pi / 2
            k = 1 - abs(u * 2 - 1); pt = max(0.0, 1 - k / 0.16)               # the points hang lower at the front
            ro = rr + 0.006 + 0.052 * sin(v * pi * 0.62) + tilt * 0.4
            zz = z + h * 0.9 - (0.052 + 0.045 * pt ** 1.5) * v ** 1.2 + 0.012 * sin(pi * min(1, v * 2))
            return (ro * cos(a), ro * sin(a) * 0.92 + 0.004, zz + 0.012 * (1 if sin(a) > 0 else 0))
        patch(lambda u, v: leaf(u, 1 - v), 16, 4, lambda u, v: tone(c, 1.14 if v < 0.1 or u < 0.03 or u > 0.97 else 0.95), thick=0.010, w=lambda p: {"chest": 0.7, "neck": 0.3}, inner=tone(c, 0.6))


# ------------------------------------------------------------------ helmets and shoulder pieces (parts "helm" / "shoulders")
# One per armour type; each class calls the one for its armour with its own colours. Region "head" / "shoulders":
# the trim (crest, band, rims) takes the rarity colour of the equipped piece.
def _dome(prof, c, h=None, m="metal", tris=520, z0=None, face_cut=None, n=2.1, seed=16):
    """A beaten skull cap from a profile, with an optional opening for the face."""
    f = F.lathe(prof, n=n)
    dent = lambda P: (h(P) if h else 0) - 0.007 * np.clip((noise(P, 8, seed) - 0.7) * 5, 0, 1)
    f = F.bump(f, dent)
    if face_cut:
        f = F.cut(0.008, f, face_cut)
    hi = prof[-1][0] + 0.03; r_ = max(p[2] for p in prof) + 0.03
    clay(f, (-r_, -r_, prof[0][0] - 0.02), (r_, r_ + 0.02, hi), F.dye(c, h, 0.006, mott=0.26 if m == "metal" else 0.2, seed=seed, z0=prof[0][0], z1=prof[0][0] + 0.12, low=0.78), m=m, h=0.009, tris=tris)


def _rivets(rx, ry, z, c, n=10, a0=-80, a1=260, y=0.01, r=0.0085, m="metal"):
    for i in range(n):
        a = radians(a0 + (a1 - a0) * (i + 0.5) / n)
        ell((cos(a) * rx, y + sin(a) * ry, z), r, c, seg=6, rings=3, m=m)


def _helm_moss(B, c, m):
    """A mosskin wears its helmet as a band under the cap and a finial on top of it."""
    with at(B.headM, "head"), part("helm"), reg("head"):
        loft([R(0.02, 0.150, 0.150, tone(c, 0.6)), R(0.024, 0.172, 0.172, c, t=True), R(0.040, 0.178, 0.178, tone(c, 1.15), t=True), R(0.075, 0.176, 0.176, c, t=True), R(0.088, 0.17, 0.17, tone(c, 0.7), t=True)], seg=18, caps="ff", m=m)
        patch(lambda u, v: ((u * 2 - 1) * 0.021 * (1 - 0.5 * (1 - v)), -0.176 - 0.012 * (1 - v), -0.05 + 0.10 * v), 2, 3, c, thick=0.012, m=m)
        with at(T((0, 0.012, 0.075), (-9, 0, 0)), "sp_cap"):
            for i in range(4):                                       # straps over the cap, buckled to the finial
                a = radians(45 + i * 90)
                pipe([(cos(a) * r_, sin(a) * r_, z_) for r_, z_ in ((0.296, 0.0), (0.27, 0.075), (0.2, 0.134), (0.11, 0.172), (0.04, 0.185))], 0.011, tone(c, 0.8), seg=5, m=m)
            with trim():
                loft([R(0.160, 0.066, c=tone(c, 0.7)), R(0.172, 0.070, c=c), R(0.186, 0.050), R(0.205, 0.030), R(0.222, 0.044, c=tone(c, 1.2)), R(0.24, 0.044), R(0.262, 0.024), R(0.315, 0.003)], seg=10, caps="fp", m=m)


def helm_plate(B, c="steel", c2="steel_d", crest="red", visor=True):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "metal")
    tusk = B.o.race == "tuskling"
    with at(B.headM, "head"), part("helm"), reg("head"):
        cutf = F.soft(0.02, F.box_((0, -0.22, -0.075), (0.108 if not tusk else 0.125, 0.14, 0.105), 0.03), F.SE((0, -0.2, -0.03), (0.125, 0.16, 0.05)))
        ridge_ = lambda P: 0.009 * np.exp(-(P[:, 0] / 0.013) ** 2) * F.smooth(0.05, 0.12, P[:, 2]) + 0.005 * F.bell(P[:, 2], 0.045, 0.02)
        _dome([(-0.155, 0.176, 0.176, 0.024), (-0.13, 0.186, 0.196, 0.016), (-0.05, 0.196, 0.208, 0.010), (0.04, 0.2, 0.212, 0.008), (0.11, 0.186, 0.2, 0.010), (0.165, 0.146, 0.16, 0.014), (0.205, 0.085, 0.095, 0.016), (0.222, 0.03, 0.035, 0.018)],
              c, ridge_, tris=480, face_cut=cutf)
        loft([R(0.036, 0.190, 0.202, c2, y=0.008), R(0.040, 0.208, 0.221, c2, y=0.008, t=True), R(0.058, 0.212, 0.225, tone(c2, 1.25), y=0.008, t=True), R(0.076, 0.208, 0.221, c2, y=0.009, t=True), R(0.080, 0.186, 0.198, c2, y=0.009, t=True)], seg=16, m="metal", caps="nn")
        if visor:                                                                                                                      # nose guard
            patch(lambda u, v: ((u * 2 - 1) * (0.020 + 0.012 * abs(v - 0.5)), -0.216 - (0.03 if tusk else 0.004) * (1 - v) - 0.006 * (1 - (u * 2 - 1) ** 2), -0.062 + 0.12 * v), 2, 3, c, thick=0.012, m="metal")
        _rivets(0.213, 0.226, 0.058, "gold_d", 6, -160 + 0, -20 + 0, y=0.008)
        with at(T(rot=(0, 0, -90))), trim():                                                                                           # the crest: a brush of bristles in a holder
            prism([(-0.17, 0.158), (-0.09, 0.224), (0.03, 0.246), (0.14, 0.212), (0.205, 0.14), (0.13, 0.19), (0.02, 0.226), (-0.09, 0.204)], 0.034, c2, bevel=0.008, m="metal")
            n = 11
            for i in range(n):
                t = i / (n - 1); a = radians(38 + 118 * t)
                x0, z0 = -0.20 * cos(pi - a) * -1, 0.03 + 0.205 * sin(a); x0 = 0.205 * cos(a) * -1 + 0.01
                nx, nz = -cos(a), sin(a); ln = 0.088 + 0.03 * sin(pi * t)
                lock([(x0, 0, z0 - 0.012), (x0 + nx * ln * 0.5 + 0.004, 0, z0 + nz * ln * 0.5), (x0 + nx * ln + 0.03, 0, z0 + nz * ln * 0.96)], 0.033, crest, tone(crest, 1.35), up=(0, 1, 0), flat=0.75)


def helm_mail(B, c="#93a0b8", c2="#6f7c96", kettle=False):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "metal")
    with at(B.headM, "head"), part("helm"), reg("head"):
        if kettle:      # a brimmed war hat
            with at(T((0, 0.01, 0.07), (-8, 0, 0))):
                def br(u, v):
                    a = 2 * pi * u; r_ = 0.185 + 0.135 * v
                    return (r_ * cos(a), r_ * 1.06 * sin(a), 0.012 - 0.040 * v ** 1.5)
                patch(br, 24, 4, lambda u, v: tone(c, 1.2) if v > 0.9 else c, t=lambda u, v: v > 0.7, thick=0.012, wrap=True, m="metal", inner=tone(c2, 0.6))
                _dome([(0.0, 0.196, 0.207, 0), (0.05, 0.192, 0.203, 0), (0.11, 0.158, 0.17, 0), (0.155, 0.10, 0.11, 0), (0.178, 0.03, 0.035, 0)], c, lambda P: 0.008 * np.exp(-(P[:, 0] / 0.012) ** 2) + 0.008 * np.exp(-(P[:, 1] / 0.012) ** 2), tris=420)
                loft([R(0.010, 0.190, 0.2, c2, t=True), R(0.014, 0.206, 0.217, c2, t=True), R(0.05, 0.202, 0.213, tone(c2, 1.2), t=True), R(0.056, 0.185, 0.195, c2, t=True)], seg=16, caps="nn", m="metal")
                _rivets(0.207, 0.218, 0.032, "gold_d", 8, 0, 360, y=0)
        else:           # a mail coif under a round cap
            rows = 7

            def coif(u, v):
                a = radians(270 + 62 + (296 - 60) * u); r_ = 1 + 0.03 * sin(u * 40) * (v > 0.5)
                z = 0.05 - 0.27 * v; w_ = 0.186 + 0.004 * v - 0.012 * sin(v * pi)
                return (w_ * r_ * cos(a), (w_ * 1.02) * r_ * sin(a) + 0.02 + 0.014 * v, z)
            patch(lambda u, v: coif(1 - u, v), 18, rows, lambda u, v: tone(c2, 1.25 if int(v * rows + 0.5) % 2 else 0.72), thick=0.012, back=False, m="metal", w=lambda p: {"head": 0.75, "neck": 0.25})
            _dome([(0.03, 0.200, 0.211, 0.01), (0.09, 0.201, 0.212, 0.012), (0.150, 0.176, 0.190, 0.014), (0.200, 0.118, 0.130, 0.017), (0.230, 0.036, 0.040, 0.02)], c, lambda P: 0.008 * np.exp(-(P[:, 0] / 0.012) ** 2), tris=420)
            loft([R(0.022, 0.186, 0.196, c2, y=0.01, t=True), R(0.027, 0.206, 0.217, c2, y=0.01, t=True), R(0.075, 0.206, 0.217, tone(c2, 1.2), y=0.01, t=True), R(0.082, 0.19, 0.2, c2, y=0.01, t=True)], seg=16, m="metal", caps="nn")
            _rivets(0.209, 0.220, 0.052, "gold_d", 6, -170, -10, y=0.01)
            with trim():
                loft_disc((0, -0.206, 0.075), 0.040, 0.048, "red", "gold_d", t=0.022, m="gloss")
                loft([R(0.219, 0.045, c=c2), R(0.236, 0.036, c=c), R(0.254, 0.018), R(0.284, 0.003)], seg=8, caps="fp", m="metal")


def helm_leather(B, c="leather", c2="leather_d", goggles=True, feather=False, over_hood=False):
    if B.o.race == "mosskin":
        return _helm_moss(B, c, "leather")
    k, kz = (1.27, 1.26) if over_hood else (1.0, 1.0)
    # pushed back like the caps: the camera looks down 38 degrees, a level band hides the eyes
    with at(B.headM, "head"), at(T((0, 0.004, 0.014), (-14, 0, 0))), part("helm"), reg("head"):
        seams = lambda P: 0.007 * np.exp(-(P[:, 0] / 0.013) ** 2) - 0.005 * np.exp(-((np.abs(P[:, 0]) - 0.095) / 0.008) ** 2) + 0.007 * (fbm(P, 9, 18, 2) - 0.5)
        _dome([(0.0, 0.192 * k, 0.203 * k, 0.012), (0.07 * kz, 0.196 * k, 0.207 * k, 0.012), (0.13 * kz, 0.174 * k, 0.188 * k, 0.014), (0.18 * kz, 0.124 * k, 0.136 * k, 0.018), (0.215 * kz, 0.05 * k, 0.056 * k, 0.02)], c, seams, m="leather", tris=360)
        loft([R(0.006, 0.186 * k, 0.196 * k, c2, y=0.012, t=True), R(0.011, 0.205 * k, 0.215 * k, c2, y=0.012, t=True), R(0.066, 0.205 * k, 0.215 * k, tone(c2, 1.25), y=0.012, t=True), R(0.072, 0.19 * k, 0.2 * k, c2, y=0.012, t=True)], seg=16, caps="nn", m="leather")
        if not over_hood:
            for s in (1, -1):       # ear flaps with a hanging strap
                patch(lambda u, v, s=s: (s * (0.186 - 0.020 * (1 - v) ** 2), 0.012 + (u - 0.5) * s * 0.135 * (1 - 0.25 * (1 - v) ** 2), 0.02 - 0.16 * (1 - v) * (1 - 0.22 * abs(u * 2 - 1) ** 2)), 4, 4, lambda u, v: tone(c, 1.15) if v < 0.1 or u in (0, 1) else c, thick=0.014, m="leather", crown=0.003)
        if goggles:
            pipe([(sin(radians(a)) * 0.212 * k, 0.012 - cos(radians(a)) * 0.223 * k, 0.082) for a in range(35, 326, 29)], 0.013, "#3a2c22", seg=5, m="leather")
            for s in (1, -1):
                with at(T((s * 0.066, -0.205 * k, 0.082), (78, 0, s * 14))):
                    loft([R(-0.02, 0.05, c="#6d4f1e"), R(0.012, 0.05, c="brass"), R(0.022, 0.045, c="#f0cf80"), R(0.022, 0.036, c="#6d4f1e"), R(0.012, 0.035, c="#6d4f1e")], seg=12, m="metal", caps="ff")
                    with trim():
                        ell((0, 0, 0.013), (0.035, 0.035, 0.010), "#9fdcff", c2="#4a86b8", m="gloss", seg=10, rings=4)
            rbox((0.05, 0.02, 0.02), (0, -0.224 * k, 0.082), "brass", r=0.006, m="metal")
        if feather:
            with at(T((0.198, 0.03, 0.05), (-30, 12, 0))), trim():
                feather_("red", 0.33, 0.052)


def helm_cloth(B, c="purple_d", kind="circlet", r=0.2):
    if B.o.race == "mosskin":
        return _helm_moss(B, "gold", "metal")
    with at(B.headM, "head"), part("helm"), reg("head"):
        if kind == "circlet":       # a diadem that sits on the hood / the brow, with a gem
            with at(T((0, 0.0, 0.085), (-6, 0, 0))):
                loft([R(-0.024, r - 0.008, r * 1.05, "gold_d", y=0.012, t=True), R(-0.020, r + 0.006, (r + 0.006) * 1.06, "gold_d", y=0.012, t=True), R(0.0, r + 0.013, (r + 0.013) * 1.06, "#ffe08a", y=0.012, t=True), R(0.020, r + 0.006, (r + 0.006) * 1.06, "gold", y=0.012, t=True), R(0.024, r - 0.008, r * 1.05, "gold_d", y=0.012, t=True)], seg=24, m="metal", caps="ff")
                for a in (0, 26, -26, 52, -52):
                    with at(T((sin(radians(a)) * (r + 0.006), -cos(radians(a)) * (r + 0.006) * 1.06 + 0.012, 0.012), (8, 0, -a))):
                        h_ = {0: 0.105, 26: 0.07, 52: 0.048}[abs(a)]
                        prism([(-0.024, 0.0), (0.024, 0.0), (0.010, h_ * 0.5), (0.0, h_), (-0.010, h_ * 0.5)], 0.013, "gold", bevel=0.004, m="metal", edge="#ffe9a8")
                        if a:
                            ell((0, -0.008, 0.012), (0.010, 0.007, 0.012), "#ff7ac0", m="gloss", seg=6, rings=4)
                with trim():
                    with at(T((0, -(r + 0.020) * 1.06 + 0.012, 0.018), (90, 0, 0))):
                        loft([R(-0.012, 0.034, 0.044, "#1f6f8c"), R(0.004, 0.036, 0.046, "#4cc4e8"), R(0.018, 0.020, 0.028, "#d8fbff")], seg=6, m="gloss", caps="ff")
        else:                       # a top hat with a band
            with at(T((0, 0.012, 0.11), (-7, 0, 3))):
                def br(u, v):
                    a = 2 * pi * u; r_ = 0.15 + 0.10 * v
                    return (r_ * cos(a), r_ * 1.05 * sin(a), 0.0 + 0.030 * v ** 2 * abs(cos(a)) ** 2)
                patch(br, 24, 3, lambda u, v: tone(c, 1.5) if v > 0.9 else c, thick=0.011, wrap=True, inner=tone(c, 0.6))
                loft([R(0.004, 0.156, 0.164, c), R(0.05, 0.150, 0.158, tone(c, 1.15)), R(0.13, 0.148, 0.156, c), R(0.215, 0.158, 0.166, tone(c, 1.25)), R(0.226, 0.154, 0.162, tone(c, 1.5)), R(0.228, 0.140, 0.148, c), R(0.222, 0.05, 0.05, tone(c, 0.8))], seg=22, caps="ff")
                loft([R(0.012, 0.15, 0.158, tone(c, 0.7), t=True), R(0.016, 0.164, 0.172, c, t=True), R(0.075, 0.160, 0.168, tone(c, 1.2), t=True), R(0.080, 0.146, 0.154, c, t=True)], seg=22, caps="ff")


def spaulders(B, c, c2=None, m="cloth", r=(0.115, 0.12, 0.075), dz=0.03, point=False):
    """Light shoulder pieces (cloth / leather / mail), part "shoulders": two overlapping lames, bound at the rim."""
    m = "leather" if m == "cloth" and not point else m
    c2 = c2 or tone(c, 0.7)
    with part("shoulders"), reg("shoulders"):
        for n, s in (("L", 1), ("R", -1)):
            w0 = {"chest": 0.4, "upperarm_" + n: 0.6}; w1 = {"upperarm_" + n: 1.0}
            _lames(B, n, c, c2, r, dz, m, 2, w0, w1, studs=(m != "cloth"))
            if point:   # a flared point, mage style
                def horn(u, v, s=s):
                    a = 2 * pi * u * s; k = (1 - v) ** 0.8
                    return (s * (B.sx + 0.055 + 0.19 * v), 0.075 * k * cos(a), B.SH + dz + 0.01 + 0.10 * v ** 1.6 + 0.058 * k * sin(a))
                with trim():
                    patch(horn, 9, 5, lambda u, v: mixc(c2, "#fff0b0", v * 0.6), thick=0.006, wrap=True, w=w0, m="metal" if c2 in ("gold", "gold_d") else m)


def _lames(B, n, c, c2, r, dz, m, layers, w0, w1, studs=False, gem=None):
    """Shoulder plates: a stack of curved lames running down from the collar, each with a turned rim (the trim)."""
    s = 1 if n == "L" else -1
    cx, cz = s * (B.sx + 0.004), B.SH + dz - r[2] * 0.35
    for k in range(layers - 1, -1, -1):
        e0 = 2.2 if k == 0 else 0.55 - 0.42 * (k - 1)
        e1 = 0.42 - 0.42 * k if k == 0 else e0 - 0.62
        g = 1.0 + 0.045 * k if k == 0 else 0.97 - 0.02 * k
        if k == 0:
            e1 = 0.26
        ww = w0 if k == 0 else w1
        cc = tone(c, 1.0 - 0.08 * k)

        def sh(u, v, e0=e0, e1=e1, g=g):
            a = (u * 2 - 1) * (1.62 if e0 > 1 else 1.38); e = e1 + (e0 - e1) * v
            if k == 0:                       # the cap: a shell whose poles point fore and aft, so nothing pinches on top
                f_ = (u * 2 - 1) * 1.22 * s; b_ = 0.24 + 1.75 * v
                return (cx + s * r[0] * 1.14 * cos(b_) * cos(f_) ** 0.8, r[1] * 1.04 * sin(f_), cz + r[2] * 1.42 * sin(b_) * cos(f_) ** 0.8)
            return (cx + s * r[0] * 1.12 * g * cos(e) * cos(a) - s * 0.012 * (v if e0 > 1 else 0), r[1] * g * cos(e) * sin(a) * s, cz + r[2] * 1.42 * g * sin(e))
        nv = 5 if k == 0 else 2
        patch(sh, 8, nv, lambda u, v, cc=cc: tone(cc, 1.1 - 0.16 * v), thick=0.013, m=m, w=ww, crown=0.004, back=False)
        with trim():                                             # the turned rim along the lower edge and the ends
            pts = [sh(i / 8, 0.0) for i in range(9)]
            pipe([(p[0] + s * 0.007, p[1] * 1.03, p[2] + 0.004) for p in pts], 0.0145 if k == 0 else 0.010, c2, seg=5 if k == 0 else 4, w=ww, m="metal" if m == "metal" else m)
        if studs and k == 0:
            for u in (0.18, 0.5, 0.82):
                p = sh(u, 0.24 if k == 0 else 0.45)
                with trim(k == 0):
                    ell((p[0] + s * 0.013, p[1] * 1.04, p[2] + 0.006), 0.0115, "gold_d", seg=5, rings=3, w=ww, m="metal")


# ------------------------------------------------------------------ clothing on the torso
def pt_at(B, z, a, off=0.0, dy=0.0):
    """A point on the body profile at height z, angle a (radians, 270 = front), pushed out by off."""
    rx, ry, y = prof_at(B, z)
    ca, sa = cos(a), sin(a); e = 2.0 / B.tn
    return (( rx + off) * math.copysign(abs(ca) ** e, ca), y + (ry + off) * math.copysign(abs(sa) ** e, sa) + dy, z)


def garment(B, zs, a0, a1, off, c, seg=14, thick=0.012, m="cloth", fold=None, t=None, flare=None, front=None, region=None, inner=None, w=None, hem_c=None, edge_c=None):
    """Cloth that hugs the body profile between two angles (degrees) through the heights zs (ascending). fold(a, z):
    ripples; flare(z): how far it stands off; front(z): extra room in front (over the thighs); t(z): trim rows."""
    n = len(zs) - 1; wrap = abs(a1 - a0 - 360) < 0.01

    def zat(v):
        q = max(0.0, min(n - 1e-9, v * n)); i = int(q); return zs[i] + (zs[i + 1] - zs[i]) * (q - i)

    def fn(u, v):
        z = zat(v); a = radians(a0 + (a1 - a0) * u); f_ = fold(a, z) if fold else 0.0
        p = pt_at(B, max(z, 0.82), a, off + (flare(z) if flare else 0.0) + f_)
        fy = -front(z) * max(0.0, -sin(a)) ** 0.6 if front else 0.0
        return (p[0], p[1] + fy, z)

    def cc(u, v):
        z = zat(v); a = radians(a0 + (a1 - a0) * u); k = 1.0
        if fold:
            k += 0.30 * max(-1, min(1, fold(a, z) / 0.012))
        base = c(z) if callable(c) else c
        if hem_c is not None and v < 0.5 / n:
            base = hem_c
        if edge_c is not None and not wrap and (u < 0.5 / seg or u > 1 - 0.5 / seg):
            base = edge_c
        return tone(base, k)
    kw = dict(thick=thick, m=m, w=w or (lambda p: skirt_w(p)), inner=inner, wrap=wrap, back=lambda v: zat(v) < 0.93)
    tt = (lambda u, v: t(zat(v))) if t else None
    if region:
        with reg(region):
            patch(fn, seg, n, cc, t=tt, **kw)
    else:
        patch(fn, seg, n, cc, t=tt, **kw)
    return fn, zat


def pleats(n=7, amp=0.012, z0=0.5, z1=1.0, seed=0.0):
    """Ripples that open toward the hem (z0) and die out at z1."""
    def f(a, z):
        k = max(0.0, min(1.0, (z1 - z) / (z1 - z0)))
        return amp * (k ** 1.15) * (cos(a * n + seed + 0.9 * sin(a * 2 + seed)) + 0.35 * cos(a * n * 1.9 + seed * 2.3))
    return f


def thigh_out(B):
    """How far the front of the thighs sits outside the hip profile (0 for slim legs)."""
    rx, ry, yc = prof_at(B, 0.82)
    return max(0.0, B.tl * 1.10 + 0.012 - ry) + {"tuskling": 0.030, "brassborn": 0.026, "glimmerfae": 0.020}.get(B.o.race, 0.0)


def apron(B, c="apron", top=1.33, bot=0.5, hw=64, bib_hw=40, waist=1.0, pocket=True, strap="apron_d", m="cloth", stains=(), hem=None):
    k = thigh_out(B)                 # hang clear of the thighs (thick legs stick out past the hips)
    fr = lambda z: k * max(0.0, min(1.0, (1.0 - z) / 0.16)) + 0.012 * max(0.0, 0.8 - z)
    fo = pleats(9, 0.0085, bot, waist, 0.4)
    H = hem or tone(c, 0.78)
    zs = [bot, bot + 0.022, bot + 0.03, bot + (0.8 - bot) * 0.45, 0.8, 0.88, 0.94, waist + 0.01]
    garment(B, zs, 270 - hw, 270 + hw, 0.014, lambda z: H if z < bot + 0.025 else c, seg=18, thick=0.012, fold=fo, flare=lambda z: 0.05 * max(0, 0.86 - z), front=fr, edge_c=H, m=m)
    if top > waist:
        def bib(u, v):
            z = waist + (top - waist) * v; hw_ = bib_hw * (1.12 - 0.3 * v)
            p = pt_at(B, z, radians(270 - hw_ + 2 * hw_ * u), 0.013 + 0.004 * sin(u * 9 + v * 5) * (1 - v))
            return (p[0], p[1], p[2] - 0.012 * (1 - (u * 2 - 1) ** 2) * v)
        patch(bib, 9, 5, lambda u, v: H if v > 0.93 or u < 0.04 or u > 0.96 else tone(c, 1.0 - 0.10 * sin(u * 9 + v * 5) * (1 - v)), thick=0.011, w=lambda p: torso_w(p.z), m=m, back=False)
        for s in (1, -1):              # straps over the shoulders, buttoned to the bib
            p0 = Vector(bib(0.93 if s > 0 else 0.07, 0.97)); xs = abs(p0.x)
            pts = [p0 + Vector((0, -0.010, 0)), *lay(B, [(s * xs, -0.20, 1.37), (s * xs * 0.96, -0.12, 1.46), (s * xs * 0.92, 0.0, 1.52), (s * xs * 0.86, 0.12, 1.45), (s * xs * 0.5, 0.2, 1.33), (-s * 0.02, 0.2, 1.17), (-s * xs * 0.6, 0.2, 1.01)], 0.004)]
            ribbon(pts, 0.021, strap, w=[torso_w(min(1.4, p.z)) for p in pts])
            loft_disc((p0.x, p0.y - 0.012, p0.z - 0.012), 0.014, 0.014, "gold_d", t=0.008, m="metal", w="chest", seg=8)
    rx, ry, yc = prof_at(B, waist)
    band(waist, rx + 0.017, ry + 0.017, 0.034, strap, torso_w(waist), th=0.005, y=yc, seg=20, n=B.tn, t=None, m=m)
    # the bow at the back
    by = ry + yc + 0.03
    for s in (1, -1):
        pipe([(s * 0.012, by, waist), (s * 0.06, by + 0.012, waist + 0.03), (s * 0.095, by + 0.012, waist + 0.004), (s * 0.06, by + 0.008, waist - 0.022), (s * 0.012, by, waist)], 0.0115, strap, seg=5, w=torso_w(waist), m=m)
        ribbon([Vector((s * 0.008, by, waist)), Vector((s * 0.035, by + 0.02, waist - 0.08)), Vector((s * 0.055, by + 0.022, waist - 0.17))], 0.017, tone(strap, 0.94), w=[torso_w(waist), {"hips": 1.0}, {"hips": 0.7, "skirt_B": 0.3}], up=(0, 1, 0))
    if pocket:
        z = 0.80
        pk(B, 0, z, 0.115, 0.105, tone(c, 0.95), H, off=0.026, dy=-fr(z) - 0.004, m=m)
    if stains:
        for x, z, r_, cc in stains:
            y = front_y(B, max(z, 0.82), x, 0.0145) - (fr(z) if z < waist else 0) - (0.05 * max(0, 0.86 - z))
            splat(x, y - 0.0125, z, r_, cc)


def splat(x, y, z, r, c, m="cloth"):
    """A spilt blot with drips, just proud of the cloth."""
    n = 14; pts = []
    for i in range(n):
        a = 2 * pi * i / n; q = r * (0.86 + 0.14 * sin(a * 3 + x * 40) + 0.08 * sin(a * 5 + z * 30))
        dr = max(0.0, cos((a - 4.4) * 1.0)) ** 8 + 0.6 * max(0.0, cos(a - 5.3)) ** 14      # two runs of drips
        pts.append((x + cos(a) * q, z + sin(a) * q - r * 0.8 * dr))
    wf = lambda p: skirt_w(p) if p.z < 0.98 else torso_w(p.z)
    cn = L.G.vert((x, y - 0.006, z), c, wf)
    ri = [L.G.vert((px, y - 0.003, pz), c, wf) for px, pz in pts]; ro = [L.G.vert((x + (px - x) * 1.12, y + 0.008, z + (pz - z) * 1.08), tone(c, 0.8), wf) for px, pz in pts]
    for i in range(n):
        j = (i + 1) % n
        L.G.face((cn, ri[i], ri[j]), m); L.G.face((ri[i], ro[i], ro[j], ri[j]), m)


def pk(B, x, z, hw, h, c, c2=None, off=0.02, dy=0.0, flap=False, m="cloth", button=None, w=None):
    """A sewn-on pocket with a bulge and a hem (or a buttoned flap)."""
    c2 = c2 or tone(c, 0.8)
    ww = w or (lambda p: torso_w(p.z) if p.z > 0.9 else {"hips": 1.0})

    def f(u, v):
        xx = x + (u * 2 - 1) * hw; zz = z + (v - 0.5) * h - 0.012 * (1 - v) * (abs(u * 2 - 1) ** 3) * -1
        return (xx, front_y(B, max(zz, 0.82), xx, off) + dy - 0.012 * (1 - (u * 2 - 1) ** 2) * (1 - (2 * v - 0.7) ** 2 * 0.5), zz)
    patch(f, 5, 4, lambda u, v: c2 if v > 0.85 or v < 0.05 or u in (0.0, 1.0) else c, thick=0.009, m=m, w=ww)
    if flap:
        with trim():
            patch(lambda u, v: (x + (u * 2 - 1) * hw * 1.05, front_y(B, max(z + h * 0.5, 0.82), x + (u * 2 - 1) * hw, off) + dy - 0.022, z + h * 0.52 - h * 0.42 * (1 - v) * (1 - 0.35 * abs(u * 2 - 1))), 4, 2, lambda u, v: tone(c2, 1.2) if v < 0.2 else c2, thick=0.010, m=m, w=ww)
        if button:
            loft_disc((x, front_y(B, z, x, off) + dy - 0.034, z + h * 0.2), 0.012, 0.012, button, t=0.007, m="metal", w=ww, seg=8)


def lay(B, pts, off=0.004):
    """Points dropped onto the clothed torso, `off` proud of it."""
    P = np.array([tuple(p) for p in pts], dtype=float)
    for _ in range(3):                       # settle, relax, settle: no kinks at the shoulder
        P = F.S.onto(B.skin, P, 6, 0.06)
        if len(P) > 4:
            Q = P.copy(); Q[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]; P = Q
    P = F.S.onto(B.skin, P, 6, 0.06)
    g = F.S.grad(B.skin, P); g /= np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]
    return [Vector(p) for p in P + g * off]


def ribbon(pts, hw, c, w=None, up=None, thick=0.007, m="cloth", edge=None):
    """A flat band along a path, lying on the body (up: which way its face looks; default outward from the spine)."""
    pts = [Vector(p) for p in pts]; n = len(pts); rows = []
    for i, p in enumerate(pts):
        t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        o = Vector(up) if up is not None else Vector((p.x * 0.6, p.y, max(0.0, p.z - 1.38) * 3))
        o = o - t * o.dot(t); o = o.normalized() if o.length > 1e-6 else Vector((0, -1, 0))
        s = t.cross(o); ww = w[i] if isinstance(w, list) else w; cc = c[i] if isinstance(c, list) else c; e = edge or tone(cc, 0.78)
        rows.append([L.G.vert(p + s * hw - o * 0.003, e, ww), L.G.vert(p + s * hw + o * thick * 0.6, e, ww), L.G.vert(p + s * hw * 0.7 + o * thick, cc, ww), L.G.vert(p - s * hw * 0.7 + o * thick, cc, ww), L.G.vert(p - s * hw + o * thick * 0.6, e, ww), L.G.vert(p - s * hw - o * 0.003, e, ww)])
    for a, b in zip(rows, rows[1:]):
        for j in range(6):
            L.G.face((a[j], a[(j + 1) % 6], b[(j + 1) % 6], b[j]), m)
    L.G.face(rows[0], m); L.G.face(rows[-1], m)


def coat(B, c, top=1.47, bot=0.2, off=0.02, flare=0.07, gap=0, trim=None, thick=0.016, low_c=None, region="chest", folds=9, amp=0.016, m="cloth", hem=0.075):
    """Closed robe (gap=0) or open coat (gap = degrees of opening at the front)."""
    lc = low_c or c; tc = trim or tone(lc, 0.8)
    n_ = 4 if bot < 0.5 else 2
    zs = [bot, bot + hem * 0.5, bot + hem, bot + hem + 0.006] + [bot + hem + (0.84 - bot - hem) * (i + 1) / n_ for i in range(n_ - 1)] + [0.84, 0.91, 0.98]
    up_ = [z for z in (1.06, 1.14, 1.22, 1.30, 1.37, 1.425, 1.462) if z < top - 0.01] if top > 1.0 else []
    zs = [z for z in zs if z < top - 0.005] + up_ + [top]
    fl = lambda z: flare * (max(0.0, (0.9 - z) / (0.9 - bot)) ** 1.0) if z < 0.9 else 0.0
    k = thigh_out(B)
    fo = pleats(folds, amp, bot, 0.97, 0.8)
    a0, a1 = (270 + gap / 2, 630 - gap / 2) if gap else (90, 450)
    garment(B, zs, a0, a1, off, lambda z: (c if z > 0.95 else lc), seg=26 if bot < 0.5 else 20, thick=thick, m=m, fold=fo, flare=fl, front=lambda z: k * max(0.0, min(1.0, (1.0 - z) / 0.16)), region=region,
            t=lambda z: z < bot + hem + 0.003, hem_c=None, edge_c=tc if gap else None)
    fl2 = lambda z: fl(z) + 0.004                                  # the hem band, a second layer of cloth
    garment(B, [bot - 0.004, bot + 0.012, bot + hem - 0.012, bot + hem], a0, a1, off + 0.004, tc, seg=26, thick=thick + 0.003, m=m, fold=fo, flare=fl2, front=lambda z: k * max(0.0, min(1.0, (1.0 - z) / 0.16)), region=region, t=lambda z: True)


def vest(B, c, z0=0.97, z1=1.43, gap=34, off=0.014, thick=0.013, m="cloth", edge=None):
    e = edge or tone(c, 0.72)
    zs = [z0, z0 + 0.016, z0 + 0.03] + [z for z in (1.04, 1.12, 1.20, 1.28, 1.35, 1.40) if z0 + 0.05 < z < z1 - 0.02] + [z1]
    fo = lambda a, z: 0.004 * sin(z * 60 + abs(cos(a)) * 9) * abs(cos(a))
    fl = lambda z: 0.016 * max(0.0, (z0 + 0.07 - z) / 0.07) if z < z0 + 0.07 else 0
    garment(B, zs, 270 + gap / 2, 630 - gap / 2, off, lambda z: e if z < z0 + 0.02 else c, seg=20, thick=thick, m=m, fold=fo, flare=fl, region="chest", edge_c=e, w=lambda p: torso_w(p.z), inner=tone(c, 0.5))


def tabard(B, c, top=1.42, bot=0.55, hw=36, trim="gold", back=True, off=0.016):
    k = thigh_out(B)
    fo = pleats(9, 0.010, bot, 0.96, 0.2)
    zs = [bot, bot + 0.03, bot + 0.06, bot + 0.066, 0.68, 0.8, 0.88, 0.95, 1.03, 1.11, 1.19, 1.27, 1.35, top]
    fr = lambda z: k * max(0.0, min(1.0, (1.0 - z) / 0.16))
    for ctr in ((270, 90) if back else (270,)):
        garment(B, zs, ctr - hw, ctr + hw, off, lambda z: trim if z < bot + 0.062 else c, seg=12, thick=0.013, fold=fo, flare=lambda z: 0.06 * max(0, 0.86 - z), front=fr, region="chest", t=lambda z: z < bot + 0.063, edge_c=tone(trim, 0.85))


def belt(B, c="leather_d", z=0.955, h=0.05, buckle="gold", off=0.014, m="cloth", keeper=True):
    rx, ry, yc = prof_at(B, z)
    hb = max(h, 0.062) if B.hero else h
    mm = "leather" if m == "cloth" else m
    with reg("waist"):
        band(z, rx + off + 0.004, ry + off + 0.004, hb, c, torso_w(z), m=mm, th=0.006, y=yc, seg=22, n=B.tn)
        with trim():
            y = front_y(B, z, 0, off) - 0.016
            if buckle:                                # a cast frame with a prong
                hx_, hz_ = 0.052, hb * 0.5 + 0.018
                pts = [(-hx_, y, z - hz_ + 0.012), (-hx_ + 0.012, y, z - hz_), (hx_ - 0.012, y, z - hz_), (hx_, y, z - hz_ + 0.012), (hx_, y, z + hz_ - 0.012), (hx_ - 0.012, y, z + hz_), (-hx_ + 0.012, y, z + hz_), (-hx_, y, z + hz_ - 0.012)]
                pipe(pts, 0.0105, buckle, seg=6, w=torso_w(z), m="metal", closed=True)
                rbox((0.068, 0.012, 0.013), (0.014, y - 0.004, z), tone(buckle, 1.1), r=0.005, w=torso_w(z), m="metal")
            else:
                rbox((0.07, 0.02, hb + 0.012), (0, y + 0.006, z), tone(c, 1.25), r=0.008, w=torso_w(z), m=mm)
        if keeper and buckle:
            for s in (1, -1):
                x = s * 0.125 * min(1.2, B.o.bulk)
                rbox((0.018, 0.018, hb + 0.012), (x, front_y(B, z, x, off) - 0.007, z), tone(c, 0.75), r=0.005, w=torso_w(z), m=mm)
            ribbon([Vector((0.05, y + 0.004, z)), Vector((0.085, front_y(B, z, 0.085, off) - 0.018, z - 0.004)), Vector((0.12, front_y(B, z, 0.12, off) - 0.012, z - 0.02)), Vector((0.128, front_y(B, z, 0.128, off) - 0.012, z - 0.07))], hb * 0.36, tone(c, 1.1), w=torso_w(z), m=mm)


def pauldron(B, n, c, r=(0.13, 0.135, 0.1), dz=0.035, m="metal", rim=None, layers=2):
    mm = "leather" if m == "cloth" else m
    w = {"chest": 0.45, "upperarm_" + n: 0.55}
    with reg("shoulders"):
        _lames(B, n, c, rim or tone(c, 0.7), r, dz, mm, layers + 1, w, {"upperarm_" + n: 1.0}, studs=True)


def cape(B, c, trim_c="gold", z0=1.4, z1=0.5, hw=0.23, lining=None):
    """A cape off the shoulders: three spring bones down its length (chars.js lets it trail and settle)."""
    y0 = prof_at(B, 1.36)[1] + prof_at(B, 1.36)[2] + 0.03
    zs = [z0, z0 - (z0 - z1) * 0.3, z0 - (z0 - z1) * 0.65, z1]
    b1 = bone(B, "sp_cape_1", (0, y0, zs[0]), "chest")
    b2 = bone(B, "sp_cape_2", (0, y0 + 0.03, zs[1]), "sp_cape_1")
    b3 = bone(B, "sp_cape_3", (0, y0 + 0.05, zs[2]), "sp_cape_2")
    names = ["chest", b1, b2, b3]

    def wf(p):
        k = max(0.0, min(1.0, (z0 - p.z) / (z0 - z1))); q = 0.25 + k * 3.0
        i = min(2, int(q)); t = q - i
        return {names[i]: 1 - t, names[i + 1]: t} if q < 3 else {b3: 1.0}

    def fn(u, v):
        k = 1 - v; x_ = u * 2 - 1; wd = hw * (0.80 + 0.62 * k ** 0.8)
        rp = 0.030 * k ** 0.8 * cos(x_ * 9.5) + 0.012 * k * cos(x_ * 21 + 1)
        x = -x_ * wd
        y = y0 + 0.02 + 0.085 * k - 0.105 * abs(x_) ** 2.2 * (1 - 0.55 * k) + rp
        return (x, y, z0 + (z1 - z0) * k + 0.018 * sin(x_ * 7) * k - 0.03 * abs(x_) * (1 - k))
    ln = lining or tone(c, 0.55); nv = 10
    fold = lambda u, v: cos((u * 2 - 1) * 9.5) * (1 - v) ** 0.8
    patch(fn, 18, nv, lambda u, v: tone(trim_c if v < 0.12 or u < 0.03 or u > 0.97 else c, 1 + 0.30 * fold(u, v)), thick=0.011, w=wf, t=lambda u, v: v < 0.12, inner=ln)
    with trim():
        pipe([fn(i / 12, 0.985) for i in range(13)], 0.015, trim_c, seg=6, w="chest")
        for s in (0.04, 0.96):
            p = fn(s, 0.99); ell((p[0], p[1] - 0.012, p[2]), (0.03, 0.022, 0.03), trim_c, m="metal", w="chest", seg=8, rings=5)


def nametag(B, x=0.1, z=1.27, c="white", top="red"):
    y = front_y(B, z, x, 0.03)
    with at(T((x, y, z), (0, 0, x * 90))):
        rbox((0.092, 0.012, 0.058), (0, 0, 0), c, r=0.005, w="chest", m="gloss")
        rbox((0.094, 0.013, 0.020), (0, -0.001, 0.0195), top, r=0.004, w="chest", m="gloss")
        rbox((0.055, 0.004, 0.007), (-0.006, -0.007, -0.004), "charcoal", r=0, w="chest")
        rbox((0.040, 0.004, 0.006), (-0.012, -0.007, -0.017), "grey", r=0, w="chest")


def badge(B, x=0.1, z=1.27, c="gold", r=0.04, off=0.03):
    """A stamped star on a shield."""
    y = front_y(B, z, x, off)
    with at(T((x, y, z), (0, 0, x * 90)), "chest"):
        prism([(-r, r * 0.9), (0, r * 1.15), (r, r * 0.9), (r * 0.92, -r * 0.3), (0, -r * 1.25), (-r * 0.92, -r * 0.3)], 0.016, c, bevel=0.005, m="metal", edge=tone(c, 1.3))
        st = []
        for i in range(10):
            a = pi / 2 + i * pi / 5; q = r * (0.62 if i % 2 == 0 else 0.27); st.append((cos(a) * q, sin(a) * q))
        with at(T((0, -0.009, 0))):
            prism(st, 0.008, tone(c, 1.5), m="metal")


def strap(B, x0, x1, c="leather_d", r=0.016, z0=0.98, z1=1.43, back=True, buckle="brass", off=0.005):
    """A strap from (x0, z0) at the front, over the shoulder at x1, optionally down the back."""
    pts, ws = [], []
    for i in range(7):
        t = i / 6
        z = z0 + (z1 - z0) * t
        x = x0 + (x1 - x0) * t
        pts.append((x, front_y(B, z, x, 0.02), z)); ws.append(torso_w(z))
    if back:
        pts.append((x1, 0.0, z1 + 0.04)); ws.append("chest")
        for i in range(6, -1, -1):
            t = i / 6
            z = z0 + (z1 - z0) * t
            x = x0 + (x1 - x0) * t
            pts.append((x, -front_y(B, z, x, 0.02) + 2 * prof_at(B, z)[2], z)); ws.append(torso_w(z))
    n_ = 7
    if back:
        pts = pts[:n_] + [(x1 * 0.98, -0.06, z1 + 0.05), (x1 * 0.96, 0.05, z1 + 0.05)] + pts[n_ + 1:]; ws = ws[:n_] + ["chest", "chest"] + ws[n_ + 1:]
    pts = lay(B, pts, off)
    ribbon(pts, r * 1.25, c, w=ws, m="leather", thick=0.010)
    if buckle:
        p = Vector(pts[4]); d = (Vector(pts[5]) - Vector(pts[3])).normalized()
        with at(T((p.x, p.y - 0.012, p.z), (0, math.degrees(math.atan2(d.x, d.z)), 0)), "chest"):
            q = r * 1.9
            pipe([(-q, 0, -q * 0.8), (q, 0, -q * 0.8), (q, 0, q * 0.8), (-q, 0, q * 0.8)], 0.0055, buckle, seg=5, m="metal", closed=True)


# ------------------------------------------------------------------ props (hold frame: +Z up, -Y forward)
def stick(z0, z1, r, c, m="cloth", seg=8, r1=None, caps="rr", knots=0):
    """A haft: slightly uneven, lighter where hands have rubbed it."""
    r1 = r if r1 is None else r1
    if abs(z1 - z0) < 0.25 or m != "cloth":
        return loft([R(z0, r, c=tone(c, 0.85)), R(z0 + (z1 - z0) * 0.5, (r + r1) / 2, c=tone(c, 1.1)), R(z1, r1, c=c)], seg=seg, m=m, caps=caps)
    n = max(4, int(abs(z1 - z0) / 0.12)); rs = []
    for i in range(n + 1):
        t = i / n; k = 1 + 0.07 * sin(i * 2.7) + (0.16 if knots and i % 4 == 2 else 0)
        z = z0 + (z1 - z0) * t
        rs.append(R(z, (r + (r1 - r) * t) * k, c=tone(c, (1.12 if abs(z) < 0.2 else 0.88) * (1 + 0.10 * sin(i * 4.1))), x=0.004 * sin(i * 1.9), y=0.004 * cos(i * 2.3)))
    loft(rs, seg=seg, m=m, caps=caps)


def wraps(z0, z1, r, c, n=6, m="leather"):
    """A grip bound with a strip of leather."""
    rs = []
    for i in range(n):
        z = z0 + (z1 - z0) * i / n; h = (z1 - z0) / n
        rs += [R(z + h * 0.08, r * 0.9, c=tone(c, 0.6)), R(z + h * 0.35, r * 1.08, c=tone(c, 1.15)), R(z + h * 0.8, r * 1.04, c=c)]
    loft(rs, seg=8, m=m, caps="ff")


def ferrule(z, h, r, c="iron", m="metal", seg=10):
    loft([R(z - h / 2 - 0.003, r * 0.86, c=tone(c, 0.6)), R(z - h / 2, r, c=c), R(z, r * 1.07, c=tone(c, 1.3)), R(z + h / 2, r, c=c), R(z + h / 2 + 0.003, r * 0.86, c=tone(c, 0.6))], seg=seg, m=m, caps="ff")


def box_cutter(c="orange"):
    with at(T((0, 0, 0), (0, 0, -90))):
        prism([(-0.022, -0.072), (0.020, -0.078), (0.027, -0.03), (0.021, 0.03), (0.027, 0.085), (0.020, 0.110), (-0.020, 0.110), (-0.026, 0.085), (-0.021, 0.0)], 0.032, c, bevel=0.007, m="gloss", edge=tone(c, 1.3))
        for z in (-0.045, -0.025, -0.005):
            rbox((0.010, 0.035, 0.008), (0.020, 0, z), tone(c, 0.5), r=0.002)
        rbox((0.016, 0.040, 0.030), (-0.004, 0, 0.060), "grey_d", r=0.005, m="metal")
        prism([(-0.018, 0.105), (0.018, 0.105), (0.018, 0.150), (-0.018, 0.212)], 0.007, "steel", bevel=0.0025, m="metal", edge="white")
        prism([(-0.0185, 0.128), (0.018, 0.120), (0.018, 0.123), (-0.0185, 0.131)], 0.0085, "steel_d", m="metal")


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


def carton(size, open_=False, label="red", c="card"):
    """A shipping carton about the origin (front -Y): dented board, taped seam, printed label and this-way-up arrows."""
    w, d, h = size[0] / 2, size[1] / 2, size[2] / 2
    f = F.box_((0, 0, 0), (w, d, h), 0.012)
    dent = lambda P: 0.012 * (noise(P, 7, 9) - 0.5) - 0.010 * F.bell(P[:, 2], -h * 0.3, 0.05) * F.smooth(0.55, 0.9, noise(P, 5, 3))
    clay(F.bump(f, dent), (-w - 0.03, -d - 0.03, -h - 0.03), (w + 0.03, d + 0.03, h + 0.03), F.dye(c, dent, 0.010, mott=0.2, seed=5, z0=-h, z1=h, low=0.78), h=0.014, tris=150)
    if open_:
        for s in (1, -1):
            patch(lambda u, v, s=s: ((u - 0.5) * s * -2 * w * 0.98, s * (d + 0.10 * v), h - 0.004 + 0.045 * v + 0.012 * sin(u * 5)), 3, 1, lambda u, v: tone(c, 1.1), thick=0.010, inner=tone(c, 0.7))
        rbox((w * 1.86, d * 1.8, 0.01), (0, 0, h - 0.012), tone(c, 0.35), r=0)
    else:
        rbox((w * 2.02, 0.055, h * 2.03), (0, 0, 0), "#e8d6a8", r=0.004, m="gloss")
    rbox((min(0.13, w * 0.8), 0.006, 0.085), (w * 0.42, -d - 0.003, -h * 0.05), "white", r=0)
    rbox((min(0.13, w * 0.8), 0.008, 0.026), (w * 0.42, -d - 0.003, -h * 0.05 + 0.030), label, r=0)
    rbox((min(0.09, w * 0.6), 0.008, 0.012), (w * 0.38, -d - 0.003, -h * 0.05 - 0.018), "#4a4450", r=0)
    for k in (-0.62, -0.36):                       # arrows
        prism([(k * w - 0.008, -h * 0.35), (k * w + 0.008, -h * 0.35), (k * w + 0.008, h * 0.05), (k * w + 0.024, h * 0.05), (k * w, h * 0.35), (k * w - 0.024, h * 0.05), (k * w - 0.008, h * 0.05)], d * 2 + 0.010, "#6a4a2a", bevel=0)


@model("hero_bouncer")
def _():
    B = body(h=1.07, sw=1.4, bulk=1.22, limb=1.32, hand=1.25, foot=1.18, neck=1.4, jaw=1.25, skin=HERO, shirt="steel", shirt_m="metal",
             sleeve="steel_d", sleeve_len="elbow", fore="steel", fore_m="metal", glove="steel_d", glove_m="metal", pants="steel_d", pants_m="metal",
             boots="steel", boots_m="metal", boot_top=0.36, sole="iron", cap=("charcoal", "grey_l"))
    face(B, brow=-9, brow_c="hair_black", nose=1.2, nose_w=1.2, jaw=1.22, chin=1.3, heavy=1.3, stubble=0.35, mouth="line")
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
            torus(0.1 - i * 0.004, 0.026, "red" if i != 1 else "red_d", (-0.31, 0.02, 0.93 - i * 0.042), rot=(0, 80, 0), seg=10, tseg=5)
        for z in (0.0, 0.10):         # its two brass hooks
            with at(T((-0.335, -0.085, 0.90 - z), (0, 20, 0))):
                loft([R(-0.045, 0.020, c="gold_d"), R(-0.02, 0.032, c="gold"), R(0.02, 0.032, c="gold"), R(0.04, 0.014, c="gold_d")], seg=7, m="metal", caps="rr")
    helm_plate(B, "steel", "steel_d", crest="red")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the club
        loft([R(-0.12, 0.034, c="wood_d"), R(-0.09, 0.027), R(0.08, 0.03, c="leather_d"), R(0.1, 0.038, c="wood"), R(0.48, 0.078, c="wood_l"), R(0.6, 0.084, c="wood")], seg=10, caps="rr")
        with trim():
            for z in (0.3, 0.5):
                loft([R(z - 0.022, 0.006 + 0.04 + (z - 0.1) * 0.105, c="steel_d"), R(z + 0.022, 0.006 + 0.04 + (z + 0.02 - 0.1) * 0.105)], seg=10, m="metal", caps="ff")
        for i in range(6):
            a = i * pi / 3
            ell((cos(a) * 0.082, sin(a) * 0.082, 0.4 + (i % 2) * 0.14), 0.022, "steel", m="metal", seg=6, rings=4)
    with at(B.hold["L"], "hand_L"), part("prop_off"), reg("off_hand"):   # the tower shield is the club's own front door
        def door(u, v, z0=-0.45, z1=0.53, off=0.0):
            a = radians(-125 + 70 * u); r_ = 0.5 + off
            return (cos(a) * r_, 0.36 + sin(a) * r_, 0.06 + z0 + (z1 - z0) * v + (0.030 * (1 - (2 * u - 1) ** 2) if v > 0.9 else 0.0))
        for k in range(5):                                       # five oak planks, each its own tone, with a gap between
            u0, u1 = k / 5 + 0.006, (k + 1) / 5 - 0.006; cc = ("wood", "#9a6638", "#84552e", "#a06c3c", "wood")[k]
            patch(lambda u, v: door(u0 + (u1 - u0) * u, v, off=-0.012), 2, 3, lambda u, v: tone(cc, 0.86 + 0.2 * v), thick=0.026, m="cloth")
        for z0, z1 in ((-0.47, -0.37), (0.43, 0.54)):              # iron straps top and bottom
            with trim():
                patch(lambda u, v: door(u, v, z0, z1), 7, 1, "steel", thick=0.026, m="metal")
        patch(lambda u, v: door(u, v, -0.035, 0.035), 7, 1, "steel_d", thick=0.022, m="metal")
        for u in (0.1, 0.9):
            for z in (-0.42, 0.0, 0.485):
                p = door(u, 0.0, z, z, 0.024)
                ell(p, 0.021, "steel", m="metal", seg=6, rings=4)
        with at(T((0, -0.168, 0.06), (90, 0, 0))):                 # the boss: NO ENTRY
            with trim():
                loft([R(-0.01, 0.142, c="gold_d"), R(0.022, 0.146, c="gold"), R(0.034, 0.130, c="gold")], seg=16, m="metal", caps="nf")
            loft([R(0.030, 0.124, c="red_d"), R(0.050, 0.112, c="red"), R(0.056, 0.05, c="#e0463c")], seg=16, m="gloss", caps="nf")
            rbox((0.155, 0.046, 0.022), (0, 0, 0.058), "white", r=0.008, m="gloss")
    return B


@model("hero_hexer")
def _():
    B = body(h=1.1, sw=0.86, bulk=0.9, limb=0.86, skin=HERO, shirt="purple", pants="purple_d", boots="purple_d", toe=1.3, neck=0.9, torso_tris=300, leg_k=0.3, robe=True, cap=("purple", "gold"))
    face(B, brow=-8, brow_c="purple_d", nose=0.95, cheek=0.85, gaunt=0.7, iris="#c89a20", mouth="line")
    coat(B, "purple", bot=0.1, flare=0.11, trim="gold", low_c="purple")
    garment(B, (0.17, 0.19, 0.24, 0.42, 0.62, 0.80, 0.90, 1.0, 1.12, 1.24), 270 - 19, 270 + 19, 0.036, lambda z: "gold" if z < 0.2 else "purple_d", seg=6, thick=0.010, fold=pleats(9, 0.016, 0.1, 0.97, 0.8),
            flare=lambda z: 0.11 * max(0.0, (0.9 - z) / 0.8), front=lambda z: thigh_out(B) * max(0.0, min(1.0, (1.0 - z) / 0.16)), region="chest", edge_c="gold_d")      # the stole
    hood(B, "purple", "#1c1030", tip=0.25, trim="gold")
    belt(B, "gold_d", z=1.0, h=0.05, buckle="gold", off=0.026)
    # mantle over the shoulders
    with reg("chest"):
        loft([R(1.262, 0.272, 0.206, "gold", w="chest", t=True), R(1.31, 0.262, 0.198, "gold", t=True), R(1.316, 0.258, 0.195, "purple", t=False), R(1.39, 0.2, 0.15, "purple"), R(1.42, 0.10, 0.09, "purple")], seg=16, n=2.4, caps="ff")
    for n in "LR":
        cuff(B, n, "purple", r=0.105, h=0.12)
        cuff(B, n, "gold", r=0.108, h=0.012, zoff=-0.004)
    with at(None, "hips"):   # a pouch, and curses written on price tags
        rbox((0.10, 0.075, 0.11), (0.19, -0.13, 0.93), "leather", r=0.02, m="leather")
        rbox((0.105, 0.08, 0.05), (0.19, -0.133, 0.965), "leather_d", r=0.015, m="leather")
        ell((0.19, -0.176, 0.945), (0.012, 0.008, 0.012), "gold", m="metal", seg=6, rings=4)
    for x, z, c_, rz, ln in ((-0.155, 0.80, "yellow", 9, 0.17), (-0.085, 0.775, "white", -4, 0.20), (-0.215, 0.83, "orange", 18, 0.14)):
        y = front_y(B, 0.9, x, 0.075 + 0.02 * (0.98 - z) * 5)
        with at(T((x, y, z), (7, rz, x * 60)), lambda p: skirt_w(p)):
            prism([(-0.038, -ln / 2), (0.038, -ln / 2), (0.038, ln / 2 - 0.025), (0.015, ln / 2), (-0.015, ln / 2), (-0.038, ln / 2 - 0.025)], 0.010, c_, bevel=0.003, edge=tone(c_, 0.8))
            rbox((0.046, 0.004, 0.030), (0, -0.007, 0.0), "red_d", r=0); rbox((0.050, 0.004, 0.010), (0, -0.007, -ln * 0.28), "#4a4450", r=0)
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
    face(B, brow=-4, mouth="line", iris="#4a7a3a", freckles=True)
    hair(B, "short", "hair_brown", hat=True)
    with at(B.headM, "head"), part("hat"):          # a pencil behind the ear
        with at(T((-0.182, -0.03, 0.035), (76, 0, 8))):
            loft([R(-0.09, 0.011, c="pink"), R(-0.07, 0.012, c="steel"), R(-0.06, 0.012, c="yellow"), R(0.07, 0.012, c="yellow"), R(0.105, 0.002, c="#3a2a1a")], seg=6, caps="fp", m="gloss")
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
        with at(T((0, 0.33, 1.2), (0, 0, 180))):
            carton((0.46, 0.3, 0.4))
        with at(T((0.01, 0.33, 1.49), (0, 0, 189))):
            carton((0.38, 0.25, 0.18), label="blue", c="card_d")
        for x in (-0.15, 0.15):                       # lashed to the frame
            rbox((0.030, 0.325, 0.425), (x, 0.33, 1.2), "leather_d", r=0.006, m="leather")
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
    B = body(h=0.95, sw=0.98, bulk=1.13, belly=0.045, hipw=1.12, torso_tris=360, leg_k=0.3, robe=True, skin=HERO, shirt="red", pants="#8e9ab0", boots="brown", boot_top=0.2, head=1.05, cap=("red", "cream"))
    face(B, brow=7, brow_c="hair_grey", mouth="smile", blush=True, nose=0.95, cheek=1.2, lip=0.8, iris="#4a6a9a", open_=0.95)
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
             sleeve_len="short", pants="charcoal", boots="#2c2a30", boot="riding", boot_top=0.38, cap=("blood", "white"), legband=True, torso_tris=480)
    face(B, brow=-14, brow_c="hair_black", nose=1.25, nose_w=1.2, jaw=1.15, chin=1.25, cheek=1.1, stubble=0.45, iris="#7a4a22", heavy=1.25)
    beard(B, "hair_black", chin=False, big=1.35)
    hair(B, "short", "hair_black", hat=True)
    with at(B.headM, "head"), part("hat"):   # the paper hat: a folded garrison cap, creased, with a red stripe
        with at(T((0.0, 0.012, 0.098), (-7, 0, 4))):
            def cap_(u, v):
                a = 2 * pi * u; q = 0.004 * sin(a * 7) * v
                rx = 0.178 - 0.040 * v + q; ry = 0.190 - 0.010 * v
                return (rx * cos(a), ry * sin(a), 0.140 * v + 0.022 * v * abs(sin(a)) ** 3)
            for v0, v1, cc in ((0.0, 0.14, "white"), (0.14, 0.36, "red"), (0.36, 1.0, "white")):
                patch(lambda u, v: cap_(u, v0 + (v1 - v0) * v), 18, 3 if v1 == 1.0 else 1, lambda u, v: tone(cc, 1.02 - 0.12 * (abs(sin(u * 44)) < 0.25)), thick=0.007, wrap=True, back=v1 == 1.0, inner=tone("apron_d", 0.8))
            def lid(u, v):                       # the crown, pressed in along the middle
                p = cap_(u, 0.985); k = 1 - v
                return (p[0] * k * 0.985, p[1] * (0.30 + 0.70 * k) * 0.985, p[2] - 0.014 * sin(pi * min(1.0, v * 1.5)) + 0.012 * v)
            patch(lid, 18, 3, lambda u, v: tone("white", 0.98 - 0.22 * v), thick=0.004, wrap=True, back=False)
    apron(B, "white", top=1.35, bot=0.42, hw=62, bib_hw=42, strap="apron_d", hem="#cdbf9e",
          stains=((0.075, 1.13, 0.058, "#8c1a1c"), (-0.11, 1.205, 0.030, "#a82428"), (0.03, 0.62, 0.062, "#8c1a1c"), (0.15, 0.70, 0.032, "#a82428"), (-0.13, 0.56, 0.036, "#a82428")))
    with part("shoulders"):
        pauldron(B, "L", "steel_d", r=(0.15, 0.155, 0.112), dz=0.045, rim="steel")
        pauldron(B, "R", "leather", r=(0.112, 0.118, 0.075), dz=0.03, rim="leather_d", m="cloth", layers=1)
    strap(B, -0.18, 0.19, "leather_d", r=0.021, z0=1.0, z1=1.43, off=0.020)
    for n in "LR":
        cuff(B, n, "leather", r=0.12, h=0.115, zoff=0.012)
    bone(B, "sp_links", (-0.1, -0.16, 0.95), "hips")
    with at(None, "sp_links"):   # a string of sausages, twisted and tied
        k0 = thigh_out(B)
        for i in range(4):
            a = radians(-152 + i * 21)
            rx_, ry_, yc_ = prof_at(B, 0.9)
            x, y = cos(a) * (rx_ + 0.065), yc_ + sin(a) * (ry_ + 0.068 + k0 * 0.6)
            z = 0.835 - (i % 2) * 0.05
            with at(T((x, y, z), (0, 14 - i * 10, 0))):
                loft([R(-0.082, 0.010, c="#8c3a30"), R(-0.070, 0.030, c="#b04a3c"), R(-0.03, 0.041, c="#d9705c"), R(0.03, 0.040, c="#e08068"), R(0.068, 0.028, c="#c05a48"), R(0.080, 0.010, c="#8c3a30")], seg=8, caps="pp", m="gloss")
    belt(B, "leather_d", z=0.975, h=0.056, buckle="steel", off=0.034)
    helm_plate(B, "steel_d", "iron", crest="blood")
    with at(B.hold["R"], "hand_R"), part("prop_main"), reg("main_hand"):   # the cleaver-axe
        stick(-0.5, 0.92, 0.025, "wood", knots=1)
        wraps(-0.16, 0.14, 0.029, "leather_d", n=6)
        with trim():
            for z in (-0.5, 0.36, 0.91):
                ferrule(z, 0.055, 0.034, "iron")
        with at(T((0, 0, 0), (0, 0, -90))):          # the blade: a nicked, belly-curved edge and the butcher's hole
            prism([(0.0, 0.42), (0.10, 0.43), (0.33, 0.375), (0.375, 0.44), (0.398, 0.55), (0.392, 0.60), (0.404, 0.63), (0.405, 0.75), (0.392, 0.87), (0.345, 0.945), (0.20, 0.915), (0.0, 0.885)], 0.034, "steel", bevel=0.015, m="metal", edge="#eef3f8")
            prism([(0.0, 0.45), (0.045, 0.46), (0.045, 0.85), (0.0, 0.86)], 0.052, "steel_d", bevel=0.010, m="metal", edge="steel")
            prism([(-0.15, 0.575), (-0.10, 0.60), (0.0, 0.53), (0.0, 0.77), (-0.10, 0.70), (-0.15, 0.71)], 0.038, "steel_d", bevel=0.011, m="metal", edge="steel")
            for z in (0.50, 0.655, 0.81):
                ell((0.022, 0, z), (0.014, 0.034, 0.014), "gold_d", m="metal", seg=6, rings=4)
            with at(T((0.31, 0, 0.86), (90, 0, 0))):
                loft([R(-0.0185, 0.026, c="#17171c"), R(0.0185, 0.026, c="#17171c")], seg=8, caps="ff", m="gloss")
    return B


@model("hero_shift_lead")
def _():
    B = body(h=1.05, sw=1.22, bulk=1.1, limb=1.15, hand=1.1, foot=1.1, skin=HERO, shirt="steel", shirt_m="metal", sleeve="steel_d", sleeve_len="elbow",
             fore="steel", fore_m="metal", glove="uniform_d", pants="steel_d", pants_m="metal", boots="steel", boots_m="metal", boot_top=0.37, sole="iron",
             cap=("uniform", "gold"))
    face(B, brow=-4, mouth="smile", stubble=0.4, iris="#3a8a80", jaw=1.08, chin=1.1)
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
    B = body(h=0.97, sw=0.92, bulk=0.9, limb=0.9, skin=HERO, shirt="#41405c", pants="#2f3038", glove="#26262c", boots="#5a5a74", sole="white", boot="sneaker", boot_top=0.2,
             cap=("hood", "hood_l"), legband=True)
    face(B, brow=-7, brow_c="hair_black", nose=0.72, ears=False, iris="#5a8a9a", cheek=0.9)
    hood(B, "#41405c", "#15151f", tip=0.0, trim="#6a688a")
    with at(B.headM, "head"):   # the scarf over nose and mouth, folded, knotted behind
        def scarf(u, v):
            a = radians(-90 + (u - 0.5) * 232); q = 0.006 * sin(v * 15 + 2.2 * cos(a * 2))
            rx = 0.156 - 0.022 * (1 - v) + q; ry = 0.190 - 0.016 * (1 - v) + q + 0.024 * max(0.0, -sin(a)) ** 6 * v
            return (rx * cos(a), ry * sin(a) + 0.004, -0.178 + (0.150 + 0.022 * max(0.0, -sin(a)) ** 5) * v)
        patch(scarf, 14, 5, lambda u, v: tone("wine", (0.80 + 0.5 * v) * (1.0 + 0.16 * sin(v * 15))), thick=0.010, back=False)
    for s in (1, -1):           # drawstrings with metal tips
        y1, y2 = front_y(B, 1.36, s * 0.05, 0.022), front_y(B, 1.20, s * 0.055, 0.020)
        pipe([(s * 0.045, y1, 1.385), (s * 0.052, y1 - 0.004, 1.30), (s * 0.055, y2 - 0.004, 1.20)], 0.008, "cream", seg=4, w="chest")
        ell((s * 0.055, y2 - 0.004, 1.185), (0.010, 0.010, 0.022), "steel", m="metal", seg=5, rings=4, w="chest")
    with reg("chest"):
        pk(B, 0.0, 1.06, 0.135, 0.125, "#4c4b6a", "#5c5a7c", off=0.016)                        # hoodie pouch
    belt(B, "#23232c", z=0.955, h=0.034, buckle="steel_d", off=0.014)
    for x, z, c_, rz in ((0.155, 1.27, "white", -14), (-0.11, 0.86, "yellow", 12)):       # price tags nobody removed
        y = front_y(B, max(z, 0.9), x, 0.040)
        with at(T((x, y, z), (6, rz, x * 70)), "chest" if z > 1.1 else "hips"):
            prism([(-0.030, -0.048), (0.030, -0.048), (0.030, 0.026), (0.012, 0.048), (-0.012, 0.048), (-0.030, 0.026)], 0.010, c_, bevel=0.003, edge=tone(c_, 0.8))
            rbox((0.036, 0.004, 0.016), (0, -0.007, -0.006), "red", r=0)
    pack_bone(B, (0.02, 0.14, 1.3))
    with at(None, "sp_pack"):   # the swag bag: lumpy, tied, a loaf and a candlestick looking out
        bag = F.soft(0.05, F.SE((0.03, 0.25, 1.10), (0.185, 0.150, 0.19)), F.SE((-0.04, 0.28, 1.04), (0.15, 0.13, 0.13)), F.cone((0.02, 0.22, 1.24), (0.02, 0.20, 1.40), 0.11, 0.045), F.SE((0.02, 0.20, 1.44), (0.085, 0.070, 0.035)))
        fold = lambda P: 0.010 * F.ridge(np.arctan2(P[:, 1] - 0.24, P[:, 0] - 0.02) * 6 + 2 * noise(P, 5, 3)) * F.bell(P[:, 2], 1.36, 0.13)
        clay(F.bump(bag, fold), (-0.24, 0.04, 0.84), (0.27, 0.46, 1.52), F.dye("tan", fold, 0.010, mott=0.3, seed=4, z0=0.9, z1=1.2, low=0.7), h=0.012, tris=520)
        torus(0.055, 0.017, "rope", (0.02, 0.205, 1.385), seg=9, tseg=4)
        with at(T((0.03, 0.402, 1.09), (90, 0, 180))):                  # a store logo, badly painted out
            loft([R(-0.01, 0.075, c="hood"), R(0.010, 0.070, c="hood")], seg=9, caps="nf")
        with at(T((0.10, 0.16, 1.40), (12, 24, 0))):
            loft([R(0.0, 0.034, c="#b9803c"), R(0.13, 0.036, c="#dca458"), R(0.17, 0.02, c="#e8bd74")], seg=7, caps="nr")
        with at(T((-0.05, 0.17, 1.42), (6, -20, 0))):
            loft([R(0.0, 0.012, c="gold_d"), R(0.10, 0.012, c="gold"), R(0.11, 0.030, c="gold"), R(0.125, 0.030, c="gold")], seg=7, m="metal", caps="nf")
            loft([R(0.125, 0.013, c="cream"), R(0.18, 0.012, c="cream")], seg=6, caps="nr")
    strap(B, -0.14, 0.16, "rope", r=0.014, z0=1.0, z1=1.42, back=False, off=0.016)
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
    face(B, brow=-5, brow_c="hair_black", mouth="line", nose=1.1, nose_w=0.85, jaw=0.92, cheek=0.9, gaunt=0.55, iris="#3a5a7a")
    hair(B, "slick", "hair_black")
    glasses(B, "black", lens="#d8f4ff", square=True)
    with at(B.headM, "head"), part("hat"):   # the green eyeshade
        loft([R(0.084, 0.176, 0.186, "green_d", y=0.008), R(0.090, 0.182, 0.192, "green", y=0.008), R(0.116, 0.178, 0.188, "green", y=0.008), R(0.122, 0.168, 0.178, "green_d", y=0.008)], seg=16, caps="nn")
        def bill(u, v):
            a = radians(-90 + (u - 0.5) * 128)
            return (cos(a) * (0.178 + 0.030 * v), sin(a) * (0.186 + 0.088 * v * max(0.0, -sin(a)) ** 1.5) + 0.008, 0.106 - 0.004 * v)
        patch(lambda u, v: bill(1 - u, v), 10, 3, lambda u, v: tone("#2fae5e", 0.7 + 0.5 * v), thick=0.009, m="gloss", inner="#5fd48a")
    garment(B, (0.99, 0.90, 0.80), 270 + 12, 630 - 12, 0.022, "charcoal", seg=14, flare=lambda z: (0.99 - z) * 0.12, fold=pleats(6, 0.006, 0.8, 0.99), region="chest")    # jacket skirt
    garment(B, (1.43, 1.30, 1.18, 1.08), 270 - 20, 270 + 20, 0.006, "white", seg=4, region=None)                       # shirt front
    bone(B, "sp_tie", (0, front_y(B, 1.38, 0, 0.024), 1.38), "chest")
    with at(T((0, front_y(B, 1.25, 0, 0.024), 0))):   # tie: knotted at the collar, the blade swings
        wt = lambda p: {"chest": 1.0} if p.z > 1.35 else {"sp_tie": 1.0}
        prism([(-0.024, 1.352), (0.024, 1.352), (0.036, 1.405), (-0.036, 1.405)], 0.030, "red", bevel=0.008, w="chest", edge="#e8564c")
        prism([(-0.020, 1.36), (0.020, 1.36), (0.044, 1.13), (0.0, 1.075), (-0.044, 1.13)], 0.014, "red", bevel=0.004, w=wt, edge="#e8564c")
        for z in (1.30, 1.23, 1.16):                 # stripes
            hw = 0.022 + (1.36 - z) * 0.10
            prism([(-hw, z - 0.020), (-hw, z - 0.004), (hw, z + 0.020), (hw, z + 0.004)], 0.018, "gold", bevel=0, w=wt)
    for s in (1, -1):         # notched lapels lying on the jacket
        def lapel(u, v, s=s):
            t = v; x0 = 0.020 + 0.055 * t ** 0.8; wd = (0.030 + 0.062 * t) * (1.0 if t < 0.93 else 0.75)
            x = x0 + wd * (u if s > 0 else 1 - u); z = 1.02 + 0.40 * t - 0.02 * (x - x0) / wd * (t > 0.8)
            return (s * x, front_y(B, z, x, 0.020 + 0.008 * sin(pi * (x - x0) / wd)), z)
        patch(lapel, 3, 7, lambda u, v: "charcoal_d" if 0.05 < u < 0.95 else "#5a6478", thick=0.010, w=lambda p: torso_w(p.z), back=False)
    with reg("chest"):
        for z in (1.045, 0.985):
            ell((0.052, front_y(B, max(z, 0.99), 0.052, 0.030), z), (0.014, 0.009, 0.014), "gold", m="metal", seg=6, rings=4, w=torso_w(z))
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
    B = body(low_ears=True, h=1.0, sw=1.0, skin=HERO, shirt="blue", pants="khaki", boots="brown", boot_top=0.2, cap=("yellow", "red"), legband=True)
    face(B, brow=8, brow_c="hair_red", mouth="smile", blush=True, freckles=1.0, iris="#3a8a5a", cheek=1.15)
    hair(B, "curly", "hair_red", hat=True)
    with part("hat"):
        brimhat(B, "#f3e2a4", band="red", brim=0.25, cr=0.15, ch=0.105, z=0.13, top=1.0, tilt=(-6, 0, 4), straw=True)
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
    with at(B.hold["L"], "hand_L"), part("flyers"):   # a stack of flyers (chars.js puts it away with the megaphone)
        with at(T((0, -0.04, 0.09), (-30, 0, 0))):
            rbox((0.16, 0.22, 0.03), (0, 0, 0), "white", r=0.005)
            rbox((0.12, 0.05, 0.006), (0, -0.05, 0.016), "red", r=0.002)
            rbox((0.12, 0.012, 0.006), (0, 0.02, 0.016), "grey", r=0.002)
            rbox((0.1, 0.012, 0.006), (-0.01, 0.05, 0.016), "grey", r=0.002)
    return B


@model("hero_wrangler")
def _():
    B = body(low_ears=True, h=1.03, sw=1.1, bulk=1.04, limb=1.05, skin=HERO, shirt="#b5533a", sleeve="coat", pants="denim", glove="leather", boots="leather_d", boot_top=0.36, torso_tris=460,
             cap=("brown", "cream"), legband=True)
    face(B, brow=-7, brow_c="hair_brown", mouth="line", stubble=0.7, iris="#5a7a8a", nose=1.1, cheek=1.05)
    beard(B, "hair_brown", chin=False, big=1.2)
    hair(B, "short", "hair_brown", hat=True)
    with part("hat"):
        brimhat(B, "brown", band="cream", brim=0.33, cr=0.15, ch=0.17, z=0.1, squash=1.1, top=0.8, pinch=0.8, tilt=(-11, 0, 0), brim_c="brown")
    coat(B, "coat", top=1.44, bot=0.3, flare=0.085, gap=52, trim="coat_d", off=0.022)
    collar(B, "coat_d", z=1.43, r=0.125, h=0.055, gap=90, tilt=0.04)
    belt(B, "leather_d", z=0.955, h=0.055, buckle="gold")
    def kerchief(u, v):       # a neckerchief, its point down the front
        a = radians(-90 + (u - 0.5) * 300); fr = max(0.0, -sin(a)) ** 3
        rr = 0.112 + 0.036 * (1 - v) + 0.006 * sin(a * 9 + v * 4)
        z = 1.515 - (1 - v) * (0.055 + 0.135 * fr)
        x, y = cos(a) * rr * 1.06, sin(a) * rr
        return (x, min(y, front_y(B, min(z, 1.42), x, 0.042)) if fr > 0.12 and z < 1.45 else y, z)
    patch(kerchief, 16, 5, lambda u, v: "cream" if v < 0.05 else tone("red", 0.85 + 0.3 * v + 0.12 * sin(u * 60)), thick=0.009, w=lambda p: "neck" if p.z > 1.47 else "chest", back=False)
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
    face(B, brow=6, mouth="smile", blush=True, iris="#5a8a4a", nose=0.85, cheek=1.1)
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
    hair(B, "short", "hair_black", hat=True)
    ballcap(B, "uniform", brim="uniform_d", logo="visor")
    belt(B, "black", z=1.0, h=0.14, buckle="grey", off=0.016)
    for x in (-0.12, 0.12):
        strap(B, x, x * 1.3, "black", r=0.02, z0=1.05, z1=1.425)
    nametag(B, 0.105, 1.3)
    collar(B, "uniform_d", z=1.44, r=0.105, h=0.03, gap=70)
    with at(None, "chest"):   # the box he carries
        with at(T((0, -0.36, 1.08))):
            carton((0.46, 0.34, 0.3), open_=True)
            for x, y, c_ in ((-0.13, -0.07, "red"), (-0.02, -0.08, "green"), (0.10, -0.06, "yellow"), (-0.08, 0.06, "blue"), (0.05, 0.05, "red")):
                loft([R(0.10, 0.045, x=x, y=y, c=c_), R(0.165, 0.045, x=x, y=y, c=c_), R(0.171, 0.041, x=x, y=y, c="steel")], seg=8, m="gloss", caps="nf")
    return B


@model("staff_janitor")
def _():
    B = body(h=0.98, sw=1.0, bulk=1.06, belly=0.03, skin="skin", shirt="#4d6cb8", pants="#4d6cb8", glove="yellow", glove_m="gloss", boots="black", boots_m="gloss", boot_top=0.3, cap=("#5a6478", "yellow"))
    face(B, brow=4, brow_c="hair_grey", nose=1.3, nose_w=1.15, gaunt=0.4, stubble=0.5, iris="#5a7a9a", open_=0.85)
    beard(B, "hair_grey", chin=False, big=1.3)
    hair(B, "short", "hair_grey", hat=True)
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
        up_ = 0.71 * (1 - RACES[B.o.race]["leg"])                      # shorter legs, a shorter handle
        stick(-1.02 + up_, 0.8, 0.02, "wood_l")
        with at(T((0, 0, up_))):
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
    face(B, brow=-9, brow_c="hair_black", mouth="line", nose=1.15, nose_w=1.15, heavy=1.2, jaw=1.12, stubble=0.4)
    beard(B, "hair_black", chin=False, big=1.1)
    hair(B, "short", "hair_black", hat=True)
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
    face(B, brow=10, brow_c="hair_blond", mouth="open", blush=True, freckles=0.6, iris="#3f72b6", cheek=1.1)
    hair(B, "short", "hair_blond", hat=True)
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
def customer_smile(B):
    if B.o.race == "hearthfolk":
        with at(B.headM,"head"):
            pipe([(-.043,-.156,-.084),(-.026,-.165,-.094),(0,-.167,-.098),(.024,-.165,-.095),(.043,-.156,-.086)],[.003,.006,.007,.006,.003],"#542222",seg=6)


def customer_flower(x, y, z, r):
    for j in range(7):
        a = 2 * pi * j / 7
        ell((x + r * 0.58 * sin(a), y, z + r * 0.58 * cos(a)), (r * 0.29, 0.012, r * 0.47), "#fff1bf", seg=6, rings=3, rot=(0, math.degrees(a), 0))
    ell((x, y - 0.016, z), (r * 0.44, 0.02, r * 0.44), "#f0b54b", seg=7, rings=4)


def villager(B):
    customer_smile(B)
    with at(B.headM, "head"), part("hat"):
        for sign in (-1, 1):
            for i in range(4):
                ell(
                    (sign * (0.146 + 0.01 * (i % 2)), -0.082, -0.098 - i * 0.051),
                    (0.044 - i * 0.005, 0.051 - i * 0.005, 0.055),
                    "#803825" if i % 2 else "#a24b25",
                    seg=7,
                    rings=4,
                )
            ell((sign * 0.15, -0.086, -0.281), (0.032, 0.039, 0.022), "#f0b54b", seg=7, rings=4)
        customer_flower(0.135, -0.147, 0.144, 0.055)
        customer_flower(0.19, -0.124, 0.144, 0.032)
        customer_flower(0.083, -0.177, 0.157, 0.034)
    vest(B, "#92332f", z0=1, z1=1.38, gap=38, off=0.017, edge="#edab52")
    with at(None, "chest"):
        for z in [1.105, 1.174, 1.243]:
            for x in [-0.082, 0.082]:
                ell((x, front_y(B, z, x, 0.03), z), 0.014, "#f0b54b", m="metal", seg=6, rings=3)
        customer_flower(0, front_y(B, 1.344, 0, 0.027), 1.344, 0.048)
    with at(B.hold["L"], "hand_L"):
        for i in range(5):
            z = -0.304 + i * 0.041
            torus(0.148 + 0.011 * i, 0.01, "#efb059" if i % 2 else "#9e5022", (0, 0, z), seg=16, tseg=4, squash=0.78)
        for x, y, z, col in [(-0.116, -0.025, -0.088, "#b22538"), (0.003, 0.05, -0.07, "#93b82e"), (0.105, -0.035, -0.07, "#f2861d")]:
            ell((x, y, z), 0.054, col, seg=8, rings=4, m="gloss")
            ell((x + 0.015, y, z + 0.05), (0.036, 0.016, 0.013), "#146555", seg=6, rings=3, rot=(0, -29, 0))


def traveler(B):
    customer_smile(B)
    with at(B.headM @ T((0, 0.027, 0.033)), "head"):
        band(0.09, 0.198, 0.202, 0.044, "#44221e", "head", m="leather")
        for sign in (-1, 1):
            x = sign * 0.079
            ell((x, -0.196, 0.095), (0.076, 0.05, 0.076), "#44221e", seg=10, rings=5)
            ell((x, -0.222, 0.095), (0.06, 0.033, 0.06), "#158a8c", seg=10, rings=5, m="gloss")
            torus(0.062, 0.014, "#f0b54b", (x, -0.235, 0.095), rot=(90, 0, 0), seg=12, tseg=5, m="metal")
            ell((x - 0.016, -0.253, 0.116), (0.014, 0.006, 0.01), "#fff1bf", seg=6, rings=3)
        rbox((0.05, 0.03, 0.022), (0, -0.211, 0.095), "#f0b54b", r=0.005)
    # Layered scarf folds widen over the shoulders.
    with at(None, "chest"):
        loft(
            [
                R(1.337, 0.17, 0.168, "#892619"),
                R(1.365, 0.215, 0.185, "#c43617"),
                R(1.403, 0.209, 0.181, "#ee6320"),
                R(1.42, 0.179, 0.157, "#a82c16"),
                R(1.44, 0.178, 0.148, "#ed5217"),
                R(1.468, 0.126, 0.134, "#f78630"),
            ],
            seg=16,
            caps="ff",
        )
        ribbon(
            [Vector((-0.103, -0.152, 1.395)), Vector((-0.14, -0.167, 1.293)), Vector((-0.164, -0.154, 1.21))],
            0.039,
            "#d74316",
            w="chest",
            edge="#ffc964",
            up=(0, -1, 0),
        )
    pauldron(B, "R", "#155467", r=(0.132, 0.14, 0.095), dz=0.043, rim="#f0b54b", layers=1)
    for n in "LR":
        cuff(B, n, "#114257", m="leather", h=0.094)
        cuff(B, n, "#f0b54b", m="metal", h=0.018, zoff=0.01)
    with at(T((0.028, front_y(B, 1.247, 0.028, 0.05), 1.247)), "chest"):
        torus(0.063, 0.012, "#f0b54b", rot=(90, 0, 0), seg=12, tseg=5, m="metal")
        ell((0, 0, 0), (0.063, 0.018, 0.063), "#072844", seg=10, rings=4)
        with at(T((0, -0.021, 0))):
            prism([(-0.032, -0.045), (-0.01, 0.012), (0.032, 0.045), (0.01, -0.012)], 0.009, "#8affec")
    with at(None, "hips"):
        rbox((0.144, 0.08, 0.14), (-0.157, -0.155, 0.933), "#9c5121", r=0.02, m="leather")
        rbox((0.155, 0.04, 0.062), (-0.157, -0.202, 0.963), "#582217", r=0.013)
        ell((-0.157, -0.226, 0.946), 0.018, "#f0b54b", seg=6, rings=4)


def mystery(B):
    with at(B.headM, "head"):
        torus(0.061, 0.011, "#f0b54b", (0.067, -0.185, 0.004), rot=(90, 0, 0), m="metal", seg=14, tseg=5)
        pipe(
            [(0.119, -0.186, 0.012), (0.143, -0.159, -0.047), (0.151, -0.11, -0.108), (0.17, -0.046, -0.055), (0.157, 0, 0.04)],
            0.006,
            "#f0b54b",
            m="metal",
            seg=4,
        )
    with at(None, "chest"):
        for s in (-1, 1):

            def lapel(u, v):
                if s < 0:
                    u = 1 - u
                z = 1.056 + 0.379 * v
                x = s * (0.009 + 0.105 * v + u * (0.038 + 0.084 * v))
                return (x, front_y(B, z, x, 0.054 + 0.012 * u), z)

            patch(lapel, 4, 7, lambda u, v: "#f0b54b" if (u if s > 0 else 1 - u) > 0.84 else "#222041", thick=0.012, w="chest", back=False)
            with at(T((s * 0.062, front_y(B, 1.36, 0, 0.042), 1.36), (0, s * 14, 0))):
                rbox((0.114, 0.05, 0.081), (0, 0, 0), "#aa254a", r=0.019)
        ell((0, front_y(B, 1.36, 0, 0.076), 1.36), (0.04, 0.026, 0.042), "#29dbb7", seg=6, rings=4, m="gloss")
    for n in "LR":
        cuff(B,n,'#f0b54b',h=.019,zoff=.06,m='metal')
    with at(B.grip['L'],'hand_L'):
        for s in (-1,1):
            pipe([(0,0,.025),(.04*s,-.06,-.041),(.106*s,-.081,-.081),(.115*s,-.125,-.065),(.096*s,-.15,-.033)],[.04,.033,.027,.02,.01],['#096766','#139987','#25d9bf','#66e9c4','#b7ffca'],m='gloss',seg=7)


@model("customer_villager")
def _():
    B = body(h=0.96, sw=0.9, bulk=0.95, limb=0.9, hipw=1.08, skin="skin", shirt="#168579", pants="brown", boots="brown_d", boot_top=0.22, cap=("#168579", "cream"))
    face(B, brow=6, mouth="smile", blush=True)
    hair(B, "long", "hair_red", hat=True)
    with part("hat"):
        brimhat(B,"#efb54e",band="#b72532",brim=.299,cr=.175,ch=.14,z=.107,tilt=(-6,0,-5),straw=True)
    coat(B, "#168579", top=0.99, bot=0.56, flare=0.05, trim="#0a4b4f", off=0.01)   # tunic skirt
    belt(B, "leather", z=0.97, h=0.045, buckle="brass", off=0.02)
    garment(B, (0.60, 0.622, 0.63, 0.74, 0.84, 0.91, 0.975), 270 - 40, 270 + 40, 0.034, lambda z: "#e79232" if z < 0.625 else "cream", seg=14, thick=0.010, fold=pleats(9, 0.010, 0.56, 0.97, 0.8),
            flare=lambda z: 0.05 * max(0.0, (0.9 - z) / 0.34), front=lambda z: thigh_out(B) * max(0.0, min(1.0, (1.0 - z) / 0.16)), edge_c="#e79232")      # a half apron over the skirt
    collar(B, "#0a4b4f", z=1.44, r=0.1, h=0.03, gap=80)
    for n in "LR":
        cuff(B, n, "#0a4b4f", r=0.078, h=0.03)
    with at(B.hold["L"], "hand_L"):   # shopping basket
        loft([R(-0.34, 0.13, 0.1, "wood"), R(-0.3, 0.15, 0.115, "wood_l"), R(-0.14, 0.185, 0.14, "wood_l"), R(-0.12, 0.195, 0.15, "wood"), R(-0.13, 0.17, 0.125, "wood_d")], seg=12, caps="rf", n=2.6)
        pipe([(-0.18, 0, -0.13), (-0.16, 0, -0.03), (-0.08, 0, 0.035), (0.08, 0, 0.035), (0.16, 0, -0.03), (0.18, 0, -0.13)], 0.014, "wood", seg=5)
        ell((-0.07, -0.03, -0.12), 0.06, "red", m="gloss", seg=8, rings=5)
        ell((0.06, 0.03, -0.12), 0.065, "green", seg=8, rings=5)
        ell((0.05, -0.06, -0.11), 0.05, "orange", seg=8, rings=5)
        with at(T((-0.04, 0.06, -0.1), (30, 20, 0))):
            loft([R(0.0, 0.03, c="#d9a04e"), R(0.22, 0.026, c="#e8bd6a")], seg=6, caps="fr")
    villager(B)
    return B


@model("customer_adventurer")
def _():
    B = body(h=1.02, sw=1.12, bulk=1.05, limb=1.08, skin="skin_tan", shirt="#1c6872", sleeve="cream", fore="leather_d", sleeve_len="elbow", glove="leather_d",
             pants="#203749", boots="leather_d", boot_top=0.36, cap=("olive", "#ce462b"))
    face(B, brow=-6, brow_c="hair_brown", mouth="smile", jaw=1.08, chin=1.15, stubble=0.3, iris="#3f8ab0")
    hair(B, "spiky", "hair_brown")
    belt(B, "leather_d", z=0.955, h=0.06, buckle="brass", off=0.018)
    pauldron(B, "L", "leather_d", r=(0.13, 0.135, 0.095), dz=0.035, m="cloth", rim="#efac3f")
    strap(B, -0.17, 0.19, "leather_d", r=0.02, z0=1.0, z1=1.425)
    with at(None, "neck"):   # scarf
        loft([R(1.41, 0.115, 0.11, "#ce462b"), R(1.49, 0.105, 0.1, "#ce462b")], seg=10, caps="rr", dome=0.3)
    with at(None, "chest"):
        prism([(-0.02, 1.44), (-0.14, 1.42), (-0.16, 1.2), (-0.09, 1.16)], 0.03, "#ce462b", bevel=0.008)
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
    traveler(B)
    return B


@model("customer_disguised")
def _():
    B = body(h=1.0, sw=1.22, bulk=1.25, belly=0.07, limb=1.15, hand=1.15, foot=1.1, skin="#1b2420", shirt="#45265f", pants="#211f3d", boots="black", boot_top=0.2,
             glove="black", hands=("R",), neck=1.2, norace=True)
    face(B, eyes="void")
    coat(B, "#45265f", bot=0.12, flare=0.16, trim="#211f3d", off=0.03)
    belt(B, "#211f3d", z=1.0, h=0.07, buckle="brass", off=0.05)
    # lumps that are definitely not shoulders
    ell((-0.14, 0.16, 1.3), (0.17, 0.13, 0.15), "#45265f", w="chest", c2="#211f3d")
    ell((0.2, 0.1, 0.72), (0.13, 0.14, 0.16), "#45265f", w=skirt_w, c2="#211f3d")
    # popped collar and lapels
    shell([R(1.38, 0.2, 0.15, "#211f3d", w="chest"), R(1.5, 0.2, 0.175, "#45265f", w={"chest": 0.6, "neck": 0.4}), R(1.64, 0.215, 0.195, "#45265f", w={"chest": 0.4, "neck": 0.6})],
          270 + 34, 630 - 34, seg=14, thick=0.02, n=2.3)
    for s in (1, -1):
        with at(None, "chest"):
            prism([(s * 0.03, 1.1), (s * 0.15, 1.24), (s * 0.17, 1.42), (s * 0.06, 1.38)], 0.02, "#211f3d", bevel=0.006)
    for z in (1.08, 0.86, 0.64):
        for x in (-0.06, 0.06):
            ell((x, front_y(B, max(z, 0.84), x, 0.05 + (0.84 - min(z, 0.84)) * 0.25), z), (0.022, 0.014, 0.022), "#e7a742", w=skirt_w, seg=6, rings=4)
    brimhat(B, "#29193c", band="#aa254a", brim_c="#43225b", feather="#21c6b0", plume=True, brim=0.344, cr=0.165, ch=0.196, z=0.11, squash=1.05, top=0.86, pinch=0.82, tilt=(-9, 0, 8), droop=0.02)
    for n in "LR":
        cuff(B, n, "#211f3d", r=0.115, h=0.07)
    # a tentacle where the left hand should be, and a tail under the hem
    pts = [(0, 0, 0.06), (0.01, -0.02, -0.04), (0.04, -0.06, -0.12), (0.03, -0.12, -0.17), (-0.02, -0.16, -0.16), (-0.05, -0.15, -0.1)]
    with at(B.grip["L"], "hand_L"):
        pipe(pts, [0.07, 0.065, 0.055, 0.045, 0.035, 0.02], ["#1e6668", "#23c7b2", "#23c7b2", "#23c7b2", "#23c7b2", "#a8f078"], seg=7, m="gloss")
        for p in pts[2:5]:
            ell((p[0] - 0.035, p[1] - 0.01, p[2]), 0.018, "pink", seg=6, rings=4, m="gloss")
    t1 = bone(B, "sp_tail_1", (0.08, 0.3, 0.12), "hips")
    t2 = bone(B, "sp_tail_2", (0.27, 0.54, 0.05), "sp_tail_1")
    with at(None, "hips"):
        tail = [(0.05, 0.2, 0.2), (0.1, 0.38, 0.06), (0.2, 0.52, 0.05), (0.34, 0.56, 0.05), (0.42, 0.5, 0.08), (0.43, 0.42, 0.14)]
        pipe(tail, [0.09, 0.085, 0.07, 0.055, 0.04, 0.02], ["#1e6668", "#1e6668", "#23c7b2", "#23c7b2", "#23c7b2", "#a8f078"], seg=7, m="gloss",
             w=[{"hips": 1.0}, {t1: 1.0}, {t1: 0.5, t2: 0.5}, {t2: 1.0}, {t2: 1.0}, {t2: 1.0}])
    mystery(B)
    return B


# ------------------------------------------------------------------ build
BUDGET = 12000


def fit(n, race):
    """The share of their triangle targets the sculpts may have so that what is on screen at once stays in budget."""
    L.DRY = []; tally, L.TALLY = L.TALLY, None
    L.reset(); M[n]()
    fixed, mine = {}, {}
    for f, p in zip(L.G.f, L.G.fp):
        fixed[p] = fixed.get(p, 0) + len(f) - 2
    for p, hd, t in L.DRY:
        a = mine.setdefault(p, [0, 0]); a[1 if hd else 0] += t
    L.DRY = None; L.TALLY = tally
    drop = {"hat"} if race == "mosskin" else set()
    tot = lambda p: fixed.get(p, 0) + sum(mine.get(p, (0, 0)))
    if race != "mosskin" and ("helm" in fixed or "helm" in mine):
        drop.add("hat" if tot("hat") <= tot("helm") else "helm")
    sk = sorted((p for p in set(fixed) | set(mine) if p.startswith("skill_")), key=tot)
    drop |= set(sk[:-1])
    fx = sum(v for p, v in fixed.items() if p not in drop); bd = sum(v[0] for p, v in mine.items() if p not in drop); hd = sum(v[1] for p, v in mine.items() if p not in drop)
    k = (BUDGET - 120 - fx - hd / 2) / max(1, bd + hd / 2)
    return max(0.45, min(1.0, k))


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
            L.TK = fit(n, race)
            L.reset()
            B = M[n]()
            zmap(B)
            if not hero:                       # staff and customers stay one mesh (a mosskin's cap is its hat)
                for i in range(len(L.G.fp)):
                    if not (race == "mosskin" and L.G.fp[i] == "hat"):
                        L.G.fp[i] = "body"
            fname = n if race == "hearthfolk" else "%s__%s" % (n, race)
            objs, arm, tris = L.build_character(fname, B.J, scale=B.o.h, drop=("hat",) if race == "mosskin" else ())
            if n.startswith("customer_"):
                for obj in objs:
                    obj.data.validate()
                    obj.data.update()
            L.export_glb(os.path.join(OUT, fname + ".glb"), [arm] + objs)
            hgt = max(max(v.co.z for v in o_.data.vertices) for o_ in objs)
            tot = sum(tris.values())
            # what is on screen at once: never the hat and the helmet together, and one skill prop at most
            sk = [v for k, v in tris.items() if k.startswith("skill_")]
            shown = tot - min(tris.get("hat", 0), tris.get("helm", 0)) - (sum(sk) - max(sk) if sk else 0)
            print("CHAR %-30s %5d tris shown (k %.2f) (%5d in file: %s)  %.2f m%s" % (fname, shown, L.TK, tot, " ".join("%s %d" % kv for kv in tris.items()), hgt, "  OVER BUDGET" if shown > BUDGET else ""))
            if L.TALLY is not None:
                for k, v in sorted(L.TALLY.items(), key=lambda kv: -kv[1])[:40]:
                    print("   TALLY %-12s %-26s %5d" % (*k, v))
                L.TALLY.clear()
            L.clear_scene()
            count += 1
    print("CHARACTERS", count, "->", OUT)


main()
