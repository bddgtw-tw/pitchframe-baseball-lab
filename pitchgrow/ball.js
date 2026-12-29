import * as T from './three.js'
import {spin} from './release.js?v=20261229r'
import {BALL,GRIP} from './measured.js?v=20261229r'
// The dataset has no ball. Before release it is placed in the throwing hand; after release it flies at the
// recorded pitch speed toward the middle of the zone, with gravity and no drag. Both are estimates, and so is its spin.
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
 // The seam of a baseball: narrowest 25 mm across, 108 pairs of stitches leaning over it.
 const seam=[],b=.33
 for(let i=0;i<120;i++){
  const a=i/120*Math.PI*2
  seam.push(new T.Vector3((1-b)*Math.cos(a)+b*Math.cos(3*a),(1-b)*Math.sin(a)-b*Math.sin(3*a),2*Math.sqrt(b*(1-b))*Math.sin(2*a)).multiplyScalar(BALL*1.005))
 }
 const line=new T.CatmullRomCurve3(seam,true),red=new T.MeshBasicMaterial({color:0xd8202c}),stitches=new T.InstancedMesh(new T.CylinderGeometry(.0007,.0007,.0068,5),red,216)
 ball.add(new T.Mesh(new T.TubeGeometry(line,200,.0011,6,true),red),stitches)
 for(let i=0;i<216;i++){
  const u=((i>>1)+.5)/108,at=line.getPointAt(u),along=line.getTangentAt(u),out=at.clone().normalize().cross(along).multiplyScalar(i%2?1:-1).addScaledVector(along,.75).normalize()
  at.addScaledVector(out,.0034).setLength(BALL*1.006)
  stitches.setMatrixAt(i,new T.Matrix4().compose(at,new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),out),new T.Vector3(1,1,1)))
 }
 // A rim keeps a white ball readable against a white hand.
 const rim=new T.Mesh(new T.SphereGeometry(BALL*1.1,24,16),new T.MeshBasicMaterial({color:0xff7a2f,side:T.BackSide}))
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
 let times=[]
 let path,release,side,arrival,hold,left
 const turn=f=>side?f.facing.handR:f.facing.handL,held=f=>hold(f.time-release,side).applyQuaternion(turn(f)).add(f.points[15+side])
 return {
  group,rim,trail,carried,flown,
  load(frames,from,index,right,plate,speed,place=()=>GRIP.clone()){
   hold=place // where the hand holds it, by the time from release
   side=right?1:0
   release=frames[index].time
   left=turn(frames[index]).clone()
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
  since:frame=>frame.time-release,
  clear(){carried.count=flown.count=0;group.visible=false},
  update(frame){
   const t=frame.time-release
   carried.count=Math.max(0,times.filter(s=>s<=frame.time).length-1)
   flown.count=Math.max(0,Math.min(160,Math.floor(Math.min(t,arrival)*240)))
   group.visible=t<arrival // caught
   if(t<=0){
    ball.position.copy(held(frame))
    ball.quaternion.copy(turn(frame)).multiply(spin(t))
    return
   }
   ball.position.copy(path(t))
   ball.quaternion.copy(left).multiply(spin(t))
  }
 }
}
