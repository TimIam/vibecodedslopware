"""Bake the Yale Bright Star Catalogue (bsc5.dat, 5th revised ed., Hoffleit & Warren 1991, public domain) into assets/stars.bin.
python -I tools/build-stars.py path/to/bsc5.dat.gz
Eight bytes a star: x y z (int16, Jupiter's equatorial frame, see js/sky.js), magnitude (uint8, (m + 2) * 25), B-V (uint8, (bv + 0.5) * 80). Proper motion carried to the year 2232."""
import gzip, struct, sys, os
from math import *
E = radians(23.4392911)
def ec(ra, de): x, y, z = cos(de) * cos(ra), cos(de) * sin(ra), sin(de); return (x, y * cos(E) + z * sin(E), -y * sin(E) + z * cos(E))
Z = ec(radians(268.056595), radians(64.495303)); X = [1 - Z[0] ** 2, -Z[0] * Z[1], -Z[0] * Z[2]]; h = hypot(*X); X = [v / h for v in X]
Y = (Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]); out = []; named = {}
f = lambda s, d=0.0: float(s.replace(' ', '')) if s.strip() not in ('', '+', '-') else d
for l in gzip.open(sys.argv[1], 'rt', encoding='latin-1'):
    l = l.rstrip('\n').ljust(200)
    if not l[75:77].strip() or not l[102:107].strip(): continue  # novae and lost entries
    ra = radians((f(l[75:77]) + f(l[77:79]) / 60 + f(l[79:83]) / 3600) * 15); de = radians((f(l[84:86]) + f(l[86:88]) / 60 + f(l[88:90]) / 3600) * (-1 if l[83] == '-' else 1))
    ra += radians(f(l[148:154]) * 232 / 3600) / max(.02, cos(de)); de += radians(f(l[154:160]) * 232 / 3600)  # catalogue gives RA motion already times cos(dec)
    m, bv = f(l[102:107]), f(l[109:114], .3); v = ec(ra, de); p = [sum(a * b for a, b in zip(q, v)) for q in (X, Y, Z)]
    out.append((m, struct.pack('<hhhBB', *[round(c * 32767) for c in p], max(0, min(255, round((m + 2) * 25))), max(0, min(255, round((bv + .5) * 80)))))); named[int(l[:4])] = (degrees(ra), degrees(de), m, l[4:14])
out.sort(key=lambda o: o[0]); os.makedirs('assets', exist_ok=True); open('assets/stars.bin', 'wb').write(b''.join(o[1] for o in out)); print(len(out), 'stars; Sirius', named[2491], 'Polaris', named[424])
