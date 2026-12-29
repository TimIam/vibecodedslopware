import sys; sys.path.insert(0,sys.argv[1])
from lib import *; from cast import C; import json
W,OUT=sys.argv[2],sys.argv[3]
def sc(k):
    for p,v in (("w_laugh",.8),("w_throw",.8),("w_jump",1.12),("w_fall",1.12),("w_",.62),("m_",.55),("p_arms",.62),("p_arm",1),("p_",.62),("goat",.6),("cow",.62),("parrot",.42),("pig",.6),("boat",.75),("teeth",.8),("hay",.7),("geese",.8),("hook",.6),("wh",.55),("pot",.7)):
        if k.startswith(p): return v
    return 1
I={}
for k in C:
    i=cv2.imread(f"{W}/cut1/{k}.png",-1); s=sc(k); I[k]=cv2.resize(i,None,fx=s,fy=s,interpolation=cv2.INTER_AREA) if s!=1 else i
A=np.zeros((4096,4096,4),np.uint8); A[...,:3]=246; x=y=h=0; J={}
for k in sorted(I,key=lambda k:-I[k].shape[0]):
    i=I[k]; H,w=i.shape[:2]
    if x+w+4>4096: x=0; y+=h+4; h=0
    A[y:y+H,x:x+w]=i; mm=cv2.morphologyEx((i[...,3]>128).astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(2,(25,25))); xx=np.where(mm)[1]; J[k]=[x,y,w,H,round(float(xx.mean())/w,3) if len(xx) else .5]; x+=w+4; h=max(h,H)
Hh=(y+h+3)//4*4
A=A[:Hh]; cv2.imwrite(f"{OUT}/cast.webp",A,[cv2.IMWRITE_WEBP_QUALITY,86]); json.dump({"size":[4096,Hh],"f":J},open(f"{OUT}/cast.json","w"),separators=(",",":"))
def tone(g): return np.clip((g.astype(np.float32)-18)/(178-18),0,1)*236+12
def save(n,g,s,q=80): cv2.imwrite(f"{OUT}/{n}.webp",cv2.resize(tone(g),None,fx=s,fy=s,interpolation=cv2.INTER_AREA).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
R=lambda k: cv2.imread(f"{W}/plates/{k}.png",0)
p=R("P_pano"); p=p[:,:9560]; save("pano0",p[:,:4780],.7); save("pano1",p[:,4780:],.7)
save("b_kitchen",R("P_kitchen")[:,:950],.8); save("b_river",R("P_river"),.8); save("b_landing",R("P_landing"),.8); save("b_whistles",R("P_whistles"),.8); save("b_goat",one(6500)*0+R("goatwall") if 0 else one(5640)[:,560:],.8)
save("b_wall",one(8212)[:,680:],.8); save("b_end",one(10880),.9); save("b_teeth",one(9230)[:,:780],.8)
d=np.median(np.stack(list(rng(1775,1800,3).values())),0).astype(np.uint8); d[:,820:]=one(1735)[:,820:]; save("b_deck",d,.8)
raw,med=one(1198),R("bridge"); b=raw.copy(); b[470:,:740]=med[470:,:740]
hands=np.zeros_like(b); hb=(b[500:800,190:345]<62).astype(np.uint8); hands[500:800,190:345]=cv2.dilate(cv2.morphologyEx(hb,cv2.MORPH_OPEN,np.ones((13,13),np.uint8)),np.ones((15,15),np.uint8)); b=cv2.inpaint(b,hands,5,cv2.INPAINT_TELEA)
mir=raw[:,::-1]; ww=np.clip((np.arange(1300)-300)/24,0,1)*np.clip((664-np.arange(1300))/24,0,1); vv=np.clip((np.arange(1080)-462)/16,0,1)[:,None]*ww[None]; b=(b*(1-vv)+mir*vv).astype(np.uint8) # mirror the clean right half over the gap
ring=raw[560:830,732:850]; b[560:830,614:732]=ring[:,::-1]; b[560:830,732:850]=ring # one whole life ring from its clean right half
u=np.linspace(0,1,176)[None]; L=cv2.GaussianBlur(b[560:808,436:452].astype(np.float32),(0,0),5).mean(1)[:,None]; Rr=cv2.GaussianBlur(raw[560:808,852:872].astype(np.float32),(0,0),5).mean(1)[:,None]; b[590:786,452:628]=(L*(1-u)+Rr*u+np.random.default_rng(1).normal(0,2,(248,176)))[30:226]
fl=np.zeros_like(b); cv2.circle(fl,(652,908),36,255,-1); b=cv2.inpaint(b,fl,5,cv2.INPAINT_TELEA)
save("b_bridge",b,.9)
print(A.shape)
V=(A[...,:3]*(A[...,3:]/255.)+np.array([150,110,60])*(1-A[...,3:]/255.)).astype(np.uint8); cv2.imwrite(f"{W}/atlas_view.png",cv2.resize(V,(1800,int(1800*Hh/4096)),interpolation=3))
T=[cv2.resize(cv2.imread(f"{OUT}/{n}.webp",0),(300,249)) for n in ("b_kitchen","b_deck","b_bridge","b_wall","b_goat","b_end")]; cv2.imwrite(f"{W}/bview.png",np.hstack(T))

t=[]
for k in [k for k in C if k.startswith("w_")]:
    i=cv2.imread(f"{W}/cut1/{k}.png",-1).astype(np.float32); f=min(290/i.shape[1],270/i.shape[0]); i=cv2.resize(i,None,fx=f,fy=f,interpolation=3); z=np.full((300,300,3),(150,110,60),np.float32); a=i[...,3:]/255; h,w=i.shape[:2]; z[25:25+h,:w]=z[25:25+h,:w]*(1-a)+i[...,:3]*a; cv2.putText(z,k,(4,16),0,.5,(255,)*3,1); t.append(z)
while len(t)%6: t.append(np.zeros((300,300,3),np.float32))
z=np.vstack([np.hstack(t[i:i+6]) for i in range(0,len(t),6)]); br=cv2.cvtColor(cv2.resize(cv2.imread(f"{OUT}/b_bridge.webp",0),(1800,1495))[500:1400],cv2.COLOR_GRAY2BGR).astype(np.float32); cv2.imwrite(f"{W}/wview.png",np.vstack([z,cv2.resize(br,(900,450)).repeat(1,1) if 0 else np.hstack([cv2.resize(br,(900,450)),np.zeros((450,900,3),np.float32)])]))
