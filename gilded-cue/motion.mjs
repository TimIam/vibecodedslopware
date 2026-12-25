// Only motion is buffered. Turn, shot clock and input use the newest state.
export function motion(){
 const frames=[]
 let time=0
 function push(s,reset=false){
  const last=frames.at(-1)
  if(!reset&&last&&s.rev<=last.rev)return false
  if(reset||!last||s.rolling!==last.rolling||s.now<last.now){
   frames.length=0;time=s.now
  }else if(s.now-last.now>400){
   // First movement after standing still.
   frames.length=0;time=s.now-40
   frames.push({...last,now:time})
  }
  frames.push(s)
  if(frames.length>10)frames.shift()
  return true
 }
 function sample(dt){
  const latest=frames.at(-1)
  if(!latest)return
  // Advance at simulation speed across uneven packet arrivals. Bound latency
  // after a burst and never predict beyond a confirmed position.
  time=Math.min(latest.now,Math.max(time+dt*1000,latest.now-180,frames[0].now))
  while(frames.length>1&&frames[1].now<=time)frames.shift()
  const [a,b]=frames
  if(!b||b.now<=a.now)return latest
  const t=(time-a.now)/(b.now-a.now)
  const mix=(x,y)=>x+(y-x)*t
  const players=latest.players.map(p=>{
   const u=a.players.find(q=>q.id===p.id),v=b.players.find(q=>q.id===p.id)
   if(!u||!v)return p
   return {...p,x:mix(u.x,v.x),z:mix(u.z,v.z)}
  })
  const balls=latest.rolling?a.balls.map((p,i)=>{
   const q=b.balls[i]
   if(!p||!q)return p
   const pos=[mix(p[0],q[0]),mix(p[1],q[1])]
   if(p.length>2||q.length>2)pos.push(mix(p[2]||0,q[2]||0))
   return pos
  }):latest.balls
  return {...latest,players,balls}
 }
 return {push,sample}
}
