import * as T from './three.js'

const pairs=[[0,1],[1,2],[1,3],[2,4],[4,6],[6,8],[3,5],[5,7],[7,9],
 [1,10],[10,11],[10,12],[11,13],[13,15],[15,17],[12,14],[14,16],[16,18]]
const up=new T.Vector3(0,1,0)
export function skeleton(parent){
 const dots=new T.Group(),links=new T.Group()
 parent.add(dots,links)
 const sphere=new T.SphereGeometry(1,14,10)
 const rod=new T.CylinderGeometry(1,1,1,8)
 function material(color){
  return new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false})
 }
 const ink=material(0x102337)
 const palette=[material(0xc2ff79),material(0x37c8ff),material(0xff9c38)]
 function marker(group,shape,color,order){
  const m=new T.Mesh(shape,color)
  m.renderOrder=order
  group.add(m)
  return m
 }
 const lines=pairs.map(()=>[marker(links,rod,ink,3),marker(links,rod,palette[0],4)])
 const nodes=Array.from({length:19},(_,i)=>{
  const color=i<2||i===10?0:i<10?1+i%2:2-i%2
  return [marker(dots,sphere,ink,5),marker(dots,sphere,palette[color],6)]
 })
 function update(p){
  const middle=(a,b)=>p[a].clone().lerp(p[b],.5)
  const pts=[middle(7,8),middle(11,12),p[11],p[12],p[13],p[14],p[15],p[16],p[19],p[20],
   middle(23,24),p[23],p[24],p[25],p[26],p[27],p[28],p[31],p[32]]
  nodes.forEach((node,i)=>node.forEach((mesh,j)=>{
   mesh.position.copy(pts[i])
   mesh.scale.setScalar(j ? .026 : .038)
  }))
  pairs.forEach(([a,b],i)=>{
   const delta=pts[b].clone().sub(pts[a])
   const length=delta.length()
   delta.normalize()
   lines[i].forEach((mesh,j)=>{
    const r=j ? .008 : .015
    mesh.scale.set(r,length,r)
    mesh.position.copy(pts[a]).lerp(pts[b],.5)
    mesh.quaternion.setFromUnitVectors(up,delta)
   })
  })
 }
 return {dots,links,update}
}
