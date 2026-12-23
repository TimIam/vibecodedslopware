# Rebuilds app/models/3d/bear.glb from the auto-rigged Meshy model. The source is in git history:
#   git show 2298fd2:orbital-bear/app/model/bear-rigged.glb > bear-rigged.glb
#   blender --background --factory-startup --python bear.py -- bear-rigged.glb <out.glb>
import bpy, sys, bmesh, math
from mathutils import Vector
src, dst = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
if 'Icosphere' in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects['Icosphere'])
ob = bpy.data.objects['char1']; me = ob.data
img = [i for i in bpy.data.images if i.size[0] == 2048][0]; W, H = img.size; px = list(img.pixels)
def sample(u, v):
    x = min(W-1, max(0, int((u % 1) * W))); y = min(H-1, max(0, int((v % 1) * H))); i = (y*W + x)*4; return px[i], px[i+1], px[i+2]
uv = me.uv_layers.active.data
col = [[] for _ in me.vertices]
for l in me.loops: col[l.vertex_index].append(sample(*uv[l.index].uv))
# colour of a vertex = average of its corners
avg = [tuple(sum(c[k] for c in cs)/max(1, len(cs)) for k in range(3)) for cs in col]
P = [ob.matrix_world @ v.co for v in me.vertices]
print("SPACE", [round(min(p[i] for p in P), 3) for i in range(3)], [round(max(p[i] for p in P), 3) for i in range(3)])

def lum(c): return (c[0]+c[1]+c[2])/3
def sm(a,b,x): t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
def furry(c): r,g,b=c; return r > g*1.12 and r > b*1.45
# ---- 1. which vertices are bear, which are suit
adj=[[] for _ in me.vertices]
for e in me.edges: a,b=e.vertices; adj[a].append(b); adj[b].append(a)
def inside(p): return ((p.x/0.20)**2+((p.y+0.05)/0.24)**2+((p.z-1.56)/0.19)**2) < 1
head=[False]*len(P)
for i,(p,c) in enumerate(zip(P,avg)):
    r=math.hypot(p.x,p.y+0.02)
    if p.z>1.33 and r<0.27: head[i]= (furry(c) and (p.z>1.44 or r<0.205)) or inside(p) or (p.y<-0.10 and abs(p.x)<0.15 and p.z>1.43)
for i,p in enumerate(P):
    if p.y<-0.10 and abs(p.x)<0.15 and p.z>1.43: head[i]=True
    if math.hypot(p.x,p.y+0.02)<0.178 and p.z>1.36 and p.y<0.05: head[i]=True
for it in range(3): # tidy lone vertices
    h2=head[:]
    for i in range(len(P)):
        if P[i].z>1.33 and adj[i] and math.hypot(P[i].x,P[i].y)<0.3:
            n=sum(head[j] for j in adj[i])/len(adj[i])
            if n>0.75: h2[i]=True
            elif n<0.25 and not (P[i].y<-0.10 and abs(P[i].x)<0.15 and P[i].z>1.43): h2[i]=False
    head=h2
print("HEAD", sum(head), "z", round(min(P[i].z for i in range(len(P)) if head[i]),3), "maxr", round(max(math.hypot(P[i].x,P[i].y) for i in range(len(P)) if head[i]),3))
# ---- 2. weights: the collar belongs to the chest, the fur to the head
G={g.name:g for g in ob.vertex_groups}; idx={g.index:g.name for g in ob.vertex_groups}
HEADS={'Head','neck','headfront','head_end'}
for v in me.vertices:
    p=P[v.index]
    w={idx[g.group]:g.weight for g in v.groups if g.weight>0}
    if head[v.index]:
        t=sm(1.37,1.47,p.z); new={'Head':t,'Spine':1-t}
    elif p.z>1.2 and any(k in HEADS for k in w):
        moved=sum(w.pop(k,0) for k in list(w) if k in HEADS); w['Spine']=w.get('Spine',0)+moved; new=w
    else: continue
    for g in list(v.groups): G[idx[g.group]].remove([v.index])
    tot=sum(new.values()) or 1
    for k,x in new.items():
        if x>0.001: G[k].add([v.index],x/tot,'REPLACE')
# collar measurements for the helmet
ring=[P[i] for i in range(len(P)) if not head[i] and 1.30<P[i].z<1.50 and 0.17<math.hypot(P[i].x,P[i].y+0.02)<0.262 and max(avg[i])-min(avg[i])<0.08]
fr=[p for p in ring if p.y<-0.15 and abs(p.x)<0.06]; bk=[p for p in ring if p.y>0.12 and abs(p.x)<0.08]; sd=[p for p in ring if abs(p.y)<0.05 and abs(p.x)>0.17]
f=lambda q:[(round(min(p[i] for p in q),3),round(max(p[i] for p in q),3)) for i in range(3)] if q else None
print("RING front",f(fr),"back",f(bk),"side",f(sd))
# ---- 3. exact patch positions, from the texture itself
def scan(sx):
    hit=[]
    me.calc_loop_triangles()
    for t in me.loop_triangles:
        a,b,c=[P[i] for i in t.vertices]; m=(a+b+c)/3
        if not (0.2<m.x*sx<0.42 and 1.25<m.z<1.46): continue
        ua,ub,uc=[uv[l].uv for l in t.loops]
        n=(b-a).cross(c-a); area=n.length/2
        if area<1e-9: continue
        N=max(3,int(math.sqrt(area)/0.0025))
        for i in range(N):
            for j in range(N-i):
                x=(i+0.33)/N; y=(j+0.33)/N; z=1-x-y; q=ua*x+ub*y+uc*z; col=sample(*q)
                if max(col)-min(col)>0.16: hit.append((a*x+b*y+c*z, n.normalized()))
    if not hit: print("PATCH",sx,"none"); return
    C=sum((h[0] for h in hit),Vector())/len(hit); Nn=sum((h[1] for h in hit),Vector()).normalized()
    X=Vector((1,0,0)); U=(X-Nn*X.dot(Nn)).normalized(); V=Nn.cross(U)
    us=sorted((h[0]-C).dot(U) for h in hit); vs=sorted((h[0]-C).dot(V) for h in hit); k=len(us)
    print("PATCH",sx,k,"C",[round(x,4) for x in C],"N",[round(x,3) for x in Nn],"U",[round(x,3) for x in U],"V",[round(x,3) for x in V],"urange",round(us[k//50],3),round(us[-k//50],3),"vrange",round(vs[k//50],3),round(vs[-k//50],3))
scan(-1); scan(1)
# ---- 4. smoother head
sel=set(i for i in range(len(P)) if head[i])
bm=bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
layer=bm.verts.layers.float.new('_fur'); 
for v in bm.verts:
    i=v.index
    if head[i]:
        p=P[i]; c=avg[i]
        f1=1.0 if furry(c) else (0.02 if (p.z<1.47 and p.y>-0.12) or (p.y>0.10 and p.z<1.54) else (1.0 if lum(c)>0.12 else 0.25))
        muzzle=1-sm(0.05,0.13,math.hypot(p.x/1.05,(p.z-1.515)/0.85)) if p.y<-0.10 else 0; muzzle*=sm(-0.16,-0.25,p.y)
        eyes=max(0,1-min(math.hypot(p.x-s*0.057,p.z-1.578) for s in (-1,1))/0.035) if p.y<-0.12 else 0
        v[layer]=max(0.0,f1*(1-0.92*muzzle)*(1-min(1,eyes*1.6)))*(0.35+0.65*sm(1.38,1.46,p.z))+0.001
    else: v[layer]=0.0
edges=[e for e in bm.edges if all(v.index in sel for v in e.verts)]
bmesh.ops.subdivide_edges(bm,edges=edges,cuts=1,use_grid_fill=True,smooth=0.8,smooth_falloff='SMOOTH')
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
bm.to_mesh(me); bm.free(); me.update()
for poly in me.polygons: poly.use_smooth=True
print("VERTS",len(me.vertices),"TRIS",len(me.polygons))
if dst!='x':
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_attributes=True,export_image_format='WEBP',export_image_quality=92,export_animations=False,export_yup=True,export_skins=True,export_morph=False)
    import os; print("SAVED",os.path.getsize(dst))
