# name: (frame, box, options)   film pixels, 1300x1080 picture area
D=dict(plate="dock",dark=95,diff=22)
B=(0,480,760,1075)
C={}
for n,f in enumerate([4038,4040,4042,4044,4046,4048]): C[f"w_walk{n}"]=(f,B,D)
C.update(w_idle0=(4056,B,D),w_idle1=(4060,B,D),w_idle2=(4064,B,D),w_jump=(4070,B,D),w_fall=(4068,B,D),w_land=(4072,B,D),w_run0=(4074,B,D),w_run1=(4076,B,D),w_mad=(4034,B,D))
for n,f in enumerate([4369,4371,4373,4375,4377,4379,4381,4383]): C[f"m_run{n}"]=(f,(180,180,900,880),{})
C.update(m_hook=(4996,(200,0,1010,900),{}),m_stand=(5470,(640,420,1010,1050),{}),
 w_sit=(10295,(400,560,900,960),{}),w_laugh=(10867,(400,560,900,960),{}),w_throw=(10451,(400,400,900,960),{}),w_peel=(10399,(280,560,860,1040),{}),
 potato=(10373,(360,660,640,1040),{"split":1}),
 p_stand=(1482,(120,0,800,1000),{"dark":60}),p_grin=(1460,(100,0,860,1000),{"dark":60}),p_yell=(1515,(100,0,1200,1000),{"dark":60}),p_wheel=(1592,(60,0,840,1000),{"dark":60}),
 p_arms=(1669,(240,0,960,980),{"dark":60}),p_kick=(1702,(380,0,1300,980),{"dark":60}),p_laugh=(1724,(330,0,900,940),{"dark":60}),
 p_front=(2877,(200,0,1200,960),{"dark":60}),p_happy=(2690,(300,0,1140,960),{"dark":60}),p_steer=(2590,(260,0,1140,960),{"dark":60}),p_arm=(1261,(690,440,1040,700),{"dark":60}),
 goat=(5854,(600,340,1180,900),{}),goat_mad=(5784,(520,340,1300,900),{}),goat_open=(6008,(540,340,1180,900),{}),
 cow=(3510,(150,460,870,960),{"dark":62}),parrot0=(8960,(80,160,1010,1080),{}),parrot1=(1900,(0,200,1080,1080),{}),parrot2=(1955,(0,100,1080,1080),{}),parrot3=(1880,(0,80,1080,1080),{}),
 cat=(7457,(400,480,880,1070),{"plate":"kitchen"}),cat_b=(7429,(20,560,500,1070),{"plate":"kitchen"}),pig=(8211,(0,520,700,1070),{}),piglets=(8700,(0,640,560,1080),{}),
 bucket=(1746,(540,700,860,1000),{}),brush=(1782,(520,960,840,1080),{}),hook=(4906,(1060,0,1290,770),{}),
 boat=(4435,(370,340,1250,800),{}),boatbig=(470,(60,300,1300,900),{"dark":70}),
 wh0=(1060,(200,640,420,980),{}),wh1=(1060,(520,540,740,980),{}),wh2=(1060,(780,360,1040,980),{}),bell=(1198,(1030,0,1260,330),{"dark":75}),
 pot0=(6500,(320,20,530,370),{}),pot1=(6500,(520,80,690,370),{}),pot2=(6500,(680,130,830,370),{}),hay=(4084,(0,180,570,920),{}),
 star=(1713,(700,210,860,380),{}),note2=(9080,(140,770,280,940),{}),note1=(6245,(170,150,270,280),{}),duck=(7408,(960,620,1240,1000),{"plate":"kitchen"}))
D2=dict(platef=4082,dark=100,diff=24,bh=1)
for k in list(C):
    if k.startswith("w_") and C[k][2] is D: C[k]=(C[k][0],C[k][1],D2)
    if k.startswith("m_run"): C[k]=(C[k][0],C[k][1],{"dark":104,"close":5})
P=dict(dark=50,bh=1,open=13)
for k in list(C):
    if k.startswith("p_") and k!="p_arm": C[k]=(C[k][0],C[k][1],P)
C["p_arm"]=(1261,(690,440,985,700),{"dark":60})
for k in ("cat","cat_b","w_sit","w_peel","duck"): C.pop(k,None)
C["potato"]=(10373,(380,672,590,1040),{"open":61,"dark":110})
C["cow"]=(3510,(150,460,870,960),dict(dark=45,bh=1,open=5))
C["parrot0"]=(8960,(80,160,1010,1070),{"dark":100,"close":5})
for k,f in (("parrot1",1900),("parrot2",1955),("parrot3",1880)): C[k]=(f,(16,80,1100,790),{"open":9})
C["pig"]=(8211,(16,520,700,1070),{"dark":104}); C["piglets"]=(8700,(16,640,560,1070),{})
C["bucket"]=(1746,(980,740,1270,990),{"dark":105,"close":5}); C["wh0"]=(1060,(200,640,420,980),{"close":21}); C["bell"]=(1198,(1100,60,1250,320),{"dark":125,"close":7,"open":9})
C["pot1"]=(6500,(525,80,672,370),{}); C["pot2"]=(6500,(690,130,822,350),{}); C["hay"]=(4084,(16,180,570,920),{"dark":45,"bh":1,"open":15})
D3=dict(platef=4082,dark=92,diff=20,reg=1,vclose=13,drop=60)
for k in list(C):
    if k.startswith("w_") and C[k][2] is D2: C[k]=(C[k][0],C[k][1],D3)
C["p_stand"]=(1482,(188,0,800,1000),P); C["p_arm"]=(1261,(690,440,935,700),{"dark":60}); C.pop("p_grin"); C["p_head"]=(1460,(100,0,860,640),dict(dark=50,bh=1,open=13))
for k in ("hay","p_laugh","p_front","p_happy","p_steer","piglets","m_stand"): C.pop(k,None)
C["m_stand"]=(5470,(640,420,1010,1050),{"open":7})
PA=dict(plate="dockA",dark=94,diff=22,vclose=13,drop=40); PB=dict(PA,plate="dockB")
for k in list(C):
    if k.startswith("w_") and C[k][2] is D3: C[k]=(C[k][0],C[k][1],PB if ("walk" in k or k=="w_mad") else PA)
C["p_stand"]=(1482,(120,0,800,1000),P); C.pop("p_yell"); C["cow"]=(3510,(150,460,870,960),dict(dark=45,bh=1,open=11)); C["potato"]=(10373,(380,672,590,1040),{"shape":"ell"})
C.update(barrel=(2950,(330,350,480,535),{"shape":"rect"}),crates=(2950,(487,357,672,540),{"shape":"rect"}),sign=(2950,(268,62,560,232),{"shape":"rect"}),geese=(2990,(395,500,800,880),{"shape":"rect"}),
 hay=(4084,(16,500,560,905),{"shape":"rect"}),ring=(5640,(1118,262,1275,415),{"shape":"ell"}),teeth=(9230,(180,0,770,840),{"shape":"rect"}))
for k in [k for k in C if k.startswith(("w_walk","w_idle","w_run","w_mad","w_land"))]: C.pop(k)
G=(0,400,622,905); N={"dark":98,"close":5,"open":0}
for n,f in enumerate([5918,5920,5922,5924,5926,5928,5930,5932]): C[f"w_walk{n}"]=(f,G,{"dark":98,"close":5})
C.update(w_idle0=(5936,G,{"dark":98,"close":5}),w_idle1=(5940,G,{"dark":98,"close":5}),w_win0=(6284,(0,340,425,905),{"dark":84}),w_win1=(6296,(0,340,425,905),{"dark":84}),
 w_cheer0=(6488,(303,320,722,980),{"dark":90,"open":7}),w_cheer1=(6494,(303,320,740,980),{"dark":90,"open":7}),w_eek=(10012,(0,340,520,930),{"dark":70,"open":7}),w_ow=(10002,(0,340,520,930),{"dark":70,"open":7}))
for k in list(C):
    f,b,o=C[k]
    if k.startswith(("w_walk","w_idle","w_win")): C[k]=(f,(14,)+tuple(b[1:]),o)
for k in ("w_eek","w_ow","w_walk0","w_walk1","p_head","wh0"): C.pop(k,None)
C["p_stand"]=(1482,(120,0,800,1000),dict(P,zap=(120,600,197,1000)))
