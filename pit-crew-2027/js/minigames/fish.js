// Side-on, jointed fish. Coordinates run from the lip (0) to the tail (200).
// Each station has a back and a belly height. The moving spine carries the
// colour bands, markings and fins with it, even at the small river scale.
import { mix, shade } from '../gfx.js';
import { hash, lerp, sin, cos, pi, disc } from './holiday.js';

const stations = [
  [0,-1,4], [9,-8,9], [25,-15,16], [46,-20,21], [73,-23,23],
  [97,-22,22], [123,-18,16], [148,-11,10], [165,-7,7], [173,-7,7]
];

export function fish(g, sp, x, y, length, angle = 0, beat = 0) {
  if (!sp || sp.junk) return;
  const gray = sp.sail, brook = sp.name === 'BROOK TROUT', brown = sp.name === 'BROWN TROUT';
  const detail = length > 64, edge = '#13222d';
  const fin = gray ? '#704983' : brook ? '#e75f26' : brown ? '#cf7732' : sp.slash ? '#ca9043' : '#987982';
  const flank = sp.side, light = shade(sp.belly, .36);
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(length / 200, length / 200 * (gray ? .88 : brook ? 1.08 : 1));
  const point = (u, v) => {
    const f = Math.max(0, (u - 45) / 155);
    return [u - 100 - 9 * f * f * beat * beat, v + 23 * f * f * beat];
  };
  const face = (c, ...pts) => {
    g.beginPath();
    pts.forEach(([u, v], i) => g[i ? 'lineTo' : 'moveTo'](...point(u, v)));
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  const line = (c, w, a, b) => {
    g.beginPath(); g.moveTo(...point(...a)); g.lineTo(...point(...b));
    g.strokeStyle = c; g.lineWidth = w; g.stroke();
  };
  const dot = (u, v, r, c) => disc(g, ...point(u, v), r, c);
  const fork = gray ? 183 : brown || brook ? 195 : 190;
  face(edge, [158,0],[197,-24],[200,-19],[fork,0],[200,21],[197,23]);
  face(shade(fin,-.24),[162,0],[197,-22],[fork-2,0],[198,21]);
  face(fin,[164,1],[fork-2,0],[198,21]);
  // Dorsal, adipose, pelvic and anal fins.
  const top = gray ? [80,-43] : [90,-37], end = gray ? [141,-33] : [113,-23];
  face(edge,[65,-17],top,end,[end[0]-5,-10]);
  face(fin,[69,-18],[top[0]+1,top[1]+3],[end[0]-2,end[1]+2],[end[0]-7,-11]);
  if (gray) {
    line('#f88364',3,top,end);
    for(let i=0;i<7;i++) dot(83+i*7,-32+i,2.1,'#5ee6f4');
  }
  face(shade(sp.back,.15),[137,-11],[150,-19],[155,-18],[152,-9]);
  for (const [u,v] of [[95,19],[130,11]]) {
    face(edge,[u,v],[u+22,v+13],[u+16,v-4]);
    face(fin,[u+2,v],[u+20,v+11],[u+15,v-4]);
    if (brook) line('#fff6db',2,[u,v],[u+20,v+12]);
  }
  if (detail) for (let i=0;i<=8;i++) {
    const f=i/8;
    line('#1a172854',.94,[168,0],[fork-2+Math.abs(f-.5)*14,-20+40*f]);
    line('#ffeeb454',1,[73+f*(end[0]-82),-16],[lerp(top[0],end[0],f),lerp(top[1],end[1],f)+2]);
  }
  const body = [...stations.map(([u,a])=>[u,a]), ...stations.map(([u,,b])=>[u,b]).reverse()];
  face(edge,...body);
  g.strokeStyle=edge; g.lineWidth=detail?1.8:3; g.stroke();
  g.save(); g.clip();
  face(flank,...body);
  const colors=[sp.back,mix(sp.back,flank,.44),flank,sp.band||shade(flank,.17),mix(flank,sp.belly,.64),light,shade(sp.belly,-.24)];
  const rows=[0,.17,.35,.47,.59,.76,.91,1];
  const vertex=([u,a,b],r)=>[u,lerp(a,b,rows[r])];
  for(let i=1;i<stations.length;i++) {
    const a=stations[i-1], b=stations[i];
    colors.forEach((c,r)=>{
      const p=vertex(a,r),q=vertex(b,r),s=vertex(a,r+1),z=vertex(b,r+1);
      face(c,p,q,z,s);
      face(shade(c,(i+r)%2?.085:-.085),p,q,(i+r)%2?s:z);
    });
    line('#d4f4ff88',1.45,vertex(a,1),vertex(b,1));
  }
  if(detail) {
    for(let i=0;i<200;i++) {
      const u=34+hash(i+91)*131, v=hash(i+4)*29-12;
      line(i%3?'#fffad653':'#21325044',.84,[u,v],[u+1.4,v-.63]);
    }
    if(gray) for(let i=0;i<4;i++) line('#49597888',1,[42,i*4-6],[155,i*2-3]);
  }
  const spots=gray?15:sp.band?104:48;
  for(let i=0;i<(detail?spots:16);i++) {
    const u=gray?36+hash(i)*45:sp.slash?90+hash(i)*83:34+hash(i)*138;
    const v=hash(i+42)*(sp.band?23:30)-20, r=(detail?1:1.8)*(sp.band?1:1.65)*(.62+hash(i+2)*.74);
    const red=(brook || brown) && i%3===0;
    if (brown || red) dot(u,v,r+1,brook?'#6bc5ef':'#ffe6ac');
    dot(u,v,r,red?'#e64121':sp.spot);
  }
  g.restore();
  // Gill plate, lower jaw, iris and a near-side pectoral fin.
  face(mix(sp.back,flank,.65),[1,0],[13,-9],[30,-14],[38,1],[31,15],[11,8]);
  face(sp.band||mix(flank,fin,.4),[15,2],[32,-6],[37,2],[30,13]);
  face(light,[0,3],[22,6],[32,15],[12,10]);
  line(edge,1.7,[32,-10],[38,2]);line(edge,1.7,[38,2],[31,14]);
  line(edge,2,[0,2],[19,5]);line(edge,1.5,[19,5],[23,3]);
  if(sp.slash) line('#f5321c',4,[19,11],[31,14]);
  dot(15,-3,detail?5:6,edge);dot(15,-3,4,'#ffd26e');dot(15,-3,2.7,'#101723');dot(14,-4,1.1,'#fff');
  face(edge,[41,6],[70,12],[73,23],[52,18]);
  face(fin,[42,7],[68,13],[71,21],[53,17]);
  line(brook?'#fff4df':'#ffcf9588',1.8,[42,7],[69,20]);
  g.restore();
}

// Leap on a shallow parabola. Clip the fish at the surface on entry and exit.
export function rise(g, q) {
  const f=(q.age % 3.7)/.82;
  if(f>=1) return;
  const h=sin(pi*f), length=33+q.big*21;
  g.save();
  g.beginPath();g.rect(q.x-60,q.y-68,120,69);g.clip();
  fish(g,q.sp,q.x+15-30*f,q.y+8-h*36,length,.86*cos(pi*f),sin(4*pi*f));
  g.restore();
}

export function hookedFish(g, {hook, fx, fy, t, phase}) {
  if (!hook || hook.sp.junk || (phase !== 'fight' && phase !== 'strike')) return;
  const length=31+hook.frac*24, leap=phase==='fight'?Math.max(0,sin(t*5)):0, angle=.08+leap*.29;
  // Align the mouth to the end of the leader as the tail kicks.
  fish(g,hook.sp,fx+cos(angle)*length/2,fy+sin(angle)*length/2,length,angle,sin(t*17));
}
