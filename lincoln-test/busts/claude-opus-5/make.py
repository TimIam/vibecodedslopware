#!/usr/bin/env python3
# make.py -- writes bust.sculta : a marble portrait bust of Abraham Lincoln.
#
# The bust is one lofted solid: a stack of horizontal cross-sections from the
# cut of the chest to the crown of the head.  Every section is a closed polygon
# measured out from a drifting centre line - three base profiles (half width,
# depth forward, depth back) carrying the skull, and on top of them an additive
# relief for every feature of the face.  Nothing is imported; all of the numbers
# are written here by hand, from what I know of the face.
#
#   python make.py            full density
#   python make.py --coarse   fast preview
#   python make.py --head     also write head.sculta, the head alone

import math, sys

COARSE = "--coarse" in sys.argv
# NANG is how finely this script samples a section; SEGS is what survives, as
# loft re-samples every section to SEGS points evenly along its perimeter.
NANG = 200 if COARSE else 288
SEGS = 120 if COARSE else 128
SSEG = 64 if COARSE else 112

# ---------------------------------------------------------------- utilities

class Curve:
    """Monotone (Fritsch-Carlson) piecewise cubic through the given points."""
    def __init__(self, pts):
        pts = sorted(pts)
        self.x = [p[0] for p in pts]
        self.y = [p[1] for p in pts]
        n = len(pts)
        self.h = [self.x[i+1]-self.x[i] for i in range(n-1)]
        self.d = [(self.y[i+1]-self.y[i])/self.h[i] for i in range(n-1)]
        m = [0.0]*n
        m[0] = self.d[0]
        m[-1] = self.d[-1]
        for i in range(1, n-1):
            if self.d[i-1]*self.d[i] <= 0:
                m[i] = 0.0
            else:
                w1 = 2*self.h[i] + self.h[i-1]
                w2 = self.h[i] + 2*self.h[i-1]
                m[i] = (w1+w2)/(w1/self.d[i-1] + w2/self.d[i])
        self.m = m

    def __call__(self, t):
        x = self.x
        if t <= x[0]:
            return self.y[0]
        if t >= x[-1]:
            return self.y[-1]
        lo, hi = 0, len(x)-1
        while hi-lo > 1:
            mid = (lo+hi)//2
            if x[mid] <= t:
                lo = mid
            else:
                hi = mid
        i = lo
        s = (t-x[i])/self.h[i]
        s2 = s*s
        s3 = s2*s
        return ((2*s3-3*s2+1)*self.y[i] + (s3-2*s2+s)*self.h[i]*self.m[i]
                + (-2*s3+3*s2)*self.y[i+1] + (s3-s2)*self.h[i]*self.m[i+1])


def sm(t):
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    return t*t*(3.0-2.0*t)


def ell(da, dz, ra, rz, p=2.0):
    """smooth elliptical kernel: 1 at the centre, 0 at and beyond the rim"""
    q = (da/ra)**2 + (dz/rz)**2
    if q >= 1.0:
        return 0.0
    return (1.0-q)**p


def disc(da, dz, ra, rz, soft=0.30):
    """flat-topped elliptical kernel - a feature with an edge"""
    q = math.sqrt((da/ra)**2 + (dz/rz)**2)
    return 1.0 - sm((q - (1.0-soft))/soft)


def wrap(a):
    while a > math.pi:
        a -= 2*math.pi
    while a < -math.pi:
        a += 2*math.pi
    return a


# --------------------------------------------------------------- base shape
# z = 0 is the bottom of the bust, which rests on the socle; +Z is up and the
# face looks toward -Y.  +X is the sitter's LEFT (the viewer's right, in front).

Wc = Curve([                      # half width in x
    (0.0000, 0.1055), (0.0150, 0.1098), (0.0300, 0.1158), (0.0450, 0.1248),
    (0.0600, 0.1368), (0.0750, 0.1498), (0.0900, 0.1598), (0.1050, 0.1650),
    (0.1250, 0.1668), (0.1400, 0.1665), (0.1550, 0.1645), (0.1700, 0.1594),
    (0.1820, 0.1498), (0.1930, 0.1308), (0.2030, 0.1032), (0.2150, 0.0760), (0.2250, 0.0662), (0.2350, 0.0640), (0.2450, 0.0598),
    (0.2550, 0.0538), (0.2700, 0.0474), (0.2900, 0.0418), (0.3000, 0.0398),
    (0.3080, 0.0432), (0.3180, 0.0470), (0.3300, 0.0510), (0.3480, 0.0548),
    (0.3600, 0.0574), (0.3780, 0.0614), (0.3900, 0.0642), (0.4100, 0.0670),
    (0.4280, 0.0688), (0.4400, 0.0712), (0.4550, 0.0764), (0.4720, 0.0790),
    (0.4850, 0.0790), (0.4950, 0.0782), (0.5050, 0.0762), (0.5150, 0.0722),
    (0.5250, 0.0656), (0.5350, 0.0576), (0.5440, 0.0470), (0.5500, 0.0370),
    (0.5545, 0.0238), (0.5565, 0.0085),
])

Dfc = Curve([                     # depth forward (-Y) from the centre line
    (0.0000, 0.0811), (0.0150, 0.0856), (0.0300, 0.0901), (0.0450, 0.0937),
    (0.0600, 0.0968), (0.0750, 0.0993), (0.0900, 0.1011), (0.1050, 0.1023),
    (0.1250, 0.1027), (0.1400, 0.1019), (0.1550, 0.0999), (0.1700, 0.0959),
    (0.1820, 0.0910), (0.1930, 0.0837), (0.2030, 0.0749), (0.2150, 0.0628), (0.2250, 0.0598), (0.2350, 0.0576), (0.2450, 0.0518),
    (0.2550, 0.0458), (0.2700, 0.0424), (0.2900, 0.0384), (0.3000, 0.0452),
    (0.3080, 0.0588), (0.3180, 0.0688), (0.3300, 0.0696), (0.3480, 0.0734),
    (0.3600, 0.0740), (0.3780, 0.0730), (0.3900, 0.0734), (0.4100, 0.0748),
    (0.4280, 0.0776), (0.4400, 0.0814), (0.4470, 0.0848), (0.4560, 0.0888),
    (0.4650, 0.0918), (0.4780, 0.0902), (0.4900, 0.0876), (0.5000, 0.0840),
    (0.5100, 0.0796), (0.5200, 0.0742), (0.5300, 0.0668), (0.5400, 0.0552),
    (0.5480, 0.0416), (0.5530, 0.0278), (0.5565, 0.0088),
])

Dbc = Curve([                     # depth back (+Y)
    (0.0000, 0.0777), (0.0150, 0.0820), (0.0300, 0.0862), (0.0450, 0.0899),
    (0.0600, 0.0929), (0.0750, 0.0952), (0.0900, 0.0969), (0.1050, 0.0982),
    (0.1250, 0.0989), (0.1400, 0.0982), (0.1550, 0.0966), (0.1700, 0.0935),
    (0.1820, 0.0899), (0.1930, 0.0847), (0.2030, 0.0792), (0.2150, 0.0702), (0.2250, 0.0662), (0.2350, 0.0640), (0.2450, 0.0600),
    (0.2550, 0.0556), (0.2700, 0.0512), (0.2900, 0.0470), (0.3000, 0.0508),
    (0.3180, 0.0620), (0.3480, 0.0768), (0.3780, 0.0874), (0.3900, 0.0906),
    (0.4100, 0.0948), (0.4280, 0.0982), (0.4400, 0.1002), (0.4550, 0.1035),
    (0.4700, 0.1055), (0.4850, 0.1052), (0.4950, 0.1032), (0.5050, 0.0998),
    (0.5150, 0.0948), (0.5250, 0.0878), (0.5350, 0.0780), (0.5440, 0.0646),
    (0.5500, 0.0500), (0.5545, 0.0318), (0.5565, 0.0092),
])

CYc = Curve([                     # drift of the centre line in y
    (0.0000, -0.0060), (0.0900, 0.0000), (0.1650, 0.0060), (0.2150, 0.0120),
    (0.2700, 0.0160), (0.3000, 0.0120), (0.3300, 0.0080), (0.3900, 0.0050),
    (0.4500, 0.0040), (0.5000, 0.0060), (0.5565, 0.0120),
])

# ------------------------------------------------------------ face landmarks
Z_MOUTH = 0.3478
Z_SUBN  = 0.3780
Z_TIP   = 0.3855
Z_EYE   = 0.4285

# how far the dorsum of the nose stands out beyond the base surface
NOSE = Curve([
    (0.3630, 0.0000), (0.3680, 0.0046), (0.3718, 0.0152), (0.3756, 0.0292),
    (0.3800, 0.0386), (0.3855, 0.0416), (0.3920, 0.0394), (0.4000, 0.0346),
    (0.4100, 0.0290), (0.4200, 0.0232), (0.4300, 0.0176), (0.4400, 0.0100),
    (0.4460, 0.0032), (0.4510, 0.0000),
])
# half width of the nose, in radians of the section, by height
NOSEW = Curve([
    (0.3630, 0.108), (0.3690, 0.206), (0.3745, 0.244), (0.3800, 0.222),
    (0.3855, 0.196), (0.3950, 0.164), (0.4100, 0.134), (0.4250, 0.118),
    (0.4400, 0.124), (0.4510, 0.140),
])
# it leans a little to his right, as it does in the photographs
NOSEA = Curve([(0.3630, -0.004), (0.3855, -0.021), (0.4300, -0.012), (0.4510, 0.0)])

# the brow: where the ridge runs, and how heavy it is
BROWZ = Curve([(0.00, 0.4452), (0.18, 0.4480), (0.34, 0.4496), (0.50, 0.4466),
               (0.68, 0.4396), (0.86, 0.4350)])
BROWA = Curve([(0.00, 0.0028), (0.12, 0.0048), (0.24, 0.0064), (0.38, 0.0068),
               (0.52, 0.0052), (0.66, 0.0026), (0.82, 0.0000)])

# hairline height, by |angle|
HAIRZ = Curve([
    (0.00, 0.5022), (0.26, 0.5044), (0.52, 0.5112), (0.78, 0.5116),
    (1.00, 0.4968), (1.20, 0.4790), (1.38, 0.4648), (1.56, 0.4530),
    (1.80, 0.4430), (2.20, 0.4370), (2.70, 0.4330), (3.15, 0.4320),
])

# top of the beard, by |angle|
BEARDZ = Curve([
    (0.00, 0.3338), (0.25, 0.3362), (0.45, 0.3466), (0.70, 0.3608),
    (0.95, 0.3742), (1.15, 0.3906), (1.32, 0.4058), (1.45, 0.4152),
    (1.56, 0.4180), (1.68, 0.4106), (1.85, 0.3876), (2.10, 0.3500),
    (2.40, 0.3180), (3.15, 0.3060),
])


def mouth_z(aa):
    """the line of the mouth falls away toward the corners"""
    t = min(1.0, abs(aa)/0.378)
    return Z_MOUTH - 0.0070*t*t - (0.0014 if aa > 0 else 0.0)*t*t


# ------------------------------------------------------------------- the ear

def ear(aa, m, z, side):
    zc = 0.4105 + (0.0016 if side > 0 else 0.0)
    t = (z-zc)/0.0332
    if abs(t) > 1.30:
        return 0.0
    ac = 1.572 + 0.090*t              # it leans back toward the top
    da = m - ac
    if abs(da) > 0.42:
        return 0.0
    d = 0.0
    narrow = 1.0 - 0.32*max(0.0, -t)**1.4      # it tapers to the lobe
    shell = disc(da/narrow, z-zc, 0.212, 0.0330, soft=0.55)
    d += 0.0082*shell
    q = math.sqrt((da/narrow/0.212)**2 + ((z-zc)/0.0330)**2)
    d += 0.0056*max(0.0, 1.0-((q-0.80)/0.33)**2)**2          # rim of the helix
    d -= 0.0104*ell(da+0.062, z-zc-0.0020, 0.112, 0.0132)   # the bowl
    d += 0.0046*ell(da+0.118, z-zc-0.0075, 0.068, 0.0145)   # antihelix
    d += 0.0032*ell(da+0.165, z-zc+0.0045, 0.050, 0.0060)   # tragus
    d += 0.0036*ell(da+0.020, z-zc+0.0292, 0.094, 0.0088)   # lobe
    d -= 0.0034*ell(da+0.150, z-zc-0.0215, 0.086, 0.0068)
    d -= 0.0050*ell(da-0.226, z-zc-0.0040, 0.058, 0.0312)   # shadow behind it
    d -= 0.0030*ell(da+0.226, z-zc+0.0030, 0.052, 0.0270)   # and in front
    return d


# ------------------------------------------------------------------- relief

LAPEL = Curve([(0.0400, 1.120), (0.0800, 1.040), (0.1200, 0.880),
               (0.1600, 0.650), (0.1900, 0.470), (0.2200, 0.345)])


def relief(a, z):
    aa = wrap(a)
    m = abs(aa)
    left = 1.0 if aa > 0 else 0.0           # his left side is +X
    d = 0.0

    # ---- brow, glabella, the furrows -----------------------------------
    if 0.420 < z < 0.476:
        zb = BROWZ(m) + 0.0032*left
        d += BROWA(m)*ell(0.0, z-zb, 1.0, 0.0138)
        d += 0.0026*ell(m, z-(zb+0.0030), 0.120, 0.0105)     # glabella
        d -= 0.0026*ell(m-0.098, z-0.4556, 0.070, 0.0122)    # the scowl furrows
        d -= 0.0046*ell(m-0.990, z-0.4510, 0.270, 0.0215)    # dish of the temple
    if 0.452 < z < 0.494:                                    # a furrow or two
        zf = 0.4672 - 0.0030*min(1.0, (m/0.85)**2)
        d -= 0.0005*ell(m, z-zf, 0.90, 0.0036)
        d -= 0.0004*ell(m, z-(zf+0.0132), 0.74, 0.0034)

    # ---- eyes, sunk far back under the ridge ---------------------------
    if 0.400 < z < 0.454:
        ze = Z_EYE + 0.0036*left
        ae = 0.322 - 0.006*left
        da = m - ae
        dz = z - ze
        d -= 0.0098*ell(da, dz, 0.286, 0.0170)               # the orbit
        d += 0.0094*ell(da, dz*1.02, 0.208, 0.0136)          # the globe in it
        d += (0.0030+0.0012*left)*ell(da-0.012, dz-0.0062, 0.186, 0.0056)
        d -= 0.0016*ell(da-0.006, dz-0.0022, 0.176, 0.0017)  # edge of the upper lid
        d -= (0.0022+0.0009*left)*ell(da-0.014, dz-0.0118, 0.180, 0.0048)
        d += 0.0022*ell(da+0.012, dz+0.0070, 0.188, 0.0050)  # lower lid
        d -= 0.0010*ell(da+0.008, dz+0.0044, 0.176, 0.0015)  # its edge
        d += 0.0022*ell(da+0.022, dz+0.0126, 0.215, 0.0068)  # the pouch below
        d -= 0.0020*ell(da+0.015, dz+0.0182, 0.225, 0.0062)
        d -= 0.0026*ell(m-0.136, dz+0.0018, 0.066, 0.0092)   # inner corner
        d -= 0.0022*ell(da-0.246, dz+0.0046, 0.078, 0.0082)  # outer corner

    # ---- cheek bone high and broad, the hollow under it ----------------
    d += 0.0056*ell(m-0.808, z-0.4000, 0.330, 0.0200)
    d -= 0.0070*ell(m-0.666, z-0.3650, 0.320, 0.0240)
    d -= 0.0018*ell(m-1.060, z-0.3560, 0.250, 0.0270)
    if aa < 0:                       # his right side of the face is the fuller
        d += 0.0013*ell(m-0.700, z-0.3800, 0.600, 0.0420)

    # ---- the nose ------------------------------------------------------
    nw = NOSEW(z)
    dn = abs(aa - NOSEA(z))
    if dn < nw:
        p = NOSE(z)
        if p > 0.0:
            d += p*(1.0 - (dn/nw)**2)**0.85
    d += 0.0038*ell(m-0.222, z-0.3758, 0.098, 0.0060)        # wings
    d -= 0.0032*ell(m-0.310, z-0.3764, 0.074, 0.0068)        # crease beside them
    if 0.330 < z < 0.384:                                    # nasolabial folds
        ta = 0.340 + 0.300*sm((0.3800-z)/0.0450)
        d -= 0.0044*ell(m-ta, 0.0, 0.092, 1.0) \
             * sm((z-0.3290)/0.0090)*(1.0-sm((z-0.3722)/0.0112))

    # ---- mouth ---------------------------------------------------------
    if 0.325 < z < 0.377 and m < 0.60:
        zm = mouth_z(aa)
        d -= 0.0038*ell(m, z-zm, 0.384, 0.0031, p=1.3)       # the line of the lips
        d += 0.0030*ell(m, z-(zm+0.0056), 0.366, 0.0064)     # upper lip
        d -= 0.0019*ell(m, z-(zm+0.0044), 0.050, 0.0046)     # notch of the bow
        d += 0.0038*ell(m, z-(zm-0.0062), 0.352, 0.0072)     # lower lip, full
        d -= 0.0013*ell(m, z-(zm-0.0126), 0.300, 0.0050)
        d -= 0.0021*ell(m-0.340, z-mouth_z(0.340*(1 if aa > 0 else -1)),
                        0.078, 0.0060)                        # the corners
        d -= 0.0022*ell(m, z-0.3702, 0.074, 0.0068)          # philtrum
        d += 0.0012*ell(m-0.086, z-0.3706, 0.044, 0.0062)    # its two ridges

    # ---- chin ----------------------------------------------------------
    d += 0.0040*ell(m, z-0.3170, 0.400, 0.0132)

    # ---- the mole, on his right cheek ----------------------------------
    if aa < 0:
        d += 0.0017*ell(m-0.470, z-0.3606, 0.052, 0.0040)

    # ---- the beard: short, close, and no moustache ---------------------
    bz = BEARDZ(m) + 0.0012*math.sin(m*9.0)
    if 0.286 < z < bz + 0.004:
        th = 0.0090 + 0.0062*sm((0.3360-z)/0.0350)
        th *= sm((bz-z)/0.0108)
        th *= sm((z-0.2860)/0.0150)
        th *= 1.0 - 0.22*sm((0.3120-z)/0.0220)
        if m > 1.30:
            th *= 1.0 - 0.80*sm((m-1.30)/0.30)
        th *= 1.0 + 0.26*math.sin(aa*6.0 + z*34.0) + 0.15*math.sin(aa*11.0 - z*23.0)
        th += 0.0010*math.sin(aa*17.0 + z*30.0)*sm((bz-z)/0.0250)
        d += th
    if 0.300 < z < bz + 0.012:                  # the shaved line above it
        d -= 0.0014*ell(0.0, z-(bz+0.0040), 1.0, 0.0050)*(1.0-sm((m-1.25)/0.30))
    # the cheeks are shaved high and clean
    d -= 0.0009*ell(m-0.760, z-0.3770, 0.250, 0.0160)

    # ---- jaw, and the hollow under it ----------------------------------
    d += 0.0026*ell(m-0.960, z-0.3400, 0.300, 0.0200)
    d -= 0.0030*ell(m-1.250, z-0.3560, 0.240, 0.0250)

    # ---- the ears ------------------------------------------------------
    d += ear(aa, m, z, 1.0 if aa > 0 else -1.0)

    # ---- the hair ------------------------------------------------------
    if z > 0.4100:
        hz = HAIRZ(m) + 0.0024*math.sin(m*6.1) + 0.0015*math.sin(m*11.3)
        bare = (1.0 - sm((z-(hz-0.0082))/0.0168)) * sm((z-0.4470)/0.0180)
        d -= 0.0072*bare*(1.0 - 0.40*sm((m-1.90)/0.60) - 0.28*ell(m-1.30, 0.0, 0.55, 1.0))
        hair = sm((z-(hz-0.0100))/0.0140)
        if hair > 0.0:
            # it hangs forward over the brow, heaviest over his left eye
            roll = (1.0-sm((m-1.00)/0.45))*(1.0+0.50*sm((aa-0.10)/0.55))
            d += 0.0019*roll*ell(0.0, z-(hz+0.0145), 1.0, 0.0225)
            # locks sweeping back and across from the parting
            fade = (1.0-0.28*sm((z-0.5100)/0.0420))*(1.0-0.92*sm((z-0.5430)/0.0105))
            ph = aa*7.0 + z*30.0 + 2.4*math.sin(aa + 0.5) + 1.2*math.sin(aa*3.0-0.8)
            amp = 0.0066*(0.88 + 0.36*math.sin(aa*2.0+0.6))
            d += hair*fade*(amp*(0.5+0.5*math.cos(ph))**0.70 - 0.48*amp)
            ph2 = aa*3.0 - z*74.0 + 1.1*math.sin(aa*2.0)
            d += hair*fade*(0.0034*(0.5+0.5*math.cos(ph2))**0.80 - 0.0017)
            d += hair*(0.6+0.4*fade)*math.sin(aa*13.0 + z*41.0)*0.0013
            d += hair*(1.0-fade)*math.sin(aa*3.0 + z*88.0 + 1.3)*0.0024
            # a little unevenness right at the crown, so it is not a dome
            d += hair*0.0014*math.sin(aa*9.0 + z*150.0)*sm((z-0.5260)/0.0140)
            d += hair*0.0008*math.sin(aa*5.0 - z*220.0)*sm((z-0.5280)/0.0130)
            pa = -0.56 - 0.52*sm((z-0.4950)/0.0420)          # the parting
            d -= 0.0038*hair*ell(wrap(aa-pa), z-0.5120, 0.080, 0.0330)
            # the mass swept over his left temple, and the lift at the crown
            d += 0.0040*hair*ell(aa-0.82, z-0.4980, 0.520, 0.0160)
            d += 0.0026*hair*ell(aa+1.12, z-0.4810, 0.330, 0.0130)
            d += 0.0030*hair*ell(wrap(aa-math.pi), z-0.5050, 0.950, 0.0300)
            d += 0.0024*hair*ell(wrap(aa-2.30), z-0.4700, 0.400, 0.0180)

    # ---- the neck ------------------------------------------------------
    if 0.244 < z < 0.310:
        d += 0.0028*ell(m-0.560, z-0.2780, 0.290, 0.0255)    # sterno-mastoid
        d -= 0.0022*ell(m-1.000, z-0.2800, 0.320, 0.0280)
        d += 0.0030*ell(m, z-0.2790, 0.165, 0.0112)          # the throat
        d -= 0.0015*ell(m, z-0.2600, 0.225, 0.0105)

    # ---- collar, cravat, coat ------------------------------------------
    if 0.2180 < z < 0.2660:                                  # standing collar
        c = sm((0.2618-z)/0.0042)*sm((z-0.2200)/0.0090)
        d += 0.0078*c
        d -= 0.0046*c*ell(m, 0.0, 0.135, 1.0)                # it opens in front
        d -= 0.0022*c*ell(wrap(m-math.pi), 0.0, 0.260, 1.0)
        d += 0.0022*c*ell(m-0.230, 0.0, 0.085, 1.0)          # the two points
    if 0.2200 < z < 0.2600 and m < 1.00:                     # the cravat
        d += 0.0130*ell(m, z-0.2400, 0.800, 0.0190, p=1.15)
        d += 0.0044*ell(m, z-0.2400, 0.145, 0.0128)          # its knot
        d -= 0.0028*ell(m-0.330, z-0.2400, 0.090, 0.0165)
        d -= 0.0022*ell(m, z-0.2215, 0.620, 0.0050)
    if z < 0.2280:                                           # the coat
        lz = sm((0.2230-z)/0.0120)
        la = LAPEL(z)
        li = la - 0.300
        mid = 0.5*(la+li)
        roll = 1.0 - sm((abs(m-mid)-0.085)/0.075)
        d += 0.0112*lz*roll                                  # roll of the lapel
        shirt = (1.0 - sm((m-(li-0.090))/0.085))*sm((z-0.0940)/0.0220)
        d -= 0.0082*lz*shirt                                 # shirt behind it
        d += 0.0016*lz*shirt*ell(m, 0.0, 0.085, 1.0)         # its placket
        d -= 0.0030*ell(m-0.560, z-0.1800, 0.110, 0.0085)    # notch of the lapel
        d -= 0.0026*lz*ell(m, 0.0, 0.065, 1.0)*(1.0-sm((z-0.0880)/0.0260))
        # the shoulders themselves
        d += 0.0048*ell(m-1.571, z-0.1560, 0.520, 0.0300)    # deltoid
        d += 0.0030*ell(m-0.880, z-0.1960, 0.340, 0.0140)    # trapezius
        d -= 0.0042*ell(m-0.470, z-0.2060, 0.200, 0.0130)    # above the collarbone
        d += 0.0022*ell(m-0.620, z-0.1920, 0.300, 0.0090)    # the collarbone
        d -= 0.0030*ell(wrap(m-math.pi+0.95), z-0.2000, 0.300, 0.0170)
        # the seam of the sleeve, which says there is an arm under the cloth
        sa = 1.120 + 0.330*sm((0.1850-z)/0.1500)
        d -= 0.0038*ell(m-sa, 0.0, 0.085, 1.0)*sm((0.1900-z)/0.0180)
        sb = math.pi - 0.880 - 0.300*sm((0.1850-z)/0.1500)
        d -= 0.0030*ell(wrap(m-sb), 0.0, 0.090, 1.0)*sm((0.1900-z)/0.0180)
        # the cloth over the shoulders and the folds in it
        d -= 0.0024*ell(m-1.120, z-0.1480, 0.270, 0.0330)
        d += 0.0022*ell(m-1.430, z-0.1120, 0.330, 0.0430)
        d -= 0.0028*ell(wrap(m-math.pi+0.60), z-0.1380, 0.300, 0.0400)
        d += 0.0018*ell(wrap(m-math.pi), z-0.1750, 0.700, 0.0330)
        d -= 0.0026*ell(wrap(m-math.pi), 0.0, 0.055, 1.0)*lz   # the centre seam
        d -= 0.0020*ell(wrap(m-math.pi+1.30), z-0.1150, 0.240, 0.0400)
        d += 0.0016*ell(wrap(m-math.pi+0.30), z-0.0900, 0.420, 0.0380)
    return d


# ---------------------------------------------------------------- sampling

def angles(n):
    # start at the back of the head, so the seam of the loft falls there and
    # not down the middle of the face; crowd the samples toward the face
    out = []
    A, C = 0.60, 0.06
    for i in range(n):
        u = i/float(n)
        out.append(math.pi + 2*math.pi*u + A*math.sin(2*math.pi*u)
                   + C*math.sin(4*math.pi*u))
    return out


DZ = Curve([
    (0.000, 0.0042), (0.150, 0.0038), (0.200, 0.0022), (0.215, 0.0013),
    (0.252, 0.0012), (0.262, 0.0019), (0.300, 0.0014), (0.312, 0.00085),
    (0.330, 0.00070), (0.364, 0.00062), (0.370, 0.00048), (0.392, 0.00048),
    (0.400, 0.00062), (0.455, 0.00066), (0.470, 0.00098), (0.510, 0.0012),
    (0.540, 0.0015), (0.552, 0.0018), (0.5565, 0.0022),
])


Z0 = 0.0520          # the bust is cut through the chest at this height


def levels():
    zs = [Z0]
    z = Z0
    top = 0.5565
    while z < top:
        z += DZ(z)*(2.2 if COARSE else 0.86)
        if z > top - 0.0005:
            break
        zs.append(z)
    zs.append(top)
    return zs


def section(z, angs):
    cy = CYc(z)
    W = Wc(z)
    Df = Dfc(z)
    Db = Dbc(z)
    asym = 0.0200*sm((z-0.3000)/0.0450)*(1.0-sm((z-0.4800)/0.0500))
    pts = []
    for a in angs:
        sa = math.sin(a)
        ca = math.cos(a)
        D = Df if ca > 0 else Db
        rb = 1.0/math.sqrt((sa/W)**2 + (ca/D)**2)
        r = rb + relief(a, z)
        if r < 0.0008:
            r = 0.0008
        x = r*sa
        y = cy - r*ca
        if asym > 0.0:                      # his left side is the narrower one
            x *= 1.0 - asym*(0.5 + 0.5*math.tanh(x/0.0115))
        pts.append((x, y))
    return pts


# ------------------------------------------------------------------ socle

def socle_poly(hx, hy, rc, n=160):
    pts = []
    cx = hx-rc
    cy = hy-rc
    per = max(4, n//4)
    for (ox, oy, a0, a1) in [(cx, -cy, -math.pi/2, 0.0), (cx, cy, 0.0, math.pi/2),
                             (-cx, cy, math.pi/2, math.pi),
                             (-cx, -cy, math.pi, 1.5*math.pi)]:
        for i in range(per):
            t = a0 + (a1-a0)*i/float(per)
            pts.append((ox + rc*math.cos(t), oy + rc*math.sin(t)))
    return pts


SOCLE = [
    (-0.1120, 0.0920, 0.0700, 0.0105),
    (-0.1086, 0.1190, 0.0925, 0.0120),
    (-0.1026, 0.1258, 0.0982, 0.0126),
    (-0.0966, 0.1268, 0.0990, 0.0126),
    (-0.0900, 0.1216, 0.0946, 0.0120),
    (-0.0848, 0.1162, 0.0900, 0.0116),
    (-0.0792, 0.1138, 0.0880, 0.0116),
    (-0.0250, 0.1126, 0.0870, 0.0116),
    (-0.0192, 0.1156, 0.0894, 0.0116),
    (-0.0138, 0.1212, 0.0942, 0.0120),
    (-0.0084, 0.1242, 0.0968, 0.0124),
    (-0.0032, 0.1232, 0.0959, 0.0124),
    (0.00000, 0.1180, 0.0914, 0.0120),
]


# ------------------------------------------------------------------- write

def fmt(p):
    return "(%.5f,%.5f)" % (p[0], p[1])


def main():
    angs = angles(NANG)
    zs = levels()
    slices = [(z, section(z, angs)) for z in zs]

    body = ",".join("(%.5f,[%s])" % (z, ",".join(fmt(p) for p in pts))
                    for (z, pts) in slices)
    soc = ",".join("(%.5f,[%s])" % (z+Z0, ",".join(fmt(p) for p in socle_poly(hx, hy, rc)))
                   for (z, hx, hy, rc) in SOCLE)

    nv = len(zs)*SEGS
    ntri = SEGS*(len(zs)-1)*2
    out = [
        '# The Lincoln Test -- a marble portrait bust of Abraham Lincoln.',
        '# Every section below is computed by make.py; nothing is imported.',
        '# %d sections x %d points = %d vertices, ~%d triangles in the bust.'
        % (len(zs), SEGS, nv, ntri),
        'bust = loft([%s], segs=%d) | smooth(angle=46)' % (body, SEGS),
        'socle = loft([%s], segs=%d) | smooth(angle=24)' % (soc, SSEG),
        'signature = text3d("Claude Opus 5", height=0.0118, depth=0.0030)'
        ' | rot(90,0,180) | move(0.0,0.08720,0.00000)',
    ]
    txt = "\n".join(out) + "\n"
    open("bust.sculta", "w").write(txt)

    if "--head" in sys.argv:
        hs = [s for s in slices if s[0] >= 0.2850]
        hb = ",".join("(%.5f,[%s])" % (z, ",".join(fmt(p) for p in pts))
                      for (z, pts) in hs)
        open("head.sculta", "w").write(
            "head = loft([%s], segs=%d) | smooth(angle=46)\n" % (hb, SEGS))

    print("sections=%d segs=%d verts=%d tris~=%d  file=%.2f MB"
          % (len(zs), SEGS, nv, ntri, len(txt)/1e6))


main()
