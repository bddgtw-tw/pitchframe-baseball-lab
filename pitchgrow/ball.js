import * as T from './three.js'
import {BALL,GRIP} from './measured.js?v=20261229e'
// The dataset has no ball. Before release it is placed in the throwing hand; after release it flies at the
// recorded pitch speed toward the middle of the zone, with gravity and no drag. Both are estimates.
const MPH=.44704,G=9.81
export function flight(start,plate,speed){
 const line=plate.clone().sub(start),v=speed*MPH
 const time=line.length()/v
 const launch=line.divideScalar(time)
 launch.y+=G*time/2
 return t=>start.clone().addScaledVector(launch,t).add(new T.Vector3(0,-G*t*t/2,0))
}
export function createBall(parent){
 const group=new T.Group(),ball=new T.Group()
 group.add(ball)
 parent.add(group)
 group.visible=false
 ball.add(new T.Mesh(new T.SphereGeometry(BALL,28,20),new T.MeshStandardMaterial({color:0xfffdf5,roughness:.6,emissive:0x555044})))
 const seam=[]
 for(let i=0;i<=120;i++){
  const a=i/120*Math.PI*2,b=.44
  seam.push(new T.Vector3((1-b)*Math.cos(a)+b*Math.cos(3*a),(1-b)*Math.sin(a)-b*Math.sin(3*a),2*Math.sqrt(b*(1-b))*Math.cos(2*a)).normalize().multiplyScalar(BALL*1.01))
 }
 ball.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(seam,true),160,.0024,6,true),new T.MeshBasicMaterial({color:0xe0242f})))
 // A rim keeps a white ball readable against a white hand.
 const rim=new T.Mesh(new T.SphereGeometry(BALL*1.2,24,16),new T.MeshBasicMaterial({color:0xff7a2f,side:T.BackSide}))
 ball.add(rim)
 // Fading copies of the ball at equal time steps, so spacing shows speed.
 const ghosts=[.3,.2,.13,.08].map(opacity=>{
  const g=new T.Mesh(new T.SphereGeometry(BALL,20,14),new T.MeshBasicMaterial({color:0xffe9d6,transparent:true,opacity,depthWrite:false}))
  group.add(g)
  return g
 })
 let path,release,side,arrival
 const held=f=>GRIP.clone().applyQuaternion(side?f.facing.handR:f.facing.handL).add(f.points[15+side])
 return {
  group,
  load(frames,index,right,plate,speed){
   side=right?1:0
   release=frames[index].time
   arrival=new T.Vector3(...plate).distanceTo(held(frames[index]))/(speed*MPH)
   path=flight(held(frames[index]),new T.Vector3(...plate),speed)
  },
  released:frame=>frame.time>release,
  update(frame){
   const t=frame.time-release
   group.visible=t<arrival // caught
   if(t<=0){
    ball.position.copy(held(frame))
    ball.quaternion.copy(side?frame.facing.handR:frame.facing.handL)
    for(const g of ghosts)g.visible=false
    return
   }
   ball.position.copy(path(t))
   ball.rotation.set(0,0,t*2*Math.PI*36) // about 2200 rpm of backspin, for looks only
   ghosts.forEach((g,i)=>{
    const before=t-(i+1)/300
    g.visible=before>0
    if(g.visible)g.position.copy(path(before))
   })
  }
 }
}
