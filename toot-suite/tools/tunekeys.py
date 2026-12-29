# Measures the keynote of each music loop in snd/film.mp3 and writes it to film.json as "key" (semitones, C = 0).  Run after mix.py, from the repo root.
import av,json,numpy as np
D="toot-suite/snd/"; J=json.load(open(D+"film.json")); c=av.open(D+"film.mp3"); a=np.concatenate([f.to_ndarray().mean(0) for f in c.decode(audio=0)]); sr=c.streams.audio[0].rate
P=np.array([6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88])
for k,s in J.items():
    x=a[int(s["t"]*sr):int((s["t"]+s["d"])*sr)]; print(k.ljust(8),"rms %.3f peak %.2f"%(np.sqrt((x**2).mean()),abs(x).max()),end="")
    if k.startswith("m_"):
        n=16384; ch=np.zeros(48); f=np.fft.rfftfreq(n,1/sr); ok=(f>180)&(f<2200); b=np.round((69+12*np.log2(f[ok]/440))*4).astype(int)%48
        for i in range(0,len(x)-n,n//4): np.add.at(ch,b,np.sqrt(np.abs(np.fft.rfft(x[i:i+n]*np.hanning(n)))[ok]))
        sc=[]
        for t in range(48): v=np.array([ch[(t+4*i)%48] for i in range(12)]); sc.append(np.corrcoef(v,P)[0,1]*v.sum()/ch.sum()*4)
        o=np.argsort(sc)[::-1]; s["key"]=o[0]/4; print("  key",[(o[i]/4,round(float(sc[o[i]]),2)) for i in range(4)],end="")
    print()
json.dump(J,open(D+"film.json","w"),separators=(",",":"))
