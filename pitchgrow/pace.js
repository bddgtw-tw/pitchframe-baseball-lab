// How a recording runs out. Most stop about .2 s after release, while the body still moves, so at full speed the picture
// would freeze in the middle of the finish. Only the playing speed changes here: every pose stays the recorded one.
export const REST=1 // seconds the last pose stays before the pitch counts as played
const STOP=.4,ramp=x=>x**3-x**4/2 // the area under a smooth step from 0 to 1
// `left` is the recorded time from release to the end, `speed` the chosen playing speed. The slowing starts `from` after
// release and lasts `long` real seconds; `at(t)` is the recorded time covered by then. It leaves at the chosen speed,
// drops at once to a slow pace and comes to rest without a jolt.
export function finish(left,speed){
 if(left>.6){ // the body is at rest by then: only a soft stop is needed
  const span=.4*speed,long=.8
  return {from:left-span,long,pace:speed,at:t=>span*(1-(1-Math.min(t/long,1))**2)}
 }
 const drop=Math.min(.15,left*.6)
 let long=Math.min(1.2,.65+2*left),pace=(left-drop*speed/2)/(long-drop/2-STOP/2)
 if(pace>speed*.8){pace=speed*.8;long=(left-drop*speed/2)/pace+drop/2+STOP/2} // already slow: hardly slower still
 return {from:0,long,pace,at:t=>{
  if(t>=long)return left
  if(t>long-STOP)return left-pace*STOP*ramp((long-t)/STOP)
  return pace*t+(speed-pace)*(t<drop?t-drop*ramp(t/drop):drop/2)
 }}
}
// How long after the slowing starts `x` seconds of recording have passed: playing can begin in the middle of the finish.
export function when({at,long},x){
 let low=0,high=long
 for(let i=0;i<40;i++){const t=(low+high)/2;at(t)<x?low=t:high=t}
 return high
}
