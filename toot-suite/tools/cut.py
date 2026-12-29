import sys; sys.path.insert(0,sys.argv[1])
from lib import *; from cast import C; from concurrent.futures import ProcessPoolExecutor
W=sys.argv[2]
def largest(m):
    n,l,s,_=cv2.connectedComponentsWithStats(m,connectivity=8)
    return (l==1+int(np.argmax(s[1:,4]))).astype(np.uint8) if n>1 else m
def go(k):
    f,(x0,y0,x1,y1),o=C[k]; g=one(f); pl=cv2.imread(f"{W}/plates/{o['plate']}.png",0) if "plate" in o else (one(o["platef"]) if "platef" in o else None)
    if o.get("reg"):
        a=g[0:480].astype(np.float32); (dx,dy),_=cv2.phaseCorrelate(pl[0:480].astype(np.float32),a,cv2.createHanningWindow((1300,480),cv2.CV_32F))
        pl=cv2.warpAffine(pl,np.float32([[1,0,dx],[0,1,dy]]),(1300,1080),borderMode=cv2.BORDER_REPLICATE); pl=np.where(pl<110,cv2.erode(pl,np.ones((5,5),np.uint8)),pl)
    ink=g<o.get("dark",88)
    if o.get("bh"): ink|=cv2.morphologyEx(g,cv2.MORPH_BLACKHAT,cv2.getStructuringElement(2,(17,17)))>38
    if pl is not None: ink&=cv2.absdiff(g,pl)>o.get("diff",18)
    ink=ink[y0:y1,x0:x1].astype(np.uint8); ink=cv2.morphologyEx(ink,cv2.MORPH_CLOSE,np.ones((o.get("close",3),)*2,np.uint8))
    if "vclose" in o: ink=cv2.morphologyEx(ink,cv2.MORPH_CLOSE,np.ones((o["vclose"],3),np.uint8))
    if "drop" in o:
        n,l,st,_=cv2.connectedComponentsWithStats(ink,connectivity=8)
        for j in range(1,n):
            if st[j,4]<o["drop"]: ink[l==j]=0
    p=cv2.copyMakeBorder(ink,2,2,2,2,cv2.BORDER_CONSTANT,value=0); q=p.copy(); cv2.floodFill(q,None,(0,0),2)
    m=(q!=2).astype(np.uint8)
    if "open" in o: m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(2,(o["open"],)*2))
    m=largest(m)[2:-2,2:-2]; c=None
    if "zap" in o: zx0,zy0,zx1,zy1=o["zap"]; m[zy0-y0:zy1-y0,zx0-x0:zx1-x0]=0; m=largest(m)
    if o.get("vclose"):
        full=(q!=2).astype(np.uint8)[2:-2,2:-2]; body=cv2.morphologyEx(full,cv2.MORPH_OPEN,cv2.getStructuringElement(2,(17,17))); body=cv2.dilate(body,np.ones((9,9),np.uint8))&full
        core=largest(cv2.morphologyEx(body,cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(41,41)))); yy,xx=np.mgrid[0:full.shape[0],0:full.shape[1]]; edge=782+35*(xx+x0)/760-y0
        cx=np.where(core)[1]; near=(xx>cx.min()-20)&(xx<cx.max()+175)
        limb=full&cv2.dilate(core,np.ones((35,35),np.uint8))&(np.abs(yy-edge)>13); tail=full&(yy>edge+16)&near
        m=largest(core|limb.astype(np.uint8)|tail.astype(np.uint8)); add=(m>0)&(full==0); bgpix=cv2.absdiff(g,pl)[y0:y1,x0:x1]<30
        g=g.copy(); sub=g[y0:y1,x0:x1]; sub[add&bgpix]=172; line=(m>0)&(np.abs(yy-edge)<8)&bgpix&(cv2.absdiff(g,pl)[y0:y1,x0:x1]<22); 
    c=g[y0:y1,x0:x1]
    if o.get("shape")=="rect": m=np.ones_like(m)
    if o.get("shape")=="ell": m=np.zeros_like(m); cv2.ellipse(m,(m.shape[1]//2,m.shape[0]//2),(m.shape[1]//2-3,m.shape[0]//2-3),0,0,360,1,-1)
    if pl is not None and "vclose" not in o:   # see-through gaps the ink encloses
        h=((cv2.GaussianBlur(cv2.absdiff(c,pl[y0:y1,x0:x1]),(5,5),0)<7)&(m>0)&(ink==0)).astype(np.uint8); h=cv2.morphologyEx(h,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); m[h>0]=0
    ys,xs=np.where(m); a,b,d,e=xs.min(),xs.max()+1,ys.min(),ys.max()+1; pad=14
    m=cv2.copyMakeBorder(m[d:e,a:b],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0); c=cv2.copyMakeBorder(c[d:e,a:b],pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0)
    v=np.clip((c.astype(np.float32)-24)/(172-24),0,1)**.9*232+14
    ms=cv2.GaussianBlur(m.astype(np.float32),(3,3),0); rim=cv2.GaussianBlur(cv2.dilate(m,cv2.getStructuringElement(2,(17,17))).astype(np.float32),(5,5),0); rim=np.clip((rim-.25)*2,0,1)
    out=np.dstack([v*ms+246*(1-ms)]*3+[rim*255]).astype(np.uint8); cv2.imwrite(f"{W}/cut1/{k}.png",out); return k,out.shape[1],out.shape[0],int(m.sum())
if __name__=="__main__":
    with ProcessPoolExecutor(6) as p: R=list(p.map(go,C))
    T=[]
    for k,w,h,_ in R:
        i=cv2.imread(f"{W}/cut1/{k}.png",-1).astype(np.float32); s=min(196/w,180/h); i=cv2.resize(i,(max(1,int(w*s)),max(1,int(h*s))),interpolation=3); t=np.full((200,200,3),(150,110,60),np.float32); a=i[...,3:]/255
        y,x=18,(200-i.shape[1])//2; H=i.shape[0]; t[y:y+H,x:x+i.shape[1]]=t[y:y+H,x:x+i.shape[1]]*(1-a)+i[...,:3]*a; cv2.putText(t,f"{k} {w}x{h}",(3,13),0,.42,(255,255,255),1); T.append(t)
    while len(T)%9: T.append(np.zeros((200,200,3),np.float32))
    cv2.imwrite(f"{W}/cut1_sheet.png",np.vstack([np.hstack(T[i:i+9]) for i in range(0,len(T),9)]))
