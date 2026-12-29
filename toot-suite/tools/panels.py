import sys; sys.path.insert(0,sys.argv[1])
from lib import *; W=sys.argv[2]; pl=lambda k: cv2.imread(f"{W}/plates/{k}.png",0)
O={}
pano=pl("pano"); O["pano"]=pano[:,220:9780]
O["kitchen"]=one(5032).copy(); r=one(5028) ; O["kitchen"][:,960:]=np.minimum(255,O["kitchen"][:,960:])
O["wall"]=one(8212); O["river"]=one(3309); O["landing"]=one(2950); O["whistles"]=one(1060)
a=one(1198).copy(); m=np.zeros_like(a); cv2.rectangle(m,(262,500),(690,950),1,-1); O["bridge"]=cv2.inpaint(a,m,9,cv2.INPAINT_TELEA)
O["bridge_raw"]=a; O["potato"]=one(10700); O["teeth"]=one(9230); O["goatwall"]=one(5640); O["cook"]=one(6480); O["deck"]=one(1735)
T=[]
for k,v in O.items():
    cv2.imwrite(f"{W}/plates/P_{k}.png",v)
    if k!="pano": T.append(cv2.putText(cv2.resize(v,(300,249),interpolation=3),k,(5,20),0,.7,255,2))
while len(T)%6: T.append(np.zeros((249,300),np.uint8))
cv2.imwrite(f"{W}/panels.png",np.vstack([np.hstack(T[i:i+6]) for i in range(0,len(T),6)]))
