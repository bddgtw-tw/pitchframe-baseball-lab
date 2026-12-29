import * as T from './three.js'
import {BALL,GRIP} from './measured.js?v=20261229g'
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
 // The trail. Solid: where the hand carried the ball, measured. Dots: the estimated flight, one every 1/240 s.
 const trail=new T.Group(),many=(shape,color,n)=>{
  const m=new T.InstancedMesh(shape,new T.MeshBasicMaterial({color}),n)
  m.frustumCulled=false
  trail.add(m)
  return m
 }
 const carried=many(new T.CylinderGeometry(.008,.008,1,8),0xff9a4d,400),flown=many(new T.SphereGeometry(.016,12,8),0xffd9b8,160)
 parent.add(trail)
 trail.visible=false
 let times=[]
 let path,release,side,arrival,grip=GRIP
 const held=f=>grip.clone().applyQuaternion(side?f.facing.handR:f.facing.handL).add(f.points[15+side])
 return {
  group,trail,
  load(frames,from,index,right,plate,speed,at=GRIP){
   grip=at // where this hand holds it
   side=right?1:0
   release=frames[index].time
   arrival=new T.Vector3(...plate).distanceTo(held(frames[index]))/(speed*MPH)
   path=flight(held(frames[index]),new T.Vector3(...plate),speed)
   const m=new T.Matrix4(),up=new T.Vector3(0,1,0),q=new T.Quaternion(),spots=frames.slice(from,index+1).map(held)
   times=frames.slice(from,index+1).map(f=>f.time)
   spots.slice(1).forEach((b,i)=>{
    const a=spots[i],d=b.clone().sub(a),long=d.length()
    carried.setMatrixAt(i,m.compose(a.clone().lerp(b,.5),q.setFromUnitVectors(up,d.normalize()),new T.Vector3(1,long*1.05,1)))
   })
   for(let i=0;i<160;i++)flown.setMatrixAt(i,m.makeTranslation(path((i+1)/240)))
   carried.instanceMatrix.needsUpdate=flown.instanceMatrix.needsUpdate=true
  },
  released:frame=>frame.time>release,
  clear(){carried.count=flown.count=0;group.visible=false},
  update(frame){
   const t=frame.time-release
   carried.count=Math.max(0,times.filter(s=>s<=frame.time).length-1)
   flown.count=Math.max(0,Math.min(160,Math.floor(Math.min(t,arrival)*240)))
   group.visible=t<arrival // caught
   if(t<=0){
    ball.position.copy(held(frame))
    ball.quaternion.copy(side?frame.facing.handR:frame.facing.handL)
    return
   }
   ball.position.copy(path(t))
   ball.quaternion.identity() // the dataset has no spin
  }
 }
}
