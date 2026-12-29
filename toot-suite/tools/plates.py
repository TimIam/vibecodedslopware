import sys; sys.path.insert(0,sys.argv[1])
from lib import *; from concurrent.futures import ProcessPoolExecutor
P={"dock":(3960,4082,4),"kitchen":(6470,7700,30),"goatwall":(5640,6040,12),"bridge":(1190,1300,3),"potato":(10170,10900,20),"pigwall":(8200,8900,18),"river":(3305,3345,3),"landing":(2930,3130,8),"parrot":(1870,2010,6),"deck":(1735,2130,9),"hill":(4875,5010,6),"whistles":(1000,1190,8),"cowteeth":(9240,9880,18)}
out=sys.argv[2]
def go(k):
    a,b,s=P[k]; F=rng(a,b,s); A=np.stack(list(F.values())); cv2.imwrite(f"{out}/{k}.png",np.median(A,0).astype(np.uint8)); return k,len(F)
def pano(_):
    F=rng(4313,4402,1); ks=sorted(F); hann=cv2.createHanningWindow((1300,300),cv2.CV_32F); xs=[0.]
    for a,b in zip(ks,ks[1:]):
        (dx,dy),r=cv2.phaseCorrelate(F[a][20:320].astype(np.float32),F[b][20:320].astype(np.float32),hann); xs.append(xs[-1]-dx)
    xs=np.array(xs); W=int(xs.max()-xs.min())+1300; xs-=xs.min(); im=np.zeros((1080,W),np.uint8)
    for x in range(0,W,200):
        S=[]
        w=min(200,W-x)
        for k,o in zip(ks,xs):
            o=int(round(o))
            if o+12<=x and x+w<=o+1288: S.append(F[k][:,x-o:x-o+w])
        if S: im[:,x:x+w]=np.median(np.stack(S),0).astype(np.uint8)
    cv2.imwrite(f"{out}/pano.png",im); return "pano",W,[round(v) for v in np.diff(xs)[:12]]
if __name__=="__main__":
    with ProcessPoolExecutor(6) as p:
        q=p.submit(pano,0); print(list(p.map(go,P))); print(q.result())
    T=[]
    for k in P: T.append(cv2.putText(cv2.resize(cv2.imread(f"{out}/{k}.png",0),(360,299),interpolation=3),k,(5,20),0,.7,255,2))
    while len(T)%5: T.append(np.zeros((299,360),np.uint8))
    s=np.vstack([np.hstack(T[i:i+5]) for i in range(0,len(T),5)]); p=cv2.imread(f"{out}/pano.png",0); h=int(p.shape[0]*1800/p.shape[1]); cv2.imwrite(f"{out}/_sheet.png",np.vstack([s,cv2.resize(p,(1800,h),interpolation=3)]))
