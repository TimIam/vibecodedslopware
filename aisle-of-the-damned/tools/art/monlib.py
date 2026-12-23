"""Creature kit for the Aisle of the Damned monster and boss models (used by tools/art/monsters.py).

A model is a set of primitives. Organic primitives (ell, cap, tube) are fused into one skin by a voxel
remesh, smoothed and decimated to the triangle budget; detail primitives (box, cone, lathe, fin, eye ...)
stay crisp. Every primitive names a bone and a colour. The result is ONE skinned mesh per model (few draw
calls) with painted vertex colours, baked ambient occlusion, weighted normals and five baked clips:
idle, move, attack, hit, death. Clips are written straight into the GLB (see _patch_anims), so nothing
depends on the Blender action/NLA exporter.

Conventions (docs/MODELS.md): 1 unit = 1 m, origin at the floor, model faces -Y, Z up. So +X is the
model's LEFT, -X its right. Rotations in poses are Euler XYZ degrees in those axes:
  rx > 0 tips the top forward (toward -Y), ry > 0 rolls the top toward +X (its left), rz > 0 turns the nose toward +X
  (counter-clockwise seen from above).

Cheat sheet (see mon_critters.py for three worked models):

  @model('mon_x', tris=3500, size=0.9)          # budget and rough height (scales stock animation)
  def mon_x(m):
      m.bone('body', (0, 0, 0.5))                # bones: name, pivot, parent (default 'root'). 'root' exists.
      m.bone('head', (0, -0.3, 0.7), 'body')     # a bone is a pivot; everything bound to it turns round that point
      m.ell(c, r, col, bone)                     # fused organic ellipsoid (r number or (rx, ry, rz); rot=(deg))
      m.cap(p0, p1, r0, r1, col, bone)           # fused tapered capsule (limbs, necks, snouts)
      m.tube(pts, radii, col, bones=[...])       # fused swept tube; bones = one per segment for bendy tails
      m.paint(c, r, col, strength)               # recolour the fused skin inside an ellipsoid (belly, saddle, spots)
      m.ball / box(bevel=) / cone / cyl / lathe / fin / torus / chain    # crisp details, not fused
      m.eye(c, r, dir, bone, glow='#ffd23a')     # cartoon eye, or a glowing one; lid=colour adds an angry brow
      m.teeth(a, b, n, length, r, dir)  m.spikes(pts, length, r, dir, col)
      animate(m, 'quad', head='head', legs=[('legFL', 0), ...], attack='bite', death='fall')   # five stock clips
      m.layer('idle', lambda t: {'ear': P(rot=(0, 0, 8 * sn(t)))})    # personality on top (t runs 0..1)
      m.clip('death', 1.1, fn, False)            # or replace a clip outright

  fuse: organic pieces with the same fuse= name (default 'a') are voxel-unioned into one smooth skin and get
  smooth skin weights across bones; use fuse='b' for a part that must not weld to the body (a tongue, a
  cape), fuse=None for a crisp separate piece. One material per fuse group.
  mat: 'matte' | 'satin' | 'gloss' | 'metal' | 'glow' (emissive, in the piece's own colour: the game renders HDR
       through bloom and an ACES tone map, so the kit writes glows as a saturated emissive whose brightest channel
       sits a third over the bloom threshold on a dark base: a coloured light with a coloured halo, not white)
       | 'ember' (a dimmer glow under the bloom threshold: lit paint that never goes dark) | 'lamp' (between the
       two, for a big glowing body: see GLOW_PEAK). In game a variant's
       tint shifts glows 40% toward it. For a hot centre put a smaller, lighter 'glow' piece inside (m.eye does).
       'metal' renders nearly black in game (no environment map): use 'satin' with a metal colour.
  tint: world.js recolours a model per monster variant (a rime drake, a purple clerk). The recolour goes where the
       per-vertex tint mask says (exported as the _TINT attribute, read by js/models.js): by default everything
       but eyes, metal and glows. Keep skin and props out of it:  with m.keep(): ...pieces and paints...
       or by colour:  m.keep_col(SKIN, SACK)  (pieces and paints in exactly those colours stay as painted).
  floor: build() skins every baked frame and keeps the model on the floor (_ground): a part that would dip under
       it is raised by itself (a paw under a pitching body, an arm under a corpse), never the whole model, so
       nothing hops. In idle, attack and hit a model that stands on the floor also stays on it: if a pose lifts
       everything, the root comes back down, and feet that only ride up on a tilting body are held down.
       m.airborne = {'attack'} lets a model really jump in that clip; flyers and floaters (rest pose off the
       floor) are only kept from going under it. It prints MON floor lines; check with tools/art/mon-floor.mjs.
  Colours are linear rgb tuples: use C('#rrggbb'), mix, dark, light.
  Keep fused features thicker than ~2 voxels (bbox diagonal / 110, or set m.voxel); thin things go in as details.
"""
import bpy, bmesh, math, os, sys, json, struct, random, zlib
from mathutils import Vector, Matrix, Euler, Quaternion, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "assets", "blockout")

# ------------------------------------------------------------------ colour

def _lin(u):
    return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4


def C(hexs):
    """'#rrggbb' (sRGB) -> linear rgb tuple."""
    h = hexs.lstrip('#')
    return tuple(_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def dark(c, f=0.7):
    return tuple(x * f for x in c)


def light(c, f=0.3):
    return mix(c, (1, 1, 1), f)


WHITE = C('#f4f0e6'); BLACK = C('#15131a'); BONE = C('#e8dfc4'); TOOTH = C('#f6f0d8')
STEEL = C('#8d949c'); IRON = C('#3f4248'); BRASS = C('#c89a3c'); GOLD = C('#f2c230'); WOOD = C('#7c5028')
CARDBOARD = C('#b98c56'); RED = C('#c8281e'); VANE_RED = C('#b01420')

# ------------------------------------------------------------------ small math

def V(p):
    return p if isinstance(p, Vector) else Vector(p)


def _rotm(rot):
    if rot is None:
        return Matrix.Identity(3)
    if isinstance(rot, (Matrix, Quaternion)):
        return rot.to_matrix() if isinstance(rot, Quaternion) else rot.to_3x3()
    return Euler([math.radians(a) for a in rot], 'XYZ').to_matrix()


def _align(d):
    """Rotation taking +Z to direction d."""
    d = V(d)
    if d.length < 1e-9:
        return Matrix.Identity(3)
    return Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def seg(t, a, b):
    """0..1 as t goes a..b (clamped, eased)."""
    if b <= a:
        return 1.0 if t >= b else 0.0
    return ease((t - a) / (b - a))


def bump(t, a, m, b):
    """0 -> 1 -> 0 over a..m..b."""
    return seg(t, a, m) * (1 - seg(t, m, b))


def sn(t, ph=0.0):
    return math.sin((t + ph) * math.tau)


# ------------------------------------------------------------------ poses
# A pose is {bone: [lx,ly,lz, rx,ry,rz, sx,sy,sz]}; loc/rot add, scale multiplies.

def P(loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    if not isinstance(s, (tuple, list)):
        s = (s, s, s)
    return [loc[0], loc[1], loc[2], rot[0], rot[1], rot[2], s[0], s[1], s[2]]


def merge(*poses):
    out = {}
    for p in poses:
        if not p:
            continue
        for b, v in p.items():
            if b in out:
                o = out[b]
                out[b] = [o[0] + v[0], o[1] + v[1], o[2] + v[2], o[3] + v[3], o[4] + v[4], o[5] + v[5], o[6] * v[6], o[7] * v[7], o[8] * v[8]]
            else:
                out[b] = list(v)
    return out


# ------------------------------------------------------------------ the model

MATS = {
    # name: (roughness, metallic)
    'matte': (0.86, 0.0), 'gloss': (0.28, 0.0), 'metal': (0.42, 0.9), 'satin': (0.55, 0.0),
}


class Model:
    def __init__(self, name, tris=3500, size=1.0):
        self.name = name
        self.tris = tris
        self.size = size              # rough height in metres: scales default animation amplitudes
        self.bones = {}               # name -> (Vector head, parent)
        self.bone('root', (0, 0, 0), None)
        self.pieces = []              # dict(v, f, col, bone, mat, fuse, thr)
        self.paints = []              # (center, radii, col, strength, group)
        self.clips = {}               # name -> (dur, fn, loop)
        self.layers = {}              # clip name -> [fn]
        self.voxel = None             # voxel size override for fusing
        self.smooth = 2               # smoothing passes on the fused skin
        self.wsmooth = 3              # weight smoothing passes on the fused skin
        self.ao = 0.55                # how dark full occlusion gets (0 = black)
        self.noise = 0.07             # painterly brightness variation on the skin
        self.fuse_share = None        # tris for the fused skin (default: budget minus details)
        self.cur_bone = 'root'
        self.tint = None              # tint mask for new pieces: None = default rule, 0 = keep as painted, 1 = recolour
        self.keep_cols = []           # colours that stay as painted under a variant tint (see keep_col)
        self.floor = True             # keep clips on the floor, see _ground (False / set of clip names to skip)
        self.floor_tol = 0.012        # how far under the floor is fine (m)
        self.airborne = set()         # clips in which the whole model is meant to leave the floor (a pounce, a hop)
        self.planted = None           # clips held on the floor (None = idle, attack, hit when the rest pose stands on it)
        self.pin = True               # hold feet down that a tilting body would lift (False, or a set of bone names to pin)
        self.settle = True            # let a corpse that ends a little above the floor sink onto it

    # ---- tint mask
    def keep(self, on=True):
        """with m.keep(): pieces and paints added inside keep their colour when a variant tint recolours the model
        (skin, props, loot). m.keep(False) forces the opposite (cloth on an otherwise kept part)."""
        return _Keep(self, 0.0 if on else 1.0)

    def keep_col(self, *cols):
        """Pieces and paints in exactly these colours keep their colour under a variant tint."""
        self.keep_cols += [tuple(c) for c in cols]

    def _tint_of(self, col, tint, mat, fused):
        if tint is not None:
            return float(tint)
        if any(max(abs(col[i] - k[i]) for i in range(3)) < 1e-4 for k in self.keep_cols):
            return 0.0
        return 0.0 if mat in ('metal', 'glow', 'ember', 'lamp', 'fire', 'lava', 'jet', 'smoke') else 1.0

    # ---- skeleton
    def bone(self, name, head, parent='root'):
        self.bones[name] = (V(head).copy(), parent)
        return name

    # ---- piece plumbing
    def _add(self, bm, col, bone, mat, fuse, thr, M=None):
        if M is not None:
            bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        _outward(bm)
        bm.verts.index_update()
        v = [x.co.copy() for x in bm.verts]
        f = [[x.index for x in fc.verts] for fc in bm.faces]
        bm.free()
        if bone is None:
            bone = self.cur_bone
        assert bone in self.bones, "unknown bone %r in %s" % (bone, self.name)
        pc = dict(v=v, f=f, col=col, bone=bone, mat=mat, fuse=fuse, thr=thr, tint=self.tint)
        self.pieces.append(pc)
        return pc

    @staticmethod
    def _M(center, rot=None, scale=(1, 1, 1)):
        m = _rotm(rot) @ Matrix.Diagonal(V(scale))
        return Matrix.Translation(V(center)) @ m.to_4x4()

    # ---- organic primitives (fused by default)
    def ell(self, c, r, col, bone=None, rot=None, fuse='a', mat='matte', sub=2):
        """Ellipsoid. r is a radius or (rx, ry, rz)."""
        if not isinstance(r, (tuple, list, Vector)):
            r = (r, r, r)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        return self._add(bm, col, bone, mat, fuse, 180, self._M(c, rot, r))

    def cap(self, p0, p1, r0, r1=None, col=WHITE, bone=None, fuse='a', mat='matte', n=10):
        """Tapered capsule from p0 to p1 (limbs, necks, fingers)."""
        if r1 is None:
            r1 = r0
        p0, p1 = V(p0), V(p1)
        L = (p1 - p0).length
        prof = []
        k = 4
        for i in range(k + 1):
            a = math.pi / 2 * i / k
            prof.append((r0 * math.sin(a), -r0 * math.cos(a)))
        for i in range(k + 1):
            a = math.pi / 2 * i / k
            prof.append((r1 * math.cos(a), L + r1 * math.sin(a)))
        return self.lathe(prof, col, bone, base=p0, axis=p1 - p0, fuse=fuse, mat=mat, n=n, thr=180)

    def tube(self, pts, radii, col, bone=None, fuse='a', mat='matte', n=8, sub=3, thr=180, bones=None):
        """Swept tube through points (Catmull-Rom). radii: one per point or a single number.
        bones: optional list of bone names, one per point: the tube is cut into one piece per point so a
        tail or tentacle can bend (pieces fuse back together when fuse is set)."""
        pts = [V(p) for p in pts]
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * len(pts)
        if bones:
            out = []
            for i in range(len(pts) - 1):
                a = pts[max(0, i - 1)]; d = pts[min(len(pts) - 1, i + 2)]
                out.append(self._tube([a, pts[i], pts[i + 1], d], [radii[max(0, i - 1)], radii[i], radii[i + 1], radii[min(len(pts) - 1, i + 2)]],
                                      col, bones[i], fuse, mat, n, sub, thr, inner=True))
            return out
        return self._tube(pts, radii, col, bone, fuse, mat, n, sub, thr)

    def _tube(self, pts, radii, col, bone, fuse, mat, n, sub, thr, inner=False):
        def cr(p0, p1, p2, p3, t):
            return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
        P_, R_ = [], []
        rng = range(1, 2) if inner else range(len(pts) - 1)
        for i in rng:
            p0 = pts[max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[min(len(pts) - 1, i + 2)]
            r0 = radii[max(0, i - 1)]; r1 = radii[i]; r2 = radii[i + 1]; r3 = radii[min(len(pts) - 1, i + 2)]
            last = (i == (1 if inner else len(pts) - 2))
            for j in range(sub + (1 if last else 0)):
                t = j / sub
                P_.append(cr(p0, p1, p2, p3, t))
                R_.append(max(1e-4, 0.5 * ((2 * r1) + (-r0 + r2) * t + (2 * r0 - 5 * r1 + 4 * r2 - r3) * t * t + (-r0 + 3 * r1 - 3 * r2 + r3) * t * t * t)))
        bm = bmesh.new()
        rings = []
        up = Vector((0, 0, 1))
        tan0 = (P_[1] - P_[0]).normalized()
        nrm = tan0.cross(up)
        if nrm.length < 1e-3:
            nrm = tan0.cross(Vector((1, 0, 0)))
        nrm.normalize()
        for i, p in enumerate(P_):
            tan = (P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)]).normalized()
            nrm = (nrm - tan * nrm.dot(tan))
            if nrm.length < 1e-6:
                nrm = tan.orthogonal()
            nrm.normalize()
            bi = tan.cross(nrm)
            rings.append([bm.verts.new(p + (nrm * math.cos(a) + bi * math.sin(a)) * R_[i]) for a in [math.tau * k / n for k in range(n)]])
        for i in range(len(rings) - 1):
            for k in range(n):
                bm.faces.new((rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]))
        t0 = (P_[0] - P_[1]).normalized(); t1 = (P_[-1] - P_[-2]).normalized()
        a = bm.verts.new(P_[0] + t0 * R_[0] * 0.6); b = bm.verts.new(P_[-1] + t1 * R_[-1] * 0.6)
        for k in range(n):
            bm.faces.new((a, rings[0][(k + 1) % n], rings[0][k]))
            bm.faces.new((b, rings[-1][k], rings[-1][(k + 1) % n]))
        return self._add(bm, col, bone, mat, fuse, thr)

    # ---- detail primitives (crisp, not fused, by default)
    def ball(self, c, r, col, bone=None, mat='matte', rot=None, sub=2, fuse=None):
        return self.ell(c, r, col, bone, rot, fuse, mat, sub)

    def box(self, c, size, col, bone=None, rot=None, bevel=0.0, mat='matte', fuse=None, thr=55, taper=None):
        """Box of full size (x, y, z) centred on c. bevel chamfers every edge. taper=(tx, ty) scales the top."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        if taper:
            for v in bm.verts:
                if v.co.z > 0:
                    v.co.x *= taper[0]; v.co.y *= taper[1]
        bmesh.ops.scale(bm, vec=V(size), verts=bm.verts)
        if bevel > 0:
            bevel = min(bevel, min(size) * 0.45)
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5)
        return self._add(bm, col, bone, mat, fuse, thr, self._M(c, rot))

    def cone(self, p0, p1, r0, r1=0.0, col=WHITE, bone=None, n=8, mat='matte', fuse=None, thr=50, cap=True):
        """Cone / tapered cylinder from p0 (radius r0) to p1 (radius r1). Horns, teeth, spikes, posts."""
        p0, p1 = V(p0), V(p1)
        L = (p1 - p0).length
        prof = [(0, 0), (r0, 0), (max(r1, 0), L)] if cap else [(r0, 0), (max(r1, 0), L)]
        if r1 > 0 and cap:
            prof.append((0, L))
        return self.lathe(prof, col, bone, base=p0, axis=p1 - p0, fuse=fuse, mat=mat, n=n, thr=thr)

    def cyl(self, p0, p1, r, col, bone=None, n=12, mat='matte', fuse=None, thr=50, bevel=0.0):
        p0, p1 = V(p0), V(p1)
        L = (p1 - p0).length
        b = min(bevel, r * 0.45, L * 0.45)
        prof = [(0, 0), (r - b, 0), (r, b), (r, L - b), (r - b, L), (0, L)] if b > 0 else [(0, 0), (r, 0), (r, L), (0, L)]
        return self.lathe(prof, col, bone, base=p0, axis=p1 - p0, fuse=fuse, mat=mat, n=n, thr=thr)

    def lathe(self, prof, col, bone=None, base=(0, 0, 0), axis=(0, 0, 1), fuse=None, mat='matte', n=12, thr=50, rot=None, scale=(1, 1, 1)):
        """Revolve a profile [(radius, height), ...] round the axis starting at base. radius 0 makes a pole."""
        bm = bmesh.new()
        rings = []
        for r, z in prof:
            if r <= 1e-6:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(math.tau * k / n), r * math.sin(math.tau * k / n), z)) for k in range(n)])
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            if len(a) == 1 and len(b) == 1:
                continue
            for k in range(n):
                k2 = (k + 1) % n
                if len(a) == 1:
                    bm.faces.new((a[0], b[k2], b[k]))
                elif len(b) == 1:
                    bm.faces.new((a[k], a[k2], b[0]))
                else:
                    bm.faces.new((a[k], a[k2], b[k2], b[k]))
        M = Matrix.Translation(V(base)) @ (_align(axis) @ _rotm(rot) @ Matrix.Diagonal(V(scale))).to_4x4()
        return self._add(bm, col, bone, mat, fuse, thr, M)

    def fin(self, pts, thick, col, bone=None, mat='matte', fuse=None, thr=40):
        """Thin solid from a 3D polygon (wings, ears, fins, tags, cloth flaps)."""
        bm = bmesh.new()
        vs = [bm.verts.new(V(p)) for p in pts]
        f = bm.faces.new(vs)
        bmesh.ops.triangulate(bm, faces=[f])
        bm.normal_update()
        nrm = Vector((0, 0, 0))
        for fc in bm.faces:
            nrm += fc.normal * fc.calc_area()
        nrm.normalize()
        ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
        new = [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]
        for v in bm.verts:
            v.co -= nrm * thick * 0.5
        for v in new:
            v.co += nrm * thick
        return self._add(bm, col, bone, mat, fuse, thr)

    def torus(self, c, R, r, col, bone=None, rot=None, mat='matte', n=14, m=6, fuse=None, arc=1.0):
        """Ring (chain links, collars, tyres, halos). arc < 1 makes an open arc."""
        k = max(3, int(n * arc))
        pts = [(R * math.cos(math.tau * arc * i / k), R * math.sin(math.tau * arc * i / k), 0) for i in range(k + 1)]
        Mx = self._M(c, rot)
        if arc >= 0.999:
            bm = bmesh.new()
            rings = []
            for i in range(n):
                a = math.tau * i / n
                rings.append([bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [math.tau * j / m for j in range(m)]])
            for i in range(n):
                for j in range(m):
                    bm.faces.new((rings[i][j], rings[(i + 1) % n][j], rings[(i + 1) % n][(j + 1) % m], rings[i][(j + 1) % m]))
            return self._add(bm, col, bone, mat, fuse, 180, Mx)
        return self.tube([Mx @ V(p) for p in pts], r, col, bone, fuse, mat, n=m, sub=1)

    # ---- composites
    def eye(self, c, r, d=(0, -1, 0), bone=None, iris=BLACK, white=WHITE, glow=None, pupil=0.62, lid=None, lid_ang=0):
        """Cartoon eye looking along d. glow='#hex' makes the whole eye emissive (cursed things).
        lid=colour adds an angry brow wedge over the top (lid_ang tilts it: + = inner end down for the +X eye)."""
        c, d = V(c), V(d).normalized()
        old, self.tint = self.tint, 0.0
        try:
            self._eye(c, r, d, bone, iris, white, glow, pupil, lid, lid_ang)
        finally:
            self.tint = old

    def _eye(self, c, r, d, bone, iris, white, glow, pupil, lid, lid_ang):
        if glow:
            g = C(glow) if isinstance(glow, str) else glow
            self.ball(c, r, g, bone, mat='glow', sub=1)
            self.ball(c + d * r * 0.7, r * 0.4, light(g, 0.5), bone, mat='glow', sub=1)      # the hot centre
        else:
            self.ball(c, r, white, bone, mat='gloss', sub=2)
            self.ball(c + d * r * (1 - pupil * 0.55), r * pupil, iris, bone, mat='gloss', sub=1)
            up = Vector((0, 0, 1))
            side = d.cross(up)
            self.ball(c + d * r * 0.93 + up * r * 0.3 + side * r * 0.25, r * 0.2, (1, 1, 1), bone, mat='glow', sub=1)
        if lid is not None:
            up = Vector((0, 0, 1))
            q = _align(d) @ Matrix.Rotation(math.radians(lid_ang), 3, 'Z')
            # wedge: box across the top front of the eye
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=(r * 2.5, r * 0.75, r * 1.6), verts=bm.verts)
            M = Matrix.Translation(c + up * r * 0.72 + d * r * 0.25) @ (Matrix.Rotation(math.radians(lid_ang), 3, d) @ _align(d) @ Matrix.Rotation(math.radians(90), 3, 'X')).to_4x4()
            self._add(bm, lid, bone, 'matte', None, 55, M)

    def teeth(self, a, b, n, length, r, d=(0, 0, -1), col=TOOTH, bone=None, jitter=0.0, arc=0.0, out=(0, -1, 0)):
        """Row of n cone teeth from a to b pointing along d. arc bulges the row toward `out`."""
        a, b, d, out = V(a), V(b), V(d).normalized(), V(out)
        rnd = random.Random(zlib.crc32(repr((self.name, n, round(a.x, 3), round(a.z, 3))).encode()) & 0xffff)    # not hash(): str hashes change per run
        for i in range(n):
            t = (i + 0.5) / n
            p = a.lerp(b, t) + out * arc * math.sin(t * math.pi)
            L = length * (1 + jitter * (rnd.random() - 0.5) * 2)
            self.cone(p - d * r * 0.3, p + d * L, r, 0.0, col, bone, n=5, mat='gloss')

    def spikes(self, pts, length, r, d=(0, 0, 1), col=BONE, bone=None, n=6, mat='matte'):
        for p in pts:
            p = V(p)
            dd = V(d(p)) if callable(d) else V(d)
            self.cone(p - dd.normalized() * r * 0.4, p + dd.normalized() * length, r, 0.0, col, bone, n=n, mat=mat)

    def chain(self, pts, link=0.07, r=0.018, col=STEEL, bone=None, bones=None):
        """Chain of torus links along a polyline. bones: optional per-segment bone list."""
        pts = [V(p) for p in pts]
        k = 0
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            L = (b - a).length
            cnt = max(1, int(L / (link * 1.5)))
            q = _align(b - a)
            for j in range(cnt):
                c = a.lerp(b, (j + 0.5) / cnt)
                tw = Matrix.Rotation(math.radians(90 * (k % 2)), 3, 'Z')
                rot = q @ tw @ Matrix.Rotation(math.radians(90), 3, 'X')
                bm = bmesh.new()
                n, m = 8, 4
                rings = []
                for ii in range(n):
                    aa = math.tau * ii / n
                    rings.append([bm.verts.new(((link + r * math.cos(bb)) * math.cos(aa) * 0.75, (link + r * math.cos(bb)) * math.sin(aa) * 1.1, r * math.sin(bb))) for bb in [math.tau * jj / m for jj in range(m)]])
                for ii in range(n):
                    for jj in range(m):
                        bm.faces.new((rings[ii][jj], rings[(ii + 1) % n][jj], rings[(ii + 1) % n][(jj + 1) % m], rings[ii][(jj + 1) % m]))
                self._add(bm, col, bones[i] if bones else bone, 'metal', None, 180, Matrix.Translation(c) @ rot.to_4x4())
                k += 1

    def paint(self, c, r, col, strength=1.0, hard=0.5):
        """Recolour the fused skin inside an ellipsoid (bellies, dark feet, spots, stripes)."""
        if not isinstance(r, (tuple, list, Vector)):
            r = (r, r, r)
        self.paints.append((V(c), V(r), col, strength, hard, self.tint))

    # ---- animation
    def clip(self, name, dur, fn, loop=True):
        """Replace a clip: fn(t in 0..1) -> pose dict (see P, merge)."""
        self.clips[name] = (dur, fn, loop)

    def layer(self, name, fn):
        """Add an extra pose layer on top of a clip ('*' = every clip)."""
        self.layers.setdefault(name, []).append(fn)

    def pose_at(self, name, t):
        dur, fn, loop = self.clips[name]
        return merge(fn(t), *[f(t) for f in self.layers.get(name, [])], *[f(t) for f in self.layers.get('*', [])])


# ------------------------------------------------------------------ stock animation
# animate(m, kind, ...) fills the five clips from bone roles. Everything can be overridden with m.clip / m.layer.

def animate(m, kind, body='body', head=None, jaw=None, tail=(), legs=(), arms=(), wings=(), spine=(), extra_idle=None,
            attack='bite', death='fall', stride=30, bob=None, speed=1.0, fall_drop=None, fall_side=1, hover=0.0,
            weapon=None, lean=6, dur_move=None):
    """kind: 'quad' | 'biped' | 'hop' | 'fly' | 'hover' | 'serpent' | 'roll' | 'static'
    legs:  [(bone, phase 0..1)]            arms: [(bone, side +1 left / -1 right)]
    wings: [(bone, side)]                  tail / spine: bone chains, base first
    attack: 'bite' | 'swipe' | 'slam' | 'lunge' | 'cast' | 'sting' | 'spin'
    death:  'fall' (onto its side) | 'back' (flat on its back) | 'collapse' (falls apart) | 'melt' | 'poof' | 'drop' (flyers)
    fall_drop: how far the body bone sinks in 'fall'/'back'/'drop' (default 55% of its height: set it so the
    corpse rests ON the ground, check with monsheet --clip death --t 1). hover: bob height for floaters.
    weapon: arm bone that swings in 'swipe' (default: the right arm)."""
    s = m.size
    if bob is None:
        bob = 0.035 * s
    arms = list(arms); legs = list(legs); wings = list(wings); tail = list(tail); spine = list(spine)
    if weapon is None and arms:
        weapon = [a for a in arms if a[1] < 0][0][0] if any(a[1] < 0 for a in arms) else arms[0][0]

    def tail_pose(t, amp, f=1.0, ph=0.0):
        return {b: P(rot=(0, 0, amp * sn(t * f, ph - i * 0.18))) for i, b in enumerate(tail)}

    def wing_pose(t, amp, f=1.0, base=0.0):
        return {b: P(rot=(0, sd * (base + amp * sn(t * f)), 0)) for b, sd in wings}

    def hover_pose(t, f=1.0):
        return {body: P(loc=(0, 0, hover * 0.5 * sn(t * f)))} if hover else {}

    # ---------------- idle
    def idle(t):
        p = {body: P(s=(1 + 0.012 * sn(t, 0.25), 1 + 0.012 * sn(t, 0.25), 1 + 0.03 * sn(t)))}
        if kind == 'hop':
            p = {body: P(s=(1 + 0.05 * sn(t, 0.5), 1 + 0.05 * sn(t, 0.5), 1 + 0.08 * sn(t)))}
        if head:
            p[head] = P(rot=(2.5 * sn(t, 0.1), 0, 4 * sn(t * 0.5)))
        for b, sd in arms:
            p[b] = P(rot=(3 * sn(t, 0.3), sd * 2 * sn(t), 0))
        p = merge(p, tail_pose(t, 9), hover_pose(t))
        if wings:
            p = merge(p, wing_pose(t, 28 if kind == 'fly' else 6, 4 if kind == 'fly' else 1, 0))
        for i, b in enumerate(spine):
            p = merge(p, {b: P(rot=(0, 0, 5 * sn(t, -i * 0.15)))})
        if extra_idle:
            p = merge(p, extra_idle(t))
        return p

    # ---------------- move
    def move(t):
        p = {}
        if kind == 'quad':
            p[body] = P(loc=(0, 0, bob * abs(sn(t))), rot=(1.5 * sn(t * 2), 0, 2 * sn(t)))
            for b, ph in legs:
                p[b] = P(rot=(stride * sn(t, ph), 0, 0), loc=(0, 0, 0.03 * s * max(0, sn(t, ph + 0.25))))
            if head:
                p[head] = P(rot=(4 * sn(t * 2, 0.2), 0, -2 * sn(t)))
        elif kind == 'biped':
            p[body] = P(loc=(0, 0, bob * abs(sn(t, 0.25))), rot=(lean, 0, 3 * sn(t)))
            for b, ph in legs:
                p[b] = P(rot=(stride * sn(t, ph), 0, 0))
            for b, sd in arms:
                p[b] = P(rot=(stride * 0.8 * sn(t, 0.0 if sd > 0 else 0.5), 0, 0))
            if head:
                p[head] = P(rot=(-lean * 0.6 + 2 * sn(t * 2), 0, -3 * sn(t)))
        elif kind == 'hop':
            h = max(0.0, sn(t * 1, 0.0))
            sq = 1 - 0.22 * bump(t, 0.5, 0.75, 1.0) + 0.16 * h
            p[body] = P(loc=(0, 0, 0.32 * s * h), s=(1 / math.sqrt(sq), 1 / math.sqrt(sq), sq), rot=(6 * sn(t), 0, 0))
            for b, ph in legs:
                p[b] = P(rot=(25 * sn(t, ph), 0, 0))
        elif kind == 'fly':
            p[body] = P(loc=(0, 0, bob * 2 * sn(t)), rot=(10, 0, 0))
        elif kind == 'hover':
            p[body] = P(loc=(0, 0, hover * 0.5 * sn(t)), rot=(10, 0, 3 * sn(t)))
            for b, sd in arms:
                p[b] = P(rot=(-18 + 5 * sn(t), 0, 0))
        elif kind == 'serpent':
            p[body] = P(rot=(0, 0, 6 * sn(t)))
            for i, b in enumerate(spine):
                p[b] = P(rot=(0, 0, 16 * sn(t, -0.2 * (i + 1))))
            if head:
                p[head] = P(rot=(0, 0, -8 * sn(t)))
        elif kind == 'roll':
            p[body] = P(loc=(0, 0, bob * abs(sn(t))), rot=(360 * t, 0, 0))
        elif kind == 'static':
            p[body] = P(loc=(0, 0, bob * abs(sn(t))), rot=(3 * sn(t), 0, 3 * sn(t, 0.25)))
        if kind not in ('serpent',):
            for i, b in enumerate(spine):
                p = merge(p, {b: P(rot=(0, 0, 8 * sn(t, -i * 0.15)))})
        p = merge(p, tail_pose(t, 16, 1, 0.1))
        if wings:
            p = merge(p, wing_pose(t, 34 if kind == 'fly' else 10, 2 if kind == 'fly' else 1))
        return p

    # ---------------- attack (wind up 0..0.35, strike 0.35..0.55, recover)
    def attack_fn(t):
        w = bump(t, 0.0, 0.3, 0.45)            # wind-up
        k = bump(t, 0.3, 0.5, 1.0)             # strike
        p = {}
        fwd = -0.28 * s
        if attack in ('bite', 'lunge', 'sting'):
            p[body] = P(loc=(0, 0.1 * s * w + fwd * k, 0.02 * s * k), rot=(-8 * w + 12 * k, 0, 0), s=(1, 1 + 0.08 * k - 0.05 * w, 1))
            if head:
                p[head] = P(rot=(-22 * w + 18 * k, 0, 0))
            if jaw:
                p[jaw] = P(rot=(-38 * w - 10 * k * (1 - seg(t, 0.45, 0.6)), 0, 0))
            if attack == 'sting' and tail:
                for i, b in enumerate(tail):
                    p[b] = P(rot=(-25 * w + 55 * k, 0, 0))
            for b, ph in legs:
                p[b] = P(rot=((-14 if ph < 0.25 or ph > 0.75 else 14) * k, 0, 0))
        elif attack == 'swipe':
            p[body] = P(loc=(0, 0.06 * s * w + fwd * 0.6 * k, 0), rot=(-6 * w + 14 * k, 0, 22 * w - 30 * k))
            for b, sd in arms:
                if b == weapon:
                    p[b] = P(rot=(-150 * w + 60 * k, sd * -20 * w, 0))
                else:
                    p[b] = P(rot=(20 * k, sd * 15 * w, 0))
            if head:
                p[head] = P(rot=(-6 * w + 8 * k, 0, -10 * w + 12 * k))
        elif attack == 'slam':
            p[body] = P(loc=(0, fwd * 0.5 * k, 0.1 * s * w - 0.06 * s * k), rot=(-14 * w + 24 * k, 0, 0))
            for b, sd in arms:
                p[b] = P(rot=(-165 * w + 55 * k, sd * -12 * w, 0))
            if head:
                p[head] = P(rot=(-12 * w + 10 * k, 0, 0))
            if jaw:
                p[jaw] = P(rot=(-25 * w, 0, 0))
        elif attack == 'cast':
            p[body] = P(loc=(0, 0, 0.08 * s * w), rot=(-8 * w + 8 * k, 0, 0), s=1 + 0.04 * k)
            for b, sd in arms:
                p[b] = P(rot=(-120 * w - 70 * k, sd * -25 * (w + k), 0))
            if head:
                p[head] = P(rot=(-14 * w + 6 * k, 0, 0))
            if jaw:
                p[jaw] = P(rot=(-30 * k, 0, 0))
        elif attack == 'spin':
            p[body] = P(loc=(0, fwd * 0.5 * k, 0.05 * s * w), rot=(0, 0, 360 * seg(t, 0.15, 0.8)), s=(1 + 0.1 * k, 1 + 0.1 * k, 1 - 0.08 * k))
            for b, sd in arms:
                p[b] = P(rot=(0, sd * -70 * (w + k), 0))
        if wings:
            p = merge(p, wing_pose(t, 30, 3))
        p = merge(p, tail_pose(t, 12, 2), hover_pose(t))
        return p

    # ---------------- hit
    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        p = {body: P(loc=(0, 0.12 * s * k, 0), rot=(-14 * k, 0, 6 * k), s=(1 + 0.08 * k, 1 + 0.08 * k, 1 - 0.1 * k))}
        if head:
            p[head] = P(rot=(-18 * k, 0, 10 * k))
        if jaw:
            p[jaw] = P(rot=(-20 * k, 0, 0))
        for b, sd in arms:
            p[b] = P(rot=(-25 * k, sd * -25 * k, 0))
        for b, sd in wings:
            p[b] = P(rot=(0, sd * 25 * k, 0))
        return merge(p, hover_pose(t))

    # ---------------- death (ends on the ground and stays)
    def death_fn(t):
        p = {}
        bz = m.bones[body][0].z
        drop = fall_drop if fall_drop is not None else bz * 0.55
        if death == 'fall':
            a = seg(t, 0.12, 0.6)
            up = bump(t, 0.0, 0.12, 0.3)
            bounce = bump(t, 0.6, 0.7, 0.82) * 0.04 * s
            p[body] = P(loc=(0, 0.1 * s * a, 0.08 * s * up - drop * a * a + bounce), rot=(-10 * up, fall_side * 88 * a, 14 * a),
                        s=(1, 1, 1 - 0.1 * bump(t, 0.55, 0.65, 0.85)))
            if head:
                p[head] = P(rot=(-25 * up + 12 * a, 0, 15 * a))
            if jaw:
                p[jaw] = P(rot=(-30 * seg(t, 0.0, 0.3), 0, 0))
            for b, ph in legs:
                p[b] = P(rot=((20 if ph < 0.5 else -20) * a + 10 * sn(t * 3) * (1 - a), 0, 0))
            for b, sd in arms:
                p[b] = P(rot=(-60 * up + 25 * a, sd * -40 * up, 0))
            for b, sd in wings:
                p[b] = P(rot=(0, sd * (40 * up - 50 * a), 0))
            for i, b in enumerate(tail):
                p[b] = P(rot=(0, 0, 20 * sn(t * 2, i * 0.2) * (1 - a)))
        elif death == 'back':
            a = seg(t, 0.15, 0.62)
            up = bump(t, 0.0, 0.14, 0.32)
            bounce = bump(t, 0.62, 0.72, 0.85) * 0.04 * s
            p[body] = P(loc=(0, 0.18 * s * a, 0.06 * s * up - drop * a * a + bounce), rot=(8 * up - 86 * a, 0, 6 * a))
            if head:
                p[head] = P(rot=(20 * up - 14 * a, 0, 12 * a))
            if jaw:
                p[jaw] = P(rot=(-30 * seg(t, 0.0, 0.3), 0, 0))
            for b, ph in legs:
                p[b] = P(rot=((30 if ph < 0.5 else 12) * a, 0, 0))
            for b, sd in arms:
                p[b] = P(rot=(-70 * up - 20 * a, sd * (-50 * up - 35 * a), 0))
            for b, sd in wings:
                p[b] = P(rot=(0, sd * (40 * up - 30 * a), 0))
            for i, b in enumerate(tail):
                p[b] = P(rot=(0, 0, 20 * sn(t * 2, i * 0.2) * (1 - a)))
        elif death == 'melt':
            a = seg(t, 0.05, 0.9)
            w = 1 + 0.9 * a
            p[body] = P(loc=(0, 0, -bz * 0.2 * a), s=(w, w, 1 - 0.86 * a), rot=(0, 0, 0))
            p['root'] = P(s=(1, 1, 1 - 0.5 * a))
        elif death == 'poof':
            a = seg(t, 0.1, 1.0)
            k = bump(t, 0.0, 0.15, 0.3)
            sc = max(0.001, (1 + 0.25 * k) * (1 - a))
            p[body] = P(loc=(0, 0, 0.5 * s * a), rot=(0, 0, 540 * a), s=sc)
        elif death == 'drop':
            a = seg(t, 0.1, 0.55)
            bounce = bump(t, 0.55, 0.66, 0.8) * 0.05 * s
            p[body] = P(loc=(0, 0, -drop * a * a + bounce), rot=(20 * a, fall_side * 75 * a, 40 * a))
            for b, sd in wings:
                p[b] = P(rot=(0, sd * (35 * (1 - a) * sn(t * 6) - 55 * a), 0))
            for b, sd in arms:
                p[b] = P(rot=(-40 * a, 0, 0))
            for i, b in enumerate(tail):
                p[b] = P(rot=(0, 0, 15 * a))
        elif death == 'collapse':
            rnd = random.Random(zlib.crc32(m.name.encode()) & 0xffff)      # not hash(): str hashes change per run
            a0 = bump(t, 0.0, 0.1, 0.25)
            for b, (hd, par) in m.bones.items():
                if b == 'root':
                    continue
                d = rnd.random() * 0.25
                a = seg(t, 0.1 + d, 0.6 + d)
                if b == body:
                    p[b] = P(loc=(0, 0, 0.05 * s * a0 - hd.z * 0.75 * a * a), rot=(12 * a, 0, 10 * a))
                else:
                    rel = hd.z - m.bones[body][0].z
                    p[b] = P(loc=((rnd.random() - 0.5) * 0.5 * s * a, (rnd.random() - 0.5) * 0.5 * s * a, -max(0.0, rel) * 0.7 * a * a),
                             rot=((rnd.random() - 0.5) * 150 * a, (rnd.random() - 0.5) * 150 * a, (rnd.random() - 0.5) * 120 * a))
        return p

    dm = dur_move or (0.7 if kind in ('quad', 'biped') else 0.8 if kind == 'hop' else 0.9 if kind == 'roll' else 1.2)
    m.clip('idle', 2.4 / speed, idle, True)
    m.clip('move', dm / speed, move, True)
    m.clip('attack', 0.62, attack_fn, False)
    m.clip('hit', 0.36, hit, False)
    m.clip('death', 1.1, death_fn, False)


# ------------------------------------------------------------------ building

def _outward(bm):
    """recalc_face_normals guesses, and guesses wrong for some thin concave slabs (a star-shaped sign came out
    inside out: with backface culling its far side showed). Every closed island with a negative volume is flipped."""
    seen = set()
    for f0 in bm.faces:
        if f0 in seen:
            continue
        isl, stack, closed = [], [f0], True
        seen.add(f0)
        while stack:
            f = stack.pop(); isl.append(f)
            for e in f.edges:
                if len(e.link_faces) != 2:
                    closed = False
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g); stack.append(g)
        if not closed:
            continue
        vol = 0.0
        for f in isl:
            vs = [x.co for x in f.verts]
            for i in range(1, len(vs) - 1):
                vol += vs[0].dot(vs[i].cross(vs[i + 1]))
        if vol < 0:
            bmesh.ops.reverse_faces(bm, faces=isl)


class _Keep:
    def __init__(self, m, v):
        self.m, self.v = m, v

    def __enter__(self):
        self.old, self.m.tint = self.m.tint, self.v

    def __exit__(self, *a):
        self.m.tint = self.old


def _reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# Glows in game: scene radiance is linear HDR, bloom takes what is over 1.0, then exposure (0.9 to 1.45 by zone)
# and an ACES tone map, which pulls anything much over 1 toward white. So an emissive is written as a saturated
# colour whose brightest channel is GLOW_PEAK (over the bloom threshold: a coloured halo), on a base paint dark
# enough that sunlight adds little. Round 1 wrote colour x 1.6 on a full-bright base: 2.6 and up in daylight,
# which tone-mapped to near white. The numbers were picked on a real GPU with bloom on (tools/art/monshot.mjs
# --gpu --gfx high) from 1.12 (flat paint, no halo), 1.5, 1.9 (pale again) and the round 1 look side by side.
GLOW_PEAK = {'glow': 1.35, 'ember': 0.5, 'lamp': 0.95}
GLOW_BASE = {'glow': 0.14, 'ember': 0.5, 'lamp': 0.22}       # how much of the colour stays as lit paint under the glow
# 'lamp' (round 3) is for a big glowing body (the wisp's core, a face on it): just under the bloom threshold by
# itself, so in a dark dungeon it is the brightest, fully coloured thing in the room, and in daylight the lit
# paint under it tips it over into a soft halo. 'glow' on a surface that size tone-maps to a pale blob in
# daylight; 'ember' is paint that never goes dark and does not read as a light at all in the dark.
# lit by their own vertex paint, whatever the colours, one material each (js/fire-mat.js, js/ember-mat.js): paint them with 'vc'
PAINTED = ('fire', 'lava', 'jet', 'smoke')
GLOW_PEAK.update({k: 0.8 for k in PAINTED}); GLOW_BASE.update({k: 1.0 for k in PAINTED})
GLOW_SAT = 1.45                                  # ACES desaturates brights: push the hue out first


def glow_rgb(col, kind='glow'):
    """The emissive actually written for a glow colour (linear rgb, brightest channel = GLOW_PEAK[kind])."""
    l = 0.2126 * col[0] + 0.7152 * col[1] + 0.0722 * col[2]
    c = [max(0.0, l + (x - l) * GLOW_SAT) for x in col]
    pk = max(c)
    if pk < 1e-4:
        return (0.0, 0.0, 0.0)
    k = GLOW_PEAK[kind] * min(1.0, max(col) / 0.25) / pk      # very dark glows (a faint ember) stay dim
    return tuple(x * k for x in c)


def _material(name, key, emis=None, strength=1.6):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    if emis is not None:
        pk = max(max(emis), 1e-4)
        b.inputs["Emission Color"].default_value = (emis[0] / pk, emis[1] / pk, emis[2] / pk, 1)
        b.inputs["Emission Strength"].default_value = pk * strength
        b.inputs["Roughness"].default_value = 0.6
    else:
        rough, metal = MATS[key]
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
    return m


def _fuse(m, grp, pieces, target_tris):
    """Voxel-union the pieces, smooth, decimate; returns (verts, faces, cols, weights)."""
    verts, polys, owner = [], [], []
    for pi, pc in enumerate(pieces):
        o = len(verts)
        verts += pc['v']
        for f in pc['f']:
            polys.append([i + o for i in f]); owner.append(pi)
    me = bpy.data.meshes.new("src")
    me.from_pydata([tuple(v) for v in verts], [], polys)
    me.update()
    ob = bpy.data.objects.new("src", me)
    bpy.context.scene.collection.objects.link(ob)
    mn = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    mx = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    diag = (mx - mn).length
    vox = m.voxel or max(0.008, diag / 110)
    md = ob.modifiers.new("r", "REMESH"); md.mode = 'VOXEL'; md.voxel_size = vox; md.adaptivity = 0
    if m.smooth:
        sm = ob.modifiers.new("s", "SMOOTH"); sm.factor = 0.8; sm.iterations = m.smooth * 3
    dg = bpy.context.evaluated_depsgraph_get()
    n0 = len(ob.evaluated_get(dg).data.polygons) * 2
    if not m.voxel and n0 > 5 * target_tris:
        # coarser voxels when the skin is far denser than its budget: milder decimation, cleaner triangles
        md.voxel_size = min(diag / 60, vox * math.sqrt(n0 / (5.0 * target_tris)))
        dg = bpy.context.evaluated_depsgraph_get()
        n0 = len(ob.evaluated_get(dg).data.polygons) * 2
    hi = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    hi_v = [v.co.copy() for v in hi.vertices]
    hi_n = [v.normal.copy() for v in hi.vertices]
    hi_p = [list(p.vertices) for p in hi.polygons]
    hi_bvh = BVHTree.FromPolygons([tuple(v) for v in hi_v], hi_p)
    bpy.data.meshes.remove(hi)
    dc = ob.modifiers.new("d", "DECIMATE"); dc.ratio = min(1.0, target_tris / max(1, n0))
    tr = ob.modifiers.new("t", "TRIANGULATE")
    dg = bpy.context.evaluated_depsgraph_get()
    res = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], polys)
    V_ = [v.co.copy() for v in res.vertices]
    F_ = [list(p.vertices) for p in res.polygons]
    cols, wts, nrms, tnt = [], [], [], []
    for v in V_:
        loc, nrm, idx, dist = bvh.find_nearest(v)
        pc = pieces[owner[idx]] if idx is not None else pieces[0]
        cols.append(list(pc['col']))
        tnt.append(m._tint_of(pc['col'], pc.get('tint'), pc['mat'], True))
        wts.append({pc['bone']: 1.0})
        # shading normal from the dense smooth skin, so the decimated skin still shades round
        loc, nrm, idx, dist = hi_bvh.find_nearest(v)
        acc = Vector((0, 0, 0))
        if idx is not None:
            for vi in hi_p[idx]:
                acc += hi_n[vi] / ((hi_v[vi] - loc).length + 1e-5)
        nrms.append(acc.normalized() if acc.length > 1e-9 else None)
    # neighbours
    nb = [set() for _ in V_]
    for f in F_:
        for i in range(3):
            nb[f[i]].add(f[(i + 1) % 3]); nb[f[(i + 1) % 3]].add(f[i])
    # paint ops
    for (c, r, col, strength, hard, ptint) in m.paints:
        pt = m._tint_of(col, ptint, 'matte', True)
        for i, v in enumerate(V_):
            d = math.sqrt(((v.x - c.x) / r.x) ** 2 + ((v.y - c.y) / r.y) ** 2 + ((v.z - c.z) / r.z) ** 2)
            if d < 1:
                k = strength * (1.0 if d < hard else 1 - ease((d - hard) / (1 - hard)))
                cols[i] = [cols[i][j] + (col[j] - cols[i][j]) * k for j in range(3)]
                tnt[i] += (pt - tnt[i]) * min(1.0, k)     # the mask follows the paint: purple painted over a kept cream root tints
    # one soft pass on colour so region borders are not jagged
    c2 = []
    for i, c in enumerate(cols):
        acc = [c[0] * 2, c[1] * 2, c[2] * 2]; n = 2
        for j in nb[i]:
            acc[0] += cols[j][0]; acc[1] += cols[j][1]; acc[2] += cols[j][2]; n += 1
        c2.append([a / n for a in acc])
    cols = c2
    tnt = [(tnt[i] * 2 + sum(tnt[j] for j in nb[i])) / (2 + len(nb[i])) for i in range(len(tnt))]
    # painterly variation
    if m.noise:
        sc = 3.0 / max(0.3, diag)
        for i, v in enumerate(V_):
            k = 1 + m.noise * noise.noise(v * sc * 2.2) + m.noise * 0.6 * noise.noise(v * sc * 6.0)
            cols[i] = [min(1.0, x * k) for x in cols[i]]
    # weight smoothing
    for _ in range(m.wsmooth):
        w2 = []
        for i, w in enumerate(wts):
            acc = {}
            for b, x in w.items():
                acc[b] = acc.get(b, 0) + x * 2
            n = 2
            for j in nb[i]:
                for b, x in wts[j].items():
                    acc[b] = acc.get(b, 0) + x
                n += 1
            w2.append({b: x / n for b, x in acc.items()})
        wts = w2
    for i, w in enumerate(wts):
        top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(x for _, x in top)
        wts[i] = {b: x / tot for b, x in top if x / tot > 0.02}
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(res)
    return V_, F_, cols, wts, nrms, tnt


def build(m, out_dir=OUT, keep_scene=False):
    """Assemble, skin, bake and export one model. Returns stats."""
    _reset()
    scene = bpy.context.scene
    detail = [p for p in m.pieces if not p['fuse']]
    groups = {}
    for p in m.pieces:
        if p['fuse']:
            groups.setdefault(p['fuse'], []).append(p)
    dtris = sum(sum(len(f) - 2 for f in p['f']) for p in detail)
    share = m.fuse_share or max(500, int(m.tris * 0.96) - dtris)
    # split the fused budget by rough area (bbox diag squared)
    gsize = {}
    for g, ps in groups.items():
        vs = [v for p in ps for v in p['v']]
        mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
        mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
        gsize[g] = (mx - mn).length ** 2
    tot = sum(gsize.values()) or 1

    verts, faces, cols, wts, fmat, fthr, vglow, vfix, vtint = [], [], [], [], [], [], [], [], []
    matnames = []

    def mat_index(pc):
        if pc['mat'] in GLOW_PEAK:
            c = pc['col']
            nm = pc['mat'] + "_%02x%02x%02x" % tuple(int(min(1, x) ** (1 / 2.2) * 255) for x in c)
            _material(nm, 'glow', emis=glow_rgb(c, pc['mat']), strength=1.0)
        else:
            nm = "aotd_" + pc['mat']
            _material(nm, pc['mat'])
        if nm not in matnames:
            matnames.append(nm)
        return matnames.index(nm)

    for g, ps in groups.items():
        V_, F_, C_, W_, N_, T_ = _fuse(m, g, ps, max(300, int(share * gsize[g] / tot)))
        o = len(verts)
        gk = GLOW_BASE.get(ps[0]['mat'])
        if gk is not None:
            C_ = [[x * gk for x in c] for c in C_]
        verts += V_; cols += C_; wts += W_; vglow += [False] * len(V_); vfix += N_; vtint += T_
        mi = mat_index(ps[0])
        for f in F_:
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(180)
    for pc in detail:
        o = len(verts)
        verts += pc['v']
        glow = pc['mat'] in GLOW_PEAK
        gk = GLOW_BASE.get(pc['mat'], 1.0)
        cols += [[x * gk for x in pc['col']] for _ in pc['v']]
        vtint += [m._tint_of(pc['col'], pc.get('tint'), pc['mat'], False)] * len(pc['v'])
        wts += pc.get('w') or [{pc['bone']: 1.0} for _ in pc['v']]      # pc['w']: per-vertex weights (a bendy crisp piece)
        vglow += [glow] * len(pc['v']); vfix += [None] * len(pc['v'])
        mi = mat_index(pc)
        for f in pc['f']:
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(pc['thr'])

    me = bpy.data.meshes.new(m.name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    for nm in matnames:
        me.materials.append(bpy.data.materials[nm])
    for p in me.polygons:
        p.material_index = fmat[p.index]
        p.use_smooth = True

    # ---- weighted normals with a per-piece crease angle
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    fn = [f.normal.copy() for f in bm.faces]
    fa = [f.calc_area() for f in bm.faces]
    loopn = [None] * len(me.loops)
    for f in bm.faces:
        cthr = math.cos(math.radians(fthr[f.index])) if fthr[f.index] < 179 else -2
        for lp in f.loops:
            if vfix[lp.vert.index] is not None:
                loopn[lp.index] = vfix[lp.vert.index]; continue
            acc = Vector((0, 0, 0))
            for f2 in lp.vert.link_faces:
                if fn[f.index].dot(fn[f2.index]) >= cthr:
                    acc += fn[f2.index] * fa[f2.index]
            if acc.length < 1e-9:
                acc = fn[f.index]
            loopn[lp.index] = acc.normalized()
    vnorm = [vfix[v.index] if vfix[v.index] is not None else v.normal.copy() for v in bm.verts]

    # ---- ambient occlusion + top light, baked into colour
    bvh = BVHTree.FromBMesh(bm)
    mnz = min(v.z for v in verts); mxz = max(v.z for v in verts)
    H = max(0.2, mxz - mnz)
    rnd = random.Random(7)
    dirs = []
    for i in range(14):
        z = (i + 0.5) / 14
        a = i * 2.39996
        r = math.sqrt(1 - z * z)
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    aos = []
    for i, v in enumerate(verts):
        if vglow[i]:
            aos.append(1.0); continue
        n = vnorm[i]
        q = Vector((0, 0, 1)).rotation_difference(n)
        o = v + n * (0.012 * H)
        hit = 0.0
        for d in dirs:
            wd = q @ d
            loc, nn, idx, dist = bvh.ray_cast(o, wd, 0.3 * H)
            if loc is not None:
                hit += 1 - dist / (0.3 * H)
        occ = hit / len(dirs)
        k = 1 - (1 - m.ao) * min(1.0, occ * 1.5)
        k *= 0.80 + 0.2 * (n.z * 0.5 + 0.5)                       # top light
        k *= 0.84 + 0.16 * min(1.0, (v.z - mnz) / (0.45 * H))     # ground shade
        aos.append(k)
    bm.free()

    ca = me.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')
    for lp in me.loops:
        c = cols[lp.vertex_index]; k = aos[lp.vertex_index]
        ca.data[lp.index].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    # the tint mask: js/models.js recolours a variant only where this is > 0 (glTF custom attribute _TINT)
    ta = me.attributes.new(name="_TINT", type='FLOAT', domain='POINT')
    ta.data.foreach_set('value', [max(0.0, min(1.0, x)) for x in vtint])
    me.normals_split_custom_set([tuple(n) for n in loopn])

    ob = bpy.data.objects.new(m.name, me)
    scene.collection.objects.link(ob)

    # ---- armature (all bones point +Y with roll 0, so every rest rotation is identity)
    used = set(b for w in wts for b in w)
    arm = bpy.data.armatures.new(m.name + "_rig")
    ao = bpy.data.objects.new(m.name + "_rig", arm)
    scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    bl = 0.08 * max(0.5, m.size)
    for name, (head, parent) in m.bones.items():
        eb = arm.edit_bones.new(name)
        eb.head = head; eb.tail = head + Vector((0, bl, 0)); eb.roll = 0
    for name, (head, parent) in m.bones.items():
        if parent:
            arm.edit_bones[name].parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in m.bones:
        ob.vertex_groups.new(name=name)
    for i, w in enumerate(wts):
        for b, x in w.items():
            ob.vertex_groups[b].add([i], x, 'REPLACE')
    ob.parent = ao
    md = ob.modifiers.new("Armature", "ARMATURE"); md.object = ao

    me.calc_loop_triangles()
    tris = len(me.loop_triangles)
    stats = dict(name=m.name, tris=tris, bones=len(m.bones), mats=len(matnames),
                 h=round(mxz, 2), w=round(max(v.x for v in verts) - min(v.x for v in verts), 2),
                 d=round(max(v.y for v in verts) - min(v.y for v in verts), 2))
    if out_dir:
        m._lift = _ground(m, verts, wts)
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, m.name + ".glb")
        for o in scene.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_skins=True,
                                  export_animations=False, export_yup=True, export_apply=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                                  export_materials='EXPORT', export_normals=True, export_texcoords=False, export_attributes=True,
                                  export_cameras=False, export_lights=False, export_extras=False)
        _patch_anims(path, m)
        stats['kb'] = os.path.getsize(path) // 1024
    return stats


# ------------------------------------------------------------------ keeping clips above the floor

def _clip_frames(dur, fps=30):
    return max(2, int(round(dur * fps)) + 1)


def _ground(m, verts, wts, fps=30):
    """Skin the finished mesh at every baked frame of every clip (the same linear-blend skinning the game does)
    and return {clip: [{bone: (dx, dy, dz) added to its pose loc} per frame]} that keeps the model on the floor.

    Every frame, bones are walked parents first. A bone whose own vertices (the ones it weighs most) dip more
    than m.floor_tol under the floor is raised by exactly that much, with everything hanging off it: a front paw
    under a body that pitches into a bite folds up under the body instead of the whole rat rising (round 2
    raised the root, widened and smoothed, which read as a hop of up to 11 cm). In the planted clips (idle,
    attack, hit, for a model whose rest pose stands on the floor) two more things hold it down: if the pose
    lifts every vertex off the floor the root comes down until something touches, and a foot that rests on the
    floor and is only carried up by a tilting parent (none of its chain turns 20 degrees in the clip) is held
    at its rest height, up to 60% of its leg length. Corrections are exact per frame: the pose is continuous,
    so they are too. Death: a corpse that ends up to 12 cm above the floor sinks onto it over the back half.
    Prints one MON floor line per model: per clip the root shift and the biggest part shift."""
    import numpy as np
    names = list(m.bones)
    bi = {b: i for i, b in enumerate(names)}
    order = []

    def visit(b):
        if b in order:
            return
        if m.bones[b][1]:
            visit(m.bones[b][1])
        order.append(b)
    for b in names:
        visit(b)
    nb = len(names)
    kids = {b: [] for b in names}
    for b in names:
        if m.bones[b][1]:
            kids[m.bones[b][1]].append(b)
    sub = {}

    def subtree(b):
        if b not in sub:
            out = [bi[b]]
            for k in kids[b]:
                out += subtree(k)
            sub[b] = out
        return sub[b]
    chain = {}
    for b in names:
        c, x = [], b
        while x and x != 'root':
            c.append(x); x = m.bones[x][1]
        chain[b] = c
    n = len(verts)
    Vh = np.ones((n, 4)); Vh[:, :3] = np.array([tuple(v) for v in verts])
    Wm = np.zeros((n, nb))
    for i, w in enumerate(wts):
        top = sorted(w.items(), key=lambda kv: -kv[1])[:4]          # the exporter keeps four influences
        tot = sum(x for _, x in top) or 1.0
        for b, x in top:
            Wm[i, bi[b]] = x / tot
    dom = Wm.argmax(axis=1)
    own = {b: np.nonzero(dom == bi[b])[0] for b in names}
    rest_low = float(Vh[:, 2].min())
    floor = min(-m.floor_tol, rest_low - 0.004)                      # a model that rests a hair under 0 is left alone
    stand = max(rest_low, 0.0)                                       # where a planted model's lowest point belongs
    grounded = rest_low < 0.05                                       # flyers and floaters rest above the floor
    skip = set() if m.floor is True else set(m.clips) if not m.floor else set(m.floor)
    planted = set(m.planted) if m.planted is not None else ({'idle', 'attack', 'hit'} if grounded else set())
    planted -= set(m.airborne)
    rest_b = {b: float(Vh[own[b], 2].min()) for b in names if len(own[b])}
    support = {b for b in rest_b if b != 'root' and rest_b[b] <= max(rest_low, 0.0) + 0.02}
    if m.pin is not True:
        support = support & set(m.pin or ())

    def zrows(pose):
        """(Z, R): Z[:, j] = the row of bone j's skinning matrix that gives world z; R[b] = world 3x3 of bone b."""
        Wd, R = {}, {}
        Z = np.zeros((4, nb))
        for b in order:
            hd, par = m.bones[b]
            v = pose.get(b) or P()
            L = Matrix.Translation((hd if par is None else hd - m.bones[par][0]) + Vector(v[0:3])) @ \
                (Euler((math.radians(v[3]), math.radians(v[4]), math.radians(v[5])), 'XYZ').to_matrix() @ Matrix.Diagonal(Vector(v[6:9]))).to_4x4()
            Wd[b] = L if par is None else Wd[par] @ L
            R[b] = Wd[b].to_3x3()
            Z[:, bi[b]] = (Wd[b] @ Matrix.Translation(-hd))[2][:]
        return Z, R

    def low_of(Z, idx=None):
        if idx is None:
            return float(((Vh @ Z) * Wm).sum(axis=1).min())
        return float(((Vh[idx] @ Z) * Wm[idx]).sum(axis=1).min())

    out, report = {}, []
    for cname, (dur, fn, loop) in m.clips.items():
        nfr = _clip_frames(dur, fps)
        poses = [m.pose_at(cname, f / (nfr - 1)) for f in range(nfr)]
        frames = [dict() for _ in range(nfr)]
        out[cname] = frames
        if cname in skip:
            continue
        plant = cname in planted
        # a foot is held down only where its whole chain keeps still: a leg raised to strike stays raised
        turn = {}
        for p in poses:
            for b, v in p.items():
                if b != 'root':
                    turn[b] = max(turn.get(b, 0.0), abs(v[3]) + abs(v[4]) + abs(v[5]), 400 * max(0.0, v[2]))
        passive = {b for b in support if all(turn.get(x, 0.0) < 20 for x in chain[b])} if plant else set()
        worst, rmax, rmin, pmax, pmin, pb, lows = 0.0, 0.0, 0.0, 0.0, 0.0, '', []
        for f in range(nfr):
            Z, R = zrows(poses[f])
            dz = {}                                                   # world z shift per bone (carries its subtree)
            low = low_of(Z)
            pf = floor if cname != 'death' or getattr(m, 'death_floor', None) is None else floor + (m.death_floor - floor) * seg(f / (nfr - 1), 0.25, 0.6)      # m.death_floor: how high its remains lie, for a model that asks
            worst = min(worst, low - floor)
            if plant and low > stand:
                dz['root'] = stand - low; Z[3, :] += dz['root']
            for b in order:
                if b == 'root' or not len(own[b]):
                    continue
                lb = low_of(Z, own[b])
                d = 0.0
                if lb < pf:
                    d = pf - lb
                elif b in passive and lb > rest_b[b] + 0.002:
                    d = -min(lb - rest_b[b], 0.6 * max(0.05, m.bones[b][0].z - rest_low))
                if d:
                    dz[b] = d; Z[3, subtree(b)] += d
                    if abs(d) > max(pmax, -pmin):
                        pb = b
                    pmax = max(pmax, d); pmin = min(pmin, d)
            low = low_of(Z)
            if low < floor:                                           # what is left (blends, the root's own vertices)
                dz['root'] = dz.get('root', 0.0) + floor - low; low = floor
            lows.append(low)
            for b, d in dz.items():
                par = m.bones[b][1]
                loc = Vector((0, 0, d)) if par is None else R[par].inverted_safe() @ Vector((0, 0, d))
                frames[f][b] = (loc.x, loc.y, loc.z)
        if cname == 'death' and m.settle and grounded and 0.01 < lows[-1] - stand <= 0.12:
            gap = lows[-1] - stand
            for f in range(nfr):
                d = min(gap * seg(f / (nfr - 1), 0.4, 0.8), max(0.0, lows[f] - floor))
                if d > 0:
                    r = frames[f].get('root', (0.0, 0.0, 0.0)); frames[f]['root'] = (r[0], r[1], r[2] - d)
        for fr in frames:
            rz = fr.get('root', (0, 0, 0))[2]
            rmax = max(rmax, rz); rmin = min(rmin, rz)
        report.append((cname, worst, rmax, rmin, pmax, pmin, pb))
    print("MON floor %-22s rest %.3f %s  %s" % (m.name, rest_low, 'stands' if grounded else 'floats', "  ".join(
        "%s[root %+.0f/%+.0f part %+.0f/%+.0f %s]" % (c, up * 100, dn * 100, pu * 100, pd * 100, b) if (up or dn or pu or pd) else "%s ok" % c
        for c, w, up, dn, pu, pd, b in report)))
    return out


# ------------------------------------------------------------------ GLB animation writer

def _patch_anims(path, m, fps=30):
    with open(path, 'rb') as f:
        data = f.read()
    magic, ver, total = struct.unpack_from('<III', data, 0)
    off = 12
    jlen, jtype = struct.unpack_from('<II', data, off); off += 8
    js = json.loads(data[off:off + jlen].decode('utf8')); off += jlen
    blen, btype = struct.unpack_from('<II', data, off); off += 8
    binb = bytearray(data[off:off + blen])
    node_of = {n.get('name'): i for i, n in enumerate(js['nodes'])}
    # The exporter turns Z-up into Y-up on the root bone only: every other bone keeps Blender axes
    # relative to its parent, with an identity rest rotation.
    for b, (hd, par) in m.bones.items():
        r = js['nodes'][node_of[b]].get('rotation', [0, 0, 0, 1])
        if par:
            assert abs(abs(r[3]) - 1) < 1e-4, "bone %s rest rotation is not identity: %r" % (b, r)

    def add_acc(floats, typ, n, minmax=False):
        while len(binb) % 4:
            binb.append(0)
        bo = len(binb)
        binb.extend(struct.pack('<%df' % len(floats), *floats))
        js['bufferViews'].append(dict(buffer=0, byteOffset=bo, byteLength=len(floats) * 4))
        acc = dict(bufferView=len(js['bufferViews']) - 1, componentType=5126, count=n, type=typ)
        if minmax:
            acc['min'] = [min(floats)]; acc['max'] = [max(floats)]
        js['accessors'].append(acc)
        return len(js['accessors']) - 1

    anims = []
    for cname, (dur, fn, loop) in m.clips.items():
        nfr = _clip_frames(dur, fps)
        times = [dur * i / (nfr - 1) for i in range(nfr)]
        poses = [m.pose_at(cname, i / (nfr - 1)) for i in range(nfr)]
        lift = getattr(m, '_lift', {}).get(cname)
        if lift:
            for i, p in enumerate(poses):                              # the floor fix (_ground): shift these bones this frame
                for b, d in lift[i].items():
                    r = list(p.get(b) or P()); r[0] += d[0]; r[1] += d[1]; r[2] += d[2]; p[b] = r
        touched = sorted(set(b for p in poses for b in p))
        t_acc = add_acc(times, 'SCALAR', nfr, True)
        samplers, channels = [], []
        for b in touched:
            assert b in m.bones, "clip %s of %s poses unknown bone %r" % (cname, m.name, b)
            ni = node_of[b]
            rest_t = js['nodes'][ni].get('translation', [0, 0, 0])
            rr = js['nodes'][ni].get('rotation', [0, 0, 0, 1])
            rest_q = Quaternion((rr[3], rr[0], rr[1], rr[2]))
            is_root = m.bones[b][1] is None
            T, R, S = [], [], []
            prev = None
            for p in poses:
                v = p.get(b) or P()
                T += [rest_t[0] + v[0], rest_t[1] + v[2], rest_t[2] - v[1]] if is_root else [rest_t[0] + v[0], rest_t[1] + v[1], rest_t[2] + v[2]]
                q = rest_q @ Euler((math.radians(v[3]), math.radians(v[4]), math.radians(v[5])), 'XYZ').to_quaternion()
                g = [q.x, q.y, q.z, q.w]
                if prev and sum(a * c for a, c in zip(prev, g)) < 0:
                    g = [-a for a in g]
                prev = g
                R += g
                S += [v[6], v[7], v[8]]
            for arr, typ, pth in ((T, 'VEC3', 'translation'), (R, 'VEC4', 'rotation'), (S, 'VEC3', 'scale')):
                # skip constant tracks that sit at rest
                rest = rest_t if pth == 'translation' else rr if pth == 'rotation' else [1, 1, 1]
                k = len(rest)
                if all(abs(arr[i] - rest[i % k]) < 1e-5 for i in range(len(arr))):
                    continue
                samplers.append(dict(input=t_acc, output=add_acc(arr, typ, nfr), interpolation='LINEAR'))
                channels.append(dict(sampler=len(samplers) - 1, target=dict(node=ni, path=pth)))
        if channels:
            anims.append(dict(name=cname, samplers=samplers, channels=channels))
    if anims:
        js['animations'] = anims
    while len(binb) % 4:
        binb.append(0)
    js['buffers'][0]['byteLength'] = len(binb)
    jb = json.dumps(js, separators=(',', ':')).encode('utf8')
    while len(jb) % 4:
        jb += b' '
    out = struct.pack('<III', magic, ver, 12 + 8 + len(jb) + 8 + len(binb)) + struct.pack('<II', len(jb), jtype) + jb + struct.pack('<II', len(binb), btype) + bytes(binb)
    with open(path, 'wb') as f:
        f.write(out)


# ------------------------------------------------------------------ registry + runner

REG = {}


def model(name, tris=3500, size=1.0):
    def wrap(fn):
        REG[name] = (fn, tris, size)
        return fn
    return wrap


def run(argv=None):
    """blender -b --factory-startup --python tools/art/monsters.py -- [name ...] [--out dir]"""
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = OUT
    if '--out' in argv:
        i = argv.index('--out'); out = argv[i + 1]; del argv[i:i + 2]
    names = [a for a in argv if not a.startswith('--')] or sorted(REG)
    bad = 0
    for n in names:
        if n not in REG:
            print("MON ?? unknown model", n); bad += 1; continue
        fn, tris, size = REG[n]
        m = Model(n, tris, size)
        fn(m)
        for c in ('idle', 'move', 'attack', 'hit', 'death'):
            if c not in m.clips:
                print("MON !! %s has no %s clip" % (n, c)); bad += 1
        st = build(m, out)
        flag = '' if st['tris'] <= tris * 1.08 else '  OVER BUDGET %d' % tris
        print("MON ok %-22s tris=%-6d bones=%-3d mats=%d  %.2fw x %.2fd x %.2fh  %dkB%s" % (n, st['tris'], st['bones'], st['mats'], st['w'], st['d'], st['h'], st.get('kb', 0), flag))
    print("MON done %d models, %d problems" % (len(names), bad))
