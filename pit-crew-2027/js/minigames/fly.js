import { clamp, ease, lerp, sin, pi, stroke, disc } from './holiday.js';

// A dry fly with split tails, a dubbed body, hackle and a pale wing.
function dryFly(g, x, y, angle) {
  g.save();
  g.translate(x,y); g.rotate(angle);
  stroke(g,'#402215',.8,[6,-2],[1,0],[6,.3]);
  stroke(g,'#271618',2,[-2,0],[3,-.5]);
  stroke(g,'#ef8a32',1,[-1,-.5],[2,-1]);
  stroke(g,'#fff7c5',1.45,[2,-4],[-1,-1],[.4,-4.6]);
  for(const d of [-1,1]) stroke(g,'#bd7131',.72,[-1+d*1.6,-2.9],[-1,0],[-1-d*1.6,1.4]);
  disc(g,-2.1,0,.85,'#211625');
  g.restore();
}

// The thick fly line tapers into a fine translucent leader near the fly.
function taper(g, points) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // Follow arc length so the leader stays visible as the loop flattens.
  let split=points.length-1, left=0;
  while(split>1 && left<32) {
    const [x,y]=points[split--];
    left+=Math.hypot(x-points[split][0],y-points[split][1]);
  }
  stroke(g,'#19303999',1.68,...points.slice(0,split+1));
  stroke(g,'#fae899',1.06,...points.slice(0,split+1));
  stroke(g,'#ffffefc9',.69,...points.slice(split));
}

export function line(g, sx, sy, {phase, pt, t, flightDur, lx, ly, fx, fy, snag}) {
  // Nothing is being presented to the river before the third input.
  if (['ready','power','accuracy','caught'].includes(phase)) return;
  const hooked = phase==='strike'||phase==='fight';
  const flight = phase==='flight';
  const retrieve = phase==='retrieve';
  const drift = phase==='drift';
  let x=fx, y=fy, tilt=0;
  const points=[];
  g.save();
  if(flight) {
    const f=clamp(pt/flightDur);
    // The line trails behind the tip during the forward stroke. After the
    // stop, a narrow loop travels out toward the target, then turns over.
    const shoot=ease((f-.20)/.62), drop=ease((f-.64)/.36);
    const turn=ease((f-.55)/.32);
    const reach=Math.max(0,lx-sx);
    const nose=sx+(reach+12)*shoot;
    const unroll=sy+(ly-sy)*(.32*shoot+.68*drop);
    const base=lerp(unroll,ly,turn*drop);
    const loop=(1-turn)*(9+11*sin(pi*shoot))*ease(f/.16);
    x=lerp(nose-(55+reach*.46)*(1-shoot*.7)*ease(f/.18),lx,turn);
    y=base-2*loop+7*(1-shoot)*ease(f/.15);
    tilt=-pi*(1-turn);
    const front=lerp(nose,lx,turn);
    for(let i=0;i<=24;i++){
      const u=i/24;
      const slope=lerp(ease(u),u,turn);
      const bow=sin(pi*u)*(drop*10-shoot*3);
      points.push([lerp(sx,front,u),lerp(sy,base,slope)+bow]);
    }
    for(let i=1;i<=10;i++){
      const a=i*pi/10;
      points.push([front+loop*sin(a),base-loop*(1-Math.cos(a))]);
    }
    for(let i=1;i<=14;i++){
      const u=i/14;
      points.push([lerp(front,x,u),lerp(base-2*loop,y,u)-sin(u*pi)*loop*.14]);
    }
  } else {
    const strip=retrieve?ease(pt/.49):0;
    x=lerp(fx,sx,strip);
    y=lerp(fy,sy,strip)-sin(strip*pi)*13;
    if(drift) y+=.66*sin(t*7);
    const slack=hooked?1:snag?3:Math.min(14,Math.hypot(sx-x,sy-y)*.13);
    for(let i=0;i<=38;i++){
      const u=i/38;
      const sag=slack*sin(u*pi);
      const bend=drift?sin(7*u+t*2)*sag*.23:0;
      points.push([lerp(sx,x,u)-bend,lerp(sy,y,u)+sag+bend]);
    }
  }
  taper(g,points);
  if(drift){
    g.beginPath();g.ellipse(x,y+1,4+pt*1.7,1+pt*.38,0,0,2*pi);
    g.strokeStyle='#daf6fc9c';g.lineWidth=.7;g.stroke();
  }
  if(!hooked) dryFly(g,x,y,tilt);
  g.restore();
}
