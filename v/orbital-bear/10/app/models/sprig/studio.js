let start=null
const demo=document.createElement('button')
demo.className='wide'
demo.style.marginBottom='10px'
demo.id='pilotDemo'
demo.hidden=true
document.getElementById('models').before(demo)
function running(on){
  start=on?performance.now():null
  demo.textContent=on?'Stop motion demo':'Motion demo · no camera'
  demo.setAttribute('aria-pressed',String(on))
}
demo.onclick=()=>running(start===null)
running(false)
export function pilot(s,id,busy,t){
  const hide=id!=='sprig'||busy
  if(hide!==demo.hidden)demo.hidden=hide
  if(start===null)return
  if(hide){running(false);return}
  const u=(t-start)/1000, swing=Math.sin(u*1.5), phase=u%8
  const blink=Math.max(0,1-Math.abs(u%3.4-1.8)*10)
  const wave=Math.min(1,Math.max(0,Math.min(phase-2,5-phase)*2))
  Object.assign(s,{live:1,yaw:.54*swing,roll:.16*Math.sin(u*2),pitch:.17*Math.sin(3*u),
    blinkL:blink,blinkR:blink,gazeX:Math.sin(1.5*u+.45)*.53,brow:Math.sin(2*u)*.52,
    smile:.32+.32*Math.sin(2*u),mouth:Math.max(0,Math.sin(1.7*u)+.45)*.57*Math.abs(Math.sin(11*u)),
    limbs:{LeftArm:[.81+.5*wave,-1+.88*wave,.12],LeftForeArm:[.54+wave*(.39*Math.sin(10*u)+.32),-1+2*wave,.32]}})
}
