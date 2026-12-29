import sys,json,av,numpy as np
from scipy.io import wavfile; from scipy.signal import butter,sosfiltfilt,stft
S,OUT=sys.argv[1:3]; sr,x=wavfile.read(S+"/film.wav"); x=sosfiltfilt(butter(4,75,"hp",fs=sr,output="sos"),x/32768.)
K=dict(puff=(46.12,46.32),toot1=(47.02,47.30),toot2=(47.57,48.05),horn=(138.27,139.04),growl=(53.3,54.4),stretch=(55.63,56.35),snap=(58.58,59.55),spit=(67.95,68.85),kick=(71.33,71.65),hop=(71.84,72.12),slide=(117.34,118.2),swoop=(109.68,110.6),bell=(110.68,111.7),say=(78.68,80.9),laugh=(441.05,442.95),help=(86.75,89.25),honk=(123.05,123.55),cackle=(121.9,123.0),moo=(134.9,136.9),gulp=(174.85,176.3),yoohoo=(182.2,183.1),bleat=(216.42,217.45),tug=(238.3,239.3),meow=(312.25,312.75),yowl=(313.9,314.75),stomp=(416.85,418.4),whee=(420.95,421.75),crash=(423.0,424.1),smack=(448.45,449.1),blip=(221.5,222.08),plink=(409.0,409.5))
L=dict(m_title=(29.0,39.9,6),m_bank=(281.0,301.5,12),m_boat=(324.0,341.2,10),m_end=(258.6,269.9,7),m_boss=(386.9,408.0,12))
def norm(y,p=.8): return y*(p/np.abs(y).max())
def f0(y):
    n=min(len(y),8192); y=y[len(y)//3:len(y)//3+n]; Y=np.abs(np.fft.rfft(y*np.hanning(len(y)),1<<17)); fr=np.fft.rfftfreq(1<<17,1/sr); Y[(fr<200)|(fr>4000)]=0; return float(fr[Y.argmax()])
out=[];J={};pos=0
def put(k,y,**e):
    global pos
    J[k]=dict(t=round(pos/sr,4),d=round(len(y)/sr,4),**e); g=np.zeros(int(.12*sr)); out.extend([y,g]); pos+=len(y)+len(g)
for k,(a,b) in K.items():
    y=x[int(a*sr):int(b*sr)].copy(); n=int(.006*sr); m=int(.04*sr); y[:n]*=np.linspace(0,1,n); y[-m:]*=np.linspace(1,0,m); put(k,norm(y),f=round(f0(y),1))
for k,(a,b,mn) in L.items():
    y=x[int(a*sr):int(b*sr)]; hop=512; _,_,Z=stft(y,sr,nperseg=4096,noverlap=4096-hop); M=np.log1p(200*np.abs(Z[8:400])); M=(M-M.mean(0))/(M.std(0)+1e-6); w=70; best=(-9,)
    N=M.shape[1]
    for s in range(0,int(2.5*sr/hop),2):
        P=M[:,s:s+w]
        for e in range(s+int(mn*sr/hop),N-w,1):
            c=(P*M[:,e:e+w]).mean()
            if c>best[0]: best=(c,s,e)
    c,s,e=best; s*=hop; e*=hop; f=int(.05*sr); z=y[s:e].copy(); r=np.linspace(0,1,f); z[:f]=z[:f]*r+y[e:e+f]*(1-r); put(k,norm(z,.62)); print(k,"match",round(c,2),"loop",round((e-s)/sr,2),"s from",round(a+s/sr,2))
z=np.concatenate(out); pcm=(np.clip(z,-1,1)*32767).astype(np.int16)
c=av.open(OUT+"/film.mp3","w"); st=c.add_stream("libmp3lame",rate=sr); st.layout="mono"; st.bit_rate=96000
for i in range(0,len(pcm),1152):
    fr=av.AudioFrame.from_ndarray(pcm[i:i+1152][None],format="s16p",layout="mono"); fr.sample_rate=sr; fr.pts=i
    for p in st.encode(fr): c.mux(p)
for p in st.encode(): c.mux(p)
c.close(); json.dump(J,open(OUT+"/film.json","w"),separators=(",",":")); print(round(pos/sr,1),"s", {k:v.get("f") for k,v in J.items() if k in("toot1","toot2","horn","blip","plink","bell","honk")})
