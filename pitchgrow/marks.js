// The number that matters at a key moment, drawn on the body: stride at landing, elbow at layback, trunk at release.
import * as T from './three.js'
export function createMarks(parent,stage){
 const group=new T.Group(),label=document.createElement('span')
 label.id='mark'
 label.hidden=true
 stage.append(label)
 parent.add(group)
 // Drawn over the body: thin rods, because lines are one pixel wide on every screen.
 const line=new T.InstancedMesh(new T.CylinderGeometry(.007,.007,1,6),new T.MeshBasicMaterial({color:0xffe066,depthTest:false,transparent:true}),40)
 line.renderOrder=5
 line.frustumCulled=false
 group.add(line)
 const spot=new T.Vector3()
 function arc(at,a,b,r){ // from direction a to direction b
  const from=a.clone().normalize(),turn=new T.Quaternion().setFromUnitVectors(from,b.clone().normalize()),still=new T.Quaternion(),out=[]
  for(let i=0;i<=20;i++)out.push(from.clone().applyQuaternion(still.clone().slerp(turn,i/20)).multiplyScalar(r).add(at))
  return out.slice(1).flatMap((p,i)=>[out[i],p])
 }
 return {
  // step: 1 landing, 2 layback, 3 release; anything else clears.
  show(step,points,pitch){
   const right=pitch?.hand==='右',m=pitch?.metrics
   let pairs=null,text
   if(step===1){
    const foot=points[right?27:28],y=foot.y-.06,a=new T.Vector3(foot.x-m.stride*pitch.cm/1e4,y,foot.z),b=new T.Vector3(foot.x,y,foot.z),tick=new T.Vector3(0,.09,0)
    pairs=[a,b,a.clone().sub(tick),a.clone().add(tick),b.clone().sub(tick),b.clone().add(tick)]
    spot.copy(a).lerp(b,.5)
    text=Math.round(m.stride*pitch.cm/100)+' cm'
   }else if(step===2){
    const s=points[right?12:11],e=points[right?14:13],w=points[right?16:15],on=e.clone().sub(s),fore=w.clone().sub(e)
    pairs=[e,e.clone().addScaledVector(on.clone().normalize(),.26),...arc(e,on,fore,.17)]
    spot.copy(e).addScaledVector(on.normalize().add(fore.normalize()),.24)
    text=Math.round(m.elbow)+'°'
   }else if(step===3){
    const hip=points[23].clone().lerp(points[24],.5),neck=points[11].clone().lerp(points[12],.5),up=new T.Vector3(0,.62,0),lean=neck.clone().sub(hip).setZ(0)
    pairs=[hip,hip.clone().add(up),hip,hip.clone().addScaledVector(lean.clone().normalize(),.62),...arc(hip,up,lean,.45)]
    spot.copy(hip).addScaledVector(up.normalize().add(lean.normalize()),.36)
    text=Math.round(m.trunk)+'°'
   }
   group.visible=!!pairs
   label.hidden=!pairs
   if(!pairs)return
   const at=new T.Matrix4(),q=new T.Quaternion(),y=new T.Vector3(0,1,0)
   line.count=pairs.length/2
   for(let i=0;i<line.count;i++){
    const a=pairs[i*2],b=pairs[i*2+1],d=b.clone().sub(a),long=d.length()
    line.setMatrixAt(i,at.compose(a.clone().lerp(b,.5),q.setFromUnitVectors(y,d.normalize()),new T.Vector3(1,long,1)))
   }
   line.instanceMatrix.needsUpdate=true
   label.textContent=text
  },
  // Keep the number beside its spot on the turning body.
  place(camera,w,h){
   if(label.hidden)return
   const p=spot.clone().applyMatrix4(parent.matrixWorld).project(camera)
   label.style.transform='translate('+((p.x+1)/2*w).toFixed(1)+'px,'+((1-p.y)/2*h).toFixed(1)+'px) translate(-50%,-50%)'
  }
 }
}
