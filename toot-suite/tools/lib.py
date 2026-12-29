import cv2,numpy as np
import os; FILM=os.environ.get("TOOT_FILM","film.mp4") # your own copy of the film; kept out of this repository
X0,X1=308,1608
def rng(a,b,st=1):
    c=cv2.VideoCapture(FILM); c.set(cv2.CAP_PROP_POS_FRAMES,a); o={}
    for i in range(a,b):
        ok,f=c.read()
        if not ok: break
        if (i-a)%st==0: o[i]=cv2.cvtColor(f[:,X0:X1],cv2.COLOR_BGR2GRAY)
    return o
def one(i): return rng(i,i+1)[i]
def trace(g,seed,dark=88,plate=None,diff=16,box=None,close=3,extra=()):
    """figure = ink connected to the seed, with everything the ink encloses"""
    ink=(g<dark)
    if plate is not None: ink&=(cv2.absdiff(g,plate)>diff)
    ink=ink.astype(np.uint8)
    if box: m=np.zeros_like(ink); x0,y0,x1,y1=box; m[y0:y1,x0:x1]=1; ink&=m
    if close: ink=cv2.morphologyEx(ink,cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(close,close)))
    pad=cv2.copyMakeBorder(ink,1,1,1,1,cv2.BORDER_CONSTANT,value=0)
    ff=pad.copy(); cv2.floodFill(ff,None,(0,0),2); solid=(ff!=2).astype(np.uint8)[1:-1,1:-1]
    n,lab,st,_=cv2.connectedComponentsWithStats(solid,connectivity=8); keep=np.zeros_like(solid)
    for (x,y) in (seed,)+tuple(extra):
        r=lab[max(0,y-25):y+25,max(0,x-25):x+25]; ids=[k for k in np.unique(r) if k]
        if ids: keep|=(lab==max(ids,key=lambda k:st[k,4])).astype(np.uint8)
    return keep
