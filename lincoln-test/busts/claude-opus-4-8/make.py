#!/usr/bin/env python3
# Builds bust.sculta : a marble portrait bust of Abraham Lincoln.
# Author model: Claude Opus 4.8
# Union of sculpted primitive masses -> voxel remesh -> smooth normals.
import math

L = []
def emit(s=""): L.append(s)
def prof(pts):
    return "[" + ",".join(f"({x:.3f},{y:.3f})" for x,y in pts) + "]"
def ellipse(cx, cy, rx, ry, n=64):
    return [(cx + rx*math.sin(2*math.pi*i/n), cy - ry*math.cos(2*math.pi*i/n)) for i in range(n)]
def loft(slices, n=64):
    items = ",".join(f"({z:.3f},{prof(ellipse(0,cy,rx,ry,n))})" for z,cy,rx,ry in slices)
    return f"loft([{items}])"

# ============================================================
#  HEAD CORE  (z up, face -y, chin ~ z=0)  eyes ~z6.7, crown ~z16.8
# ============================================================
slices = [
    (-1.0,  0.8,  3.0, 3.4),
    ( 0.0,  0.4,  3.7, 4.3),   # chin
    ( 1.3,  0.05, 4.8, 4.9),   # jaw
    ( 2.7, -0.15, 5.1, 5.2),   # mouth
    ( 4.1, -0.30, 5.5, 5.5),   # upper lip
    ( 5.3, -0.30, 5.8, 5.8),   # nose base / cheekbone
    ( 6.6, -0.20, 6.1, 5.95),  # eyes
    ( 7.9, -0.05, 6.2, 5.95),  # brow / temple
    ( 9.3,  0.30, 6.1, 5.9),   # lower forehead
    (11.0,  0.65, 5.9, 5.8),   # forehead
    (12.8,  0.95, 5.5, 5.4),   # upper forehead / hairline
    (14.5,  1.10, 4.4, 4.6),   # crown front
    (15.8,  1.10, 2.9, 3.4),
    (16.8,  1.10, 1.4, 1.8),   # top
]
emit(f"head = {loft(slices)}")
emit("_neck = cyl(2.7,11.0,segs=40) | scale(1.08,1.2,1.0) | move(0,0.7,-4.0)")
emit("head = head | add(_neck)")

# BROW RIDGE : two rounded ridges, slight central dip (glabella)
emit("_browL = sphere(1.0) | scale(2.8,1.35,1.2) | rot(0,0,-7) | move(2.0,-4.95,8.1)")
emit("_browR = sphere(1.0) | scale(2.8,1.35,1.2) | rot(0,0,7) | move(-2.0,-4.95,8.1)")
emit("head = head | add(_browL) | add(_browR)")

# NOSE (long, large, slightly aquiline)
nose_slices = [
    ( 8.4, -5.3, 0.68,0.7),    # bridge top, narrow between the brows
    ( 7.5, -5.9, 0.72,0.95),   # bridge
    ( 6.6, -6.4, 0.86,1.18),
    ( 5.8, -6.9, 1.05,1.35),   # tip
    ( 5.1, -6.45,1.42,1.28),   # nostrils / base
]
emit(f"_nose = {loft(nose_slices, n=40)}")
emit("head = head | add(_nose)")

# EYES : deep-set. A SHALLOW socket keeps the eye surface forward;
# a small eyeball nestles just behind, the projecting brow casts the shadow.
emit("_sockL = sphere(1.0) | scale(1.4,0.9,1.0) | move(2.5,-5.8,7.1)")
emit("_sockR = sphere(1.0) | scale(1.4,0.9,1.0) | move(-2.5,-5.8,7.1)")
emit("head = head | cut(_sockL) | cut(_sockR)")
emit("_eyeL = sphere(1.0) | scale(0.95,0.55,0.42) | move(2.5,-5.3,7.05)")
emit("_eyeR = sphere(1.0) | scale(0.95,0.55,0.42) | move(-2.5,-5.3,7.05)")
emit("head = head | add(_eyeL) | add(_eyeR)")
# thin upper lid fold just beneath the brow
emit("_lidL = sphere(1.0) | scale(1.1,0.4,0.28) | move(2.5,-5.55,7.5)")
emit("_lidR = sphere(1.0) | scale(1.1,0.4,0.28) | move(-2.5,-5.55,7.5)")
emit("head = head | add(_lidL) | add(_lidR)")

# CHEEK HOLLOWS (gaunt) : gentle vertical recession on the side of the face
emit("_holL = sphere(1.0) | scale(1.1,0.75,2.2) | move(4.9,-5.0,4.3)")
emit("_holR = sphere(1.0) | scale(1.1,0.75,2.2) | move(-4.9,-5.0,4.3)")
emit("head = head | cut(_holL) | cut(_holR)")

# MOUTH : subtle. small lower-lip roundness + thin groove only
emit("_lipD = sphere(1.0) | scale(1.1,0.5,0.4) | move(0,-5.15,2.4)")
emit("head = head | add(_lipD)")
emit("_mg = box(2.0,0.6,0.14) | rot(2,0,0) | move(0,-5.3,2.75)")
emit("head = head | cut(_mg)")

# ============================================================
#  HAIR  : smooth ellipsoid masses (no loft ribbing). The front sits
#  behind the face, so the hairline emerges naturally over the forehead.
# ============================================================
# Separate smooth part (no voxel remesh -> no terracing on the crown).
# Its front sits behind the face, so the intersection is the hairline.
emit("_hairTop = sphere(1.0) | scale(6.5,6.6,4.8) | move(0,1.9,12.5)")   # crown cap (flatter)
emit("_nape = sphere(1.0) | scale(6.8,6.2,5.4) | move(0,2.1,10.4)")      # back & sides, weighted back
emit("hair = _hairTop | add(_nape)")
# gentle temple recession of the hairline
emit("_tmpL = sphere(1.0) | scale(0.9,1.2,1.5) | move(5.5,-4.8,11.8)")
emit("_tmpR = sphere(1.0) | scale(0.9,1.2,1.5) | move(-5.5,-4.8,11.8)")
emit("hair = hair | cut(_tmpL) | cut(_tmpR) | subsurf(levels=1) | smooth(angle=45)")

# SIDEBURNS / jaw-side beard (sides, hair->beard)
emit("_sbL = sphere(1.0) | scale(1.1,1.7,2.9) | move(5.6,-2.6,4.4)")
emit("_sbR = sphere(1.0) | scale(1.1,1.7,2.9) | move(-5.6,-2.6,4.4)")
emit("head = head | add(_sbL) | add(_sbR)")

# ============================================================
#  BEARD (chin-curtain: chin+jaw, tapering to rounded point toward throat)
# ============================================================
beard_slices = [
    (-3.4,  0.3, 2.6, 3.0),   # rounded bottom, tucked toward the throat
    (-1.8, -0.2, 3.9, 4.0),
    (-0.4, -0.5, 4.9, 4.9),   # chin: the fullest, rounded forward point
    ( 0.8, -0.5, 5.3, 5.2),   # jaw, proud
    ( 1.8, -0.4, 5.6, 5.3),   # below mouth, proud (sides frame the jaw)
    ( 2.6,  0.5, 5.6, 4.5),   # thins up the jaw: front embeds, sides stay proud
]
emit(f"_beard = {loft(beard_slices)}")
emit("head = head | add(_beard)")

# EARS (protruding, by the jaw hinge, partly under hair)
emit("_earL = sphere(1.0) | scale(0.4,0.85,1.3) | rot(0,-14,0) | move(6.2,0.3,6.8)")
emit("_earR = sphere(1.0) | scale(0.4,0.85,1.3) | rot(0,14,0) | move(-6.2,0.3,6.8)")
emit("head = head | add(_earL) | add(_earR)")
# shallow concha dents
emit("_coL = sphere(1.0) | scale(0.32,0.5,0.72) | move(6.6,-0.3,6.8)")
emit("_coR = sphere(1.0) | scale(0.32,0.5,0.72) | move(-6.6,-0.3,6.8)")
emit("head = head | cut(_coL) | cut(_coR)")

# ============================================================
#  REMESH + SMOOTH (head)
# ============================================================
emit("head = head | remesh(0.05) | smooth(angle=45)")

# ============================================================
#  DRAPERY : shoulders + frock coat + shirt + bow tie  (crisp part)
# ============================================================
torso = [
    (-3.5,  0.5,  4.0, 4.4),   # into the neck
    (-5.5,  0.6,  7.2, 5.2),   # shoulders rising
    (-8.0,  0.8, 10.4, 6.0),
    (-10.5, 0.8, 11.6, 6.4),   # shoulder width
    (-13.0, 0.8, 11.1, 6.3),
    (-15.3, 0.8, 10.1, 6.0),
    (-16.5, 0.8,  9.3, 5.8),   # bust bottom
]
emit(f"drape = {loft(torso)}")
# shirt / waistcoat front showing in the open collar (small proud wedge at the throat)
emit("_shirt = sphere(1.0) | scale(1.6,0.7,2.6) | move(0,-5.5,-6.6)")
emit("drape = drape | add(_shirt)")
# broad coat lapels : wide low folds angled from the shoulders to a V at the chest
emit("_lapL = box(3.4,0.95,6.8) | rot(0,0,19) | move(3.3,-5.25,-8.6)")
emit("_lapR = box(3.4,0.95,6.8) | rot(0,0,-19) | move(-3.3,-5.25,-8.6)")
emit("drape = drape | add(_lapL) | add(_lapR)")
# coat buttons down the centre, below the lapel break
emit("_b1 = sphere(0.36) | scale(1.0,0.6,1.0) | move(0,-6.05,-11.3)")
emit("_b2 = sphere(0.36) | scale(1.0,0.6,1.0) | move(0,-6.05,-12.8)")
emit("_b3 = sphere(0.36) | scale(1.0,0.6,1.0) | move(0,-6.0,-14.3)")
emit("drape = drape | add(_b1) | add(_b2) | add(_b3)")
# shirt collar : two standing points up by the jaw
emit("_colL = box(1.2,0.55,1.7) | rot(8,0,22) | move(1.8,-5.1,-3.3)")
emit("_colR = box(1.2,0.55,1.7) | rot(8,0,-22) | move(-1.8,-5.1,-3.3)")
emit("drape = drape | add(_colL) | add(_colR)")
# bow tie at the throat
emit("_knot = box(0.9,0.8,1.0) | move(0,-5.9,-3.7)")
emit("_bowL = cone(0.2,1.05,1.5) | rot(0,-90,0) | move(1.55,-5.8,-3.7)")
emit("_bowR = cone(0.2,1.05,1.5) | rot(0,90,0) | move(-1.55,-5.8,-3.7)")
emit("drape = drape | add(_knot) | add(_bowL) | add(_bowR)")
emit("drape = drape | smooth(angle=45)")

# ============================================================
#  BASE : molded oval socle  (crisp part)
# ============================================================
socle = [(6.4,0.0),(6.4,1.1),(5.6,1.5),(5.6,4.2),(6.0,4.6),(7.4,5.0),(7.4,5.6),(6.2,6.2)]
emit("base = revolve([" + ",".join(f"({r:.2f},{z:.2f})" for r,z in socle) + "],segs=56)")
emit("base = base | scale(1.25,0.95,1.0) | move(0,0.8,-22.6)")   # oval, under the bust
# flat inscription plaque on the back of the socle (a resting place for the name)
emit("_plaque = box(13.2,1.2,2.8) | move(0,5.6,-19.3)")
emit("base = base | add(_plaque)")
emit("base = base | smooth(angle=50)")

# ============================================================
#  SIGNATURE : raised letters on the back plaque, readable from behind
# ============================================================
emit('signature = text3d("Claude Opus 4.8", height=0.95, depth=0.35)')
# text3d lies in XY extruded +z; rotate so letters face +y (the back) and stand upright
emit("signature = signature | rot(90,0,180) | move(0,6.25,-19.3)")
emit("signature = signature | smooth(angle=50)")

with open("bust.sculta","w") as f:
    f.write("\n".join(L)+"\n")
print("wrote bust.sculta", len(L), "lines")
