# Draws the game's own stencil face and writes snowbody-stencil.woff:  python font.py snowbody-stencil.woff   (needs shapely and fonttools)
# Units: 1000 to the em, capitals 700 high. Every letter is cut from plain shapes, then slotted like a real stencil and softened like wet ink.
import sys, math
from shapely.geometry import Polygon, box, LineString, Point, MultiPolygon
from shapely.ops import unary_union as U
from shapely import affinity as A
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
H, S, B, G, Q = 700, 146, 128, 34, 10     # height, stem, bar, slot, segments a quarter turn
def rr(x0, y0, x1, y1, r):                # r: one radius or [bottom-left, bottom-right, top-right, top-left]
    r = [r] * 4 if not isinstance(r, (list, tuple)) else r; m = min(x1 - x0, y1 - y0) / 2; p = []
    for (cx, cy, a), q in zip([(x0, y0, 180), (x1, y0, 270), (x1, y1, 0), (x0, y1, 90)], r):
        q = max(0.01, min(q, 9999)); ox = cx + (q if cx == x0 else -q); oy = cy + (q if cy == y0 else -q)
        p += [(ox + q * math.cos(math.radians(a + 90 * i / Q)), oy + q * math.sin(math.radians(a + 90 * i / Q))) for i in range(Q + 1)]
    return Polygon(p).buffer(0)
R = box
def poly(*p): return Polygon(p).buffer(0)
def stroke(p, w, cap=2): return LineString(p).buffer(w / 2, cap_style=cap, join_style=2, mitre_limit=8)
def slot(x, y0=-50, y1=H + 50, g=G): return box(x - g / 2, y0, x + g / 2, y1)
def bar(y, x0=-50, x1=900, g=G): return box(x0, y - g / 2, x1, y + g / 2)
clip = lambda g, x0=-100, x1=1200: g.intersection(box(x0, 0, x1, H))
W = 418
def ring(x0, y0, x1, y1, r, s=S, b=B, ri=None):
    ri = max(28, r - s) if ri is None else ri
    return rr(x0, y0, x1, y1, r).difference(rr(x0 + s, y0 + b, x1 - s, y1 - b, ri))
O = lambda w=W: ring(0, 0, w, H, 168)
g = {}
def put(c, shape, adv, l=26, r=26): g[c] = (A.translate(shape, l, 0), adv + l + r)
def bowl(x0, y0, x1, y1, r, s=S, b=B):    # a D without its stem
    return rr(x0, y0, x1, y1, [0, r, r, 0]).difference(rr(x0 - 1, y0 + b, x1 - s, y1 - b, [0, max(26, r - s), max(26, r - s), 0]))
X = S + G
# letters
a = poly((0, 0), (118, H), (326, H), (444, 0), (300, 0), (278, 142), (166, 142), (144, 0)).difference(poly((184, 258), (222, 540), (260, 258)))
put('A', a.difference(slot(222, 400)), 444, 8, 8)
put('B', U([R(0, 0, S, H), bowl(X, 316, 402, H, 150, S - 8), bowl(X, 0, W, 384, 160, S - 4)]), W)
put('C', O().difference(R(230, 250, 900, 450)).difference(slot(W / 2)), W, 26, 20)
put('D', U([R(0, 0, S, H), bowl(X, 0, W + 8, H, 178)]), W + 8)
put('E', U([R(0, 0, S, H), R(0, H - B, 348, H), R(0, 0, 354, B), R(X, 290, 322, 290 + B - 6)]), 354, 26, 18)
put('F', U([R(0, 0, S, H), R(0, H - B, 344, H), R(X, 276, 318, 276 + B - 6)]), 344, 26, 8)
gg = O().difference(R(230, 330, 900, 452)); put('G', U([gg, R(238, 268, W, 268 + B - 10), R(W - S, 160, W, 330)]).difference(slot(W / 2)), W)
put('H', U([R(0, 0, S, H), R(W - S, 0, W, H), R(0, 288, W, 288 + B)]).difference(slot(S + G / 2)), W)
put('I', R(0, 0, S + 4, H), S + 4)
j = ring(0, 0, 366, 520, 160).difference(R(-10, 250, 200, 900)).difference(R(150, 128, 220, 900)); put('J', U([j, R(366 - S, 200, 366, H)]).difference(slot(182, -50, 200)), 366, 12, 26)
k = U([poly((X, 330), (272, H), (438, H), (300, 392)), poly((X, 330), (212, 400), (300, 440), (456, 0), (292, 0), (X, 262))]); put('K', U([R(0, 0, S, H), k.difference(R(-50, 0, X, H))]), 456, 26, 6)
put('L', U([R(0, 0, S, H), R(0, 0, 338, B)]), 338, 26, 8)
m = U([R(0, 0, S - 4, H), R(578 - S + 4, 0, 578, H), poly((0, H), (150, H), (289, 330), (289, 60), (232, 60)), poly((578, H), (428, H), (289, 330), (289, 60), (346, 60))]); put('M', m.difference(slot(S - 4 + G / 2, -50, 380)).difference(slot(578 - S + 4 - G / 2, -50, 380)), 578)
n = U([R(0, 0, S - 4, H), R(450 - S + 4, 0, 450, H), poly((0, H), (150, H), (450, 0), (300, 0))]); put('N', n.difference(slot(S - 4 + G / 2, -50, 330)).difference(slot(450 - S + 4 - G / 2, 370, 760)), 450)
put('O', O().difference(slot(W / 2)), W)
put('P', U([R(0, 0, S, H), bowl(X, 262, W - 4, H, 168)]), W - 4, 26, 12)
put('Q', U([O().difference(slot(W / 2)).difference(poly((196, 230), (356, 230), (520, -90), (270, -90), (190, 60))), poly((236, 196), (326, 196), (446, -74), (330, -74))]), W, 26, 26)
rl = poly((206, 300), (346, 300), (446, 0), (290, 0)).difference(R(-50, -10, X, 400)); put('R', U([R(0, 0, S, H), bowl(X, 282, W - 2, H, 160), rl]), 446, 26, 8)
# S: two half rings joined by a slanted spine
def ess(w, s=S - 4, b=B):
    top = ring(0, 286, w, H, 160, s, b).difference(R(w * .52, 200, w + 10, 508)).difference(R(s, 200, w + 10, 286 + b - 4)); low = ring(0, 0, w, 414, 160, s, b).difference(R(-10, 192, w * .48, 500)).difference(R(-10, 414 - b + 4, w - s, 500))
    return U([top, low, poly((40, 330), (150, 410), (w - 40, 372), (w - 150, 286))])
ss = ess(W - 6); put('S', ss.difference(slot((W - 6) / 2, 520)).difference(slot((W - 6) / 2, -50, 180)), W - 6, 22, 22)
put('T', U([R(0, H - B, 402, H), R(201 - S / 2, 0, 201 + S / 2, H)]).difference(R(-10, H - B - 200, 201 - S / 2 - 0.5, H - B)), 402, 8, 8)
u = ring(0, 0, W, 900, 168).difference(R(-10, H, 900, 1000)); put('U', u.difference(slot(W / 2, -50, 300)), W)
put('V', poly((0, H), (152, H), (222, 214), (292, H), (444, H), (310, 0), (134, 0)).difference(slot(222, -50, 300)), 444, 6, 6)
w_ = poly((0, H), (146, H), (192, 226), (250, H), (400, H), (458, 226), (504, H), (650, H), (552, 0), (382, 0), (325, 396), (268, 0), (98, 0)); put('W', w_.difference(poly((188,430),(222,430),(262,-10),(228,-10)).intersection(R(0,0,0.1,0.1))).difference(poly((308,-10),(342,-10),(342,760),(308,760))), 650, 6, 6)
put('X', poly((0, H), (162, H), (222, 488), (282, H), (444, H), (310, 356), (450, 0), (288, 0), (222, 228), (156, 0), (-6, 0), (134, 356)).difference(bar(356)), 444, 10, 10)
put('Y', poly((0, H), (156, H), (222, 420), (288, H), (444, H), (222 + S / 2, 262), (222 + S / 2, 0), (222 - S / 2, 0), (222 - S / 2, 262)).difference(slot(222, 230, 500)), 444, 4, 4)
put('Z', poly((14, H), (388, H), (388, 578), (178, B), (394, B), (394, 0), (0, 0), (0, 118), (214, H - B), (14, H - B)).difference(poly((40, 330), (360, 420), (360, 420 - G), (40, 330 - G))), 394, 18, 18)
# figures, all as wide as each other so that a clock does not shiver
D = 402
def fig(c, s, w=D): g[c] = (A.translate(s, (D + 44 - w) / 2, 0), D + 44)
fig('0', ring(0, 0, D, H, 162).difference(slot(D / 2)))
fig('1', U([R(110, 0, 110 + S, H), poly((110, H), (110, 556), (0, 498), (0, 610), (130, H))]).difference(R(0, 0, 0.1, 1)), 290)
two = ring(0, 250, D, H, 160).difference(R(-10, 200, 214, 500)).difference(R(-10, 200, D - S, 378)); two = U([two, poly((D, 420), (D - S, 420), (0, 116), (0, 0), (D, 0), (D, B), (184, B), (D - 20, 330))]); fig('2', two.difference(slot(D / 2, 540)).difference(slot(150, -50, 200)))
th = U([ring(0, 292, D - 6, H, 158, S - 6).difference(R(-10, 200, 190, 512)), ring(0, 0, D, 404, 162, S - 4).difference(R(-10, 190, 190, 500)), R(150, 292, 280, 404)]).difference(R(-10, 200, 150, 500)); fig('3', th.difference(slot(D / 2, 540)).difference(slot(D / 2, -50, 180)))
fig('4', U([R(238, 0, 238 + S - 4, H), R(0, 136, 424, 136 + B - 8), poly((216, H), (380, H), (380, 560), (146, 240), (0, 240), (0, 200))]).difference(poly((150, 136 + B - 8), (238, 136 + B - 8), (238, 410))).difference(slot(238 - G / 2, 100, 340)), 424)
fv = U([ring(0, 0, D, 448, 162).difference(R(-10, 196, 200, 500)), R(12, 330, 200, 448), R(12, 330, 12 + S - 10, H), R(12, H - B, 378, H)]); fig('5', fv.difference(slot(D / 2, -50, 180)).difference(bar(H - B - G / 2, 12 - 5, 170)))
sx = U([ring(0, 0, D, 438, 162), ring(0, 0, D, H, 162).difference(R(200, 200, 900, 516)).difference(R(S, 140, 900, 450))]); fig('6', sx.difference(slot(D / 2, 540)).difference(slot(D / 2, -50, 180)))
fig('7', poly((0, H), (390, H), (390, 580), (232, 0), (76, 0), (226, H - B), (0, H - B)).difference(bar(H - B - 60 - G / 2)), 390)
fig('8', U([ring(6, 306, D - 6, H, 156, S - 8), ring(0, 0, D, 412, 160, S - 2)]).difference(slot(D / 2)))
nn = A.rotate(sx, 180, origin=(D / 2, H / 2)); fig('9', nn.difference(slot(D / 2, 540)).difference(slot(D / 2, -50, 180)))
# signs
dot = R(0, 0, S - 6, S - 6); put('.', dot, S - 6, 20, 20); put(',', U([dot, poly((20, 0), (140, 0), (84, -112), (0, -112))]), S - 6, 20, 20); put(':', U([dot, A.translate(dot, 0, 330)]), S - 6, 22, 22); put(';', U([A.translate(dot, 0, 330), dot, poly((20, 0), (140, 0), (84, -112), (0, -112))]), S - 6, 20, 20)
put('!', U([dot, poly((-4, H), (S - 2, H), (S - 22, 206), (16, 206))]), S - 6, 24, 24)
q = ring(0, 250, 380, H, 156).difference(R(-10, 200, 200, 508)).difference(R(-10, 200, 380 - S, 372)); put('?', U([q, R(128, 206, 128 + S, 372), A.translate(dot, 131, 0)]).difference(slot(190, 540)), 380, 14, 18)
ap = poly((0, H), (138, H), (96, 440), (26, 440)); put("'", ap, 138, 14, 14); put('\u2019', ap, 138, 14, 14); put('"', U([ap, A.translate(ap, 172, 0)]), 310, 18, 18)
put('-', R(0, 280, 230, 280 + B - 4), 230, 24, 24); put('\u2013', R(0, 280, 360, 280 + B - 4), 360, 24, 24); put('/', poly((0, -40), (130, -40), (330, H + 40), (200, H + 40)), 330, 6, 6); put('+', U([R(0, 286, 360, 286 + 122), R(119, 167, 241, 527)]), 360, 22, 22)
put('\u00b7', A.translate(R(0, 0, 126, 126), 0, 287), 126, 40, 40); put('(', ring(0, -60, 420, H + 60, 200).intersection(R(0, -60, 210, H + 60)), 210, 26, 8); put(')', A.scale(ring(0, -60, 420, H + 60, 200).intersection(R(0, -60, 210, H + 60)), -1, 1, origin=(105, 0)), 210, 8, 26)
put('#', U([R(60, 0, 164, H), R(256, 0, 360, H), R(0, 168, 420, 268), R(0, 432, 420, 532)]), 420, 18, 18); put('%', U([ring(0, 372, 220, H, 90, 80, 76), ring(330, 0, 550, 328, 90, 80, 76), poly((90, 0), (200, 0), (460, H), (350, H))]), 550, 18, 18)
amp = U([ring(36, 330, 356, H, 140, 120, 116), ring(0, 0, 392, 420, 160, S - 10, B)]).difference(R(300, 200, 900, 330)); amp = U([amp, poly((96, 420), (250, 420), (480, 0), (316, 0))]); put('&', amp.difference(slot(196, 560)).difference(slot(180, -50, 150)), 480, 20, 4)
kern = {}
def k_(pairs, v):
    for p in pairs.split(): kern[tuple(p)] = v
k_("AV VA AW WA AT TA AY YA LT LY LV", -58); k_("TO OT YO OY VO OV PA FA RY RT RV LO KO DY OV WO OW", -20); k_("Y' T' ", -10); kern[('A', "'")] = -30; kern[('L', "'")] = -60
soft = lambda s: s.buffer(-5, join_style=1, quad_segs=4).buffer(10, join_style=1, quad_segs=5).buffer(-5, join_style=1, quad_segs=5).simplify(0.45)
out = {c: (soft(s), adv) for c, (s, adv) in g.items()}
def polys(s): return [p for p in (s.geoms if isinstance(s, MultiPolygon) else [s]) if p.area > 60]
def main(path):
    names, cmap, gl, met = ['.notdef', 'space'], {32: 'space', 0xa0: 'space'}, {}, {'.notdef': (400, 0), 'space': (190, 0)}
    e = TTGlyphPen(None); gl['space'] = e.glyph(); p = TTGlyphPen(None); [p.moveTo((40, 0)), p.lineTo((40, 700)), p.lineTo((360, 700)), p.lineTo((360, 0)), p.closePath()]; gl['.notdef'] = p.glyph()
    for c, (s, adv) in out.items():
        n = 'u%04X' % ord(c); names.append(n); cmap[ord(c)] = n
        if c.isalpha(): cmap[ord(c.lower())] = n
        p = TTGlyphPen(None); x0 = 1e9
        for q in polys(s):
            for r, cw in [(q.exterior, True)] + [(i, False) for i in q.interiors]:
                pts = list(r.coords)[:-1]; ccw = r.is_ccw
                if ccw == cw: pts.reverse()
                p.moveTo((round(pts[0][0]), round(pts[0][1]))); [p.lineTo((round(x), round(y))) for x, y in pts[1:]]; p.closePath(); x0 = min(x0, min(x for x, _ in pts))
        gl[n] = p.glyph(); met[n] = (round(adv), round(x0))
    fb = FontBuilder(1000, isTTF=True); fb.setupGlyphOrder(names); fb.setupCharacterMap(cmap); fb.setupGlyf(gl); fb.setupHorizontalMetrics(met); fb.setupHorizontalHeader(ascent=760, descent=-140, lineGap=0)
    fb.setupNameTable(dict(familyName='Snowbody Stencil', styleName='Regular', uniqueFontIdentifier='SnowbodyStencil1', fullName='Snowbody Stencil', psName='SnowbodyStencil-Regular', version='Version 1.000'))
    fb.setupOS2(sTypoAscender=760, sTypoDescender=-140, sTypoLineGap=0, usWinAscent=800, usWinDescent=160, sCapHeight=700, sxHeight=700, usWeightClass=800); fb.setupPost()
    fea = 'feature kern {\n' + ''.join(f'  pos {cmap[ord(a)]} {cmap[ord(b)]} {v};\n' for (a, b), v in kern.items() if ord(a) in cmap and ord(b) in cmap) + '} kern;'
    fb.addOpenTypeFeatures(fea); fb.font.flavor = 'woff'; fb.save(path)
def text_path(t, size=100, track=0):       # the same letters as one svg path, y down, baseline at 0
    x, d, k = 0, [], size / 700
    for i, c in enumerate(t):
        if c == ' ': x += 190; continue
        s, adv = out[c]
        for q in polys(s):
            for r in [q.exterior, *q.interiors]: d.append('M' + 'L'.join(f'{(x + a) * k:.1f} {-b * k:.1f}' for a, b in list(r.coords)[:-1]) + 'Z')
        x += adv + track + kern.get((c, t[i + 1] if i + 1 < len(t) else ''), 0)
    return ''.join(d), x * k
if __name__ == '__main__': main(sys.argv[1]); print(len(out), 'glyphs')
