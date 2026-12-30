import fs from 'node:fs';
let s=[]; function add(n,e){s.push(`${n} = ${e} | smooth(angle=55)`)}
function ell(n,x,y,z,a,b,c){add(n,`sphere(1) | scale(${a},${b},${c}) | move(${x},${y},${z})`)}
function loft(n,levels){add(n,`loft([${levels.map(([z,rx,ry,cy])=>`(${z},[${Array.from({length:24},(_,i)=>{let t=2*Math.PI*i/24;return `(${(rx*Math.cos(t)).toFixed(4)},${(cy+ry*Math.sin(t)).toFixed(4)})`}).join(',')}])`).join(',')}])`)}
add('foot','cyl(1.42,0.20,segs=64) | move(0,0,0.1)'); add('footrim','cyl(1.28,0.13,segs=64) | move(0,0,0.265)');add('pedestal','cone(0.92,0.73,0.72,segs=64) | move(0,0,0.69)');add('pedestalrim','cyl(0.97,0.15,segs=64) | move(0,0,1.115)');
loft('shoulders',[[1.17,1.04,.60,.04],[1.38,1.43,.70,.04],[1.72,1.87,.70,.08],[2.02,2.04,.61,.10],[2.25,1.70,.56,.10],[2.47,1.06,.50,.10],[2.60,.70,.47,.10]]);
ell('neck',0,.04,2.75,.59,.53,.82);
loft('head',[[2.72,.39,.37,.05],[2.91,.59,.49,-.03],[3.15,.69,.55,-.06],[3.45,.73,.53,-.03],[3.77,.75,.52,-.01],[4.05,.74,.52,.03],[4.35,.72,.51,.05],[4.63,.67,.49,.07],[4.85,.55,.42,.09],[4.99,.35,.29,.10],[5.04,.10,.10,.10]]);
// cheek planes and projecting brow
ell('cheekL',-.48,-.32,3.70,.29,.20,.38);ell('cheekR',.48,-.32,3.70,.29,.20,.38);
ell('browL',-.31,-.46,4.12,.34,.11,.09);ell('browR',.31,-.46,4.12,.34,.11,.09);
ell('eyeL',-.31,-.505,4.00,.22,.095,.095);ell('eyeR',.31,-.505,4.00,.22,.095,.095);
ell('nosebridge',0,-.55,3.91,.125,.20,.39);ell('nosetip',0,-.69,3.64,.19,.18,.15);ell('nostrilL',-.14,-.60,3.63,.105,.12,.08);ell('nostrilR',.14,-.60,3.63,.105,.12,.08);
ell('muzzle',0,-.48,3.42,.38,.16,.20);ell('upperlip',0,-.605,3.40,.28,.07,.055);ell('lowerlip',0,-.60,3.31,.27,.075,.065);
// beard frames the mouth, without moustache
ell('beardL',-.52,-.33,3.26,.22,.27,.39);ell('beardR',.52,-.33,3.26,.22,.27,.39);ell('chinbeard',0,-.36,3.05,.57,.30,.23);
ell('earL',-.75,.01,3.84,.18,.14,.31);ell('earR',.75,.01,3.84,.18,.14,.31);
// swept hair cap, irregular locks
ell('haircap',0,.11,4.83,.68,.48,.28);ell('hairL',-.57,.03,4.58,.18,.40,.40);ell('hairR',.57,.04,4.59,.18,.39,.38);
ell('lock1',-.40,-.24,4.78,.27,.12,.16);ell('lock2',-.13,-.29,4.84,.29,.11,.14);ell('lock3',.16,-.28,4.85,.29,.11,.13);ell('lock4',.41,-.22,4.79,.23,.12,.14);
// collar and lapels as shaped stone panels
function panel(n,pts){add(n,`extrude2d([${pts.map(p=>`(${p[0]},${p[1]})`).join(',')}],0,0.075) | rot(90,0,0) | move(0,-0.52,0)`)}
panel('shirt',[[-.51,2.44],[0,1.55],[.51,2.44],[.35,2.58],[-.35,2.58]]);
panel('lapelL',[[-1.42,2.18],[-.66,2.49],[-.17,1.52],[-.62,1.72],[-.94,1.98],[-.76,2.08]]);panel('lapelR',[[1.42,2.18],[.66,2.49],[.17,1.52],[.62,1.72],[.94,1.98],[.76,2.08]]);
ell('bowL',-.19,-.64,2.39,.23,.09,.12);ell('bowR',.19,-.64,2.39,.23,.09,.12);ell('bowknot',0,-.71,2.39,.11,.08,.10);
add('plaque','box(1.95,0.18,0.30) | move(0,0.83,0.58)');
s.push('signature = text3d("GPT-6.1 Terra",height=0.16,depth=0.025) | rot(90,0,180) | move(0,0.92,0.58)');
fs.writeFileSync('bust.sculta',s.join('\n')+'\n');fs.writeFileSync('statement.txt','I sought Lincoln’s long, worn face: the heavy brow, prominent nose, hollow cheeks, and unmistakable beard. The sober coat and quiet pose give the portrait the gravity of a public monument.\n');


