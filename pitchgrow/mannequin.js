import * as T from './three.js'
import {proportions} from './rig.js'
// Faceless youth mannequin driven by the 33 MediaPipe world landmarks.
// Same contract as avatar.js: paint(points), where points[i] is a Vector3 (y up, z toward the camera) or null.
// Give it retargeted points: rig.js keeps lengths constant and fits them to the player. Each part is sized by
// its length relative to rig.js's defaults, so default proportions show the model exactly as sculpted.
const SIZE=1.12 // the model stands 1.45 m; rig.js draws a slightly larger figure
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const DOWN=V(0,-1,0)

// Reads only what scripts/mannequin/build.py writes: one buffer, float positions/normals, uint16 indices.
export function parse(buffer){
 const head=new DataView(buffer)
 if(head.getUint32(0,true)!==0x46546c67)throw Error('Not a GLB file')
 const size=head.getUint32(12,true)
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)))
 const start=28+size
 const read=i=>{
  const a=doc.accessors[i],offset=start+doc.bufferViews[a.bufferView].byteOffset
  return a.type==='VEC3'?new T.BufferAttribute(new Float32Array(buffer,offset,a.count*3),3):new T.BufferAttribute(new Uint16Array(buffer,offset,a.count),1)
 }
 const materials=doc.materials.map(m=>{
  const {baseColorFactor:[r,g,b],roughnessFactor:roughness}=m.pbrMetallicRoughness
  return new T.MeshStandardMaterial({name:m.name,color:new T.Color(r,g,b),roughness,metalness:0})
 })
 const nodes=doc.nodes.map(n=>{
  const node=new T.Group()
  node.name=n.name
  node.position.fromArray(n.translation)
  for(const p of doc.meshes[n.mesh].primitives){
   const g=new T.BufferGeometry()
   g.setAttribute('position',read(p.attributes.POSITION))
   g.setAttribute('normal',read(p.attributes.NORMAL))
   g.setIndex(read(p.indices))
   node.add(new T.Mesh(g,materials[p.material]))
  }
  return node
 })
 return {nodes,links:doc.nodes.map(n=>n.children??[])}
}

export function rig({nodes,links},body){
 const part={},rest={}
 nodes.forEach((n,i)=>{part[n.name]=n;for(const c of links[i])rest[nodes[c].name]=nodes[c].position.clone()})
 // Parts sit side by side in the group and get body-space transforms, so any one can be hidden alone.
 for(const n of nodes){n.visible=false;body.add(n)}
 const mid=(a,b)=>a&&b?a.clone().lerp(b,.5):null
 const at=(parent,name)=>rest[name].clone().multiply(part[parent].scale).applyQuaternion(part[parent].quaternion).add(part[parent].position)
 const basis=(x,y,z)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 function put(name,pos,q,long=1,wide=1){
  const n=part[name]
  n.scale.set(SIZE*wide,SIZE*long,SIZE)
  // Joint spheres stay round when their limb is longer or shorter.
  for(const m of n.children)if(m.material.name.startsWith('joint'))m.scale.y=1/long
  n.position.copy(pos);n.quaternion.copy(q);n.visible=true
 }
 // x across the body wins over the spine direction, so hip and shoulder tilt stay visible.
 function across(left,right,up){
  const x=left.clone().sub(right).normalize()
  const y=up.clone().addScaledVector(x,-up.dot(x)).normalize()
  return basis(x,y,x.clone().cross(y))
 }
 // Turns the parent's frame onto the bone, then settles the twist around it on a hinge axis when one is known.
 function aim(parent,dir,hinge,trust=1){
  const q=part[parent].quaternion.clone()
  q.premultiply(new T.Quaternion().setFromUnitVectors(DOWN.clone().applyQuaternion(q),dir))
  if(hinge&&trust>0){
   const x=V(1).applyQuaternion(q),h=hinge.clone().addScaledVector(dir,-hinge.dot(dir))
   if(h.lengthSq()>1e-8){
    h.normalize()
    q.premultiply(new T.Quaternion().setFromAxisAngle(dir,Math.atan2(x.clone().cross(h).dot(dir),x.dot(h))*trust))
   }
  }
  return q
 }
 const dir=(a,b)=>a&&b&&a.distanceToSquared(b)>1e-8?b.clone().sub(a).normalize():null
 function limb(side,s,p,[parent,upper,lower,end],[a,b,c],[long1,long2],bend,tip){
  const d1=dir(p[a+s],p[b+s])
  if(!part[parent].visible||!d1)return
  const d2=dir(p[b+s],p[c+s])
  // The elbow/knee plane fixes the roll; it fades out as the limb straightens and the plane becomes noise.
  const hinge=d2?d1.clone().cross(d2).multiplyScalar(bend):null
  const trust=hinge?T.MathUtils.smoothstep(hinge.length(),.12,.45):0
  put(upper+side,at(parent,upper+side),aim(parent,d1,hinge,trust),p[a+s].distanceTo(p[b+s])/proportions[long1])
  if(!d2)return
  put(lower+side,at(upper+side,lower+side),aim(upper+side,d2,hinge,trust),p[b+s].distanceTo(p[c+s])/proportions[long2])
  tip(lower+side,end+side)
 }
 return p=>{
  for(const n of nodes)n.visible=false
  const top=mid(p[11],p[12]),low=mid(p[23],p[24])
  if(!top||!low)return
  const up=dir(low,top)
  if(!up)return
  const hips=across(p[23],p[24],up),ribs=across(p[11],p[12],up)
  const tall=low.distanceTo(top)/proportions.torso
  const hipWide=p[23].distanceTo(p[24])/proportions.hipWidth,ribWide=p[11].distanceTo(p[12])/proportions.shoulderWidth
  put('pelvis',low,hips,1,hipWide)
  // Place the ribs from the spine line, at the model's own torso length, then bridge the waist.
  const torso=(rest.abdomen.y+rest.chest.y+rest.upperArmL.y)*SIZE*tall
  const ribScale=V(SIZE*ribWide,SIZE*tall,SIZE)
  const shoulders=low.clone().addScaledVector(up,torso)
  const chestAt=shoulders.sub(V(0,rest.upperArmL.y,rest.upperArmL.z).multiply(ribScale).applyQuaternion(ribs))
  put('abdomen',at('pelvis','abdomen').lerp(chestAt.clone().sub(rest.chest.clone().multiply(ribScale).applyQuaternion(ribs)),.5),hips.clone().slerp(ribs,.5),tall,(hipWide+ribWide)/2)
  put('chest',chestAt,ribs,tall,ribWide)
  const ears=mid(p[7],p[8])
  if(ears){
   const neckAt=at('chest','neck'),lean=dir(neckAt,ears)
   // The ear line and nose give the facing; the neck follows half way.
   let look=ribs.clone()
   const x=dir(p[8],p[7])
   if(p[0]){
    const z=p[0].clone().sub(ears).addScaledVector(x,-p[0].clone().sub(ears).dot(x)).normalize()
    look=basis(x,z.clone().cross(x),z)
    look.multiply(new T.Quaternion().setFromAxisAngle(V(1),-.12)) // nose sits below the ears
   }
   const follow=new T.Quaternion().setFromUnitVectors(V(0,1).applyQuaternion(ribs),lean).multiply(ribs)
   put('neck',neckAt,ribs.clone().slerp(follow,.6).slerp(look,.25))
   put('head',at('neck','head'),look)
  }
  for(const s of [0,1]){
   const side='LR'[s]
   limb(side,s,p,['chest','upperArm','foreArm','hand'],[11,13,15],['upperArm','forearm'],-1,(fore,hand)=>{
    const wrist=p[15+s],index=p[19+s],pinky=p[17+s]
    const d=dir(wrist,index&&pinky?mid(index,pinky):index)??DOWN.clone().applyQuaternion(part[fore].quaternion)
    // Index is at +z of the hand, pinky at -z, so the palm normal gives the hinge.
    const z=index&&pinky?dir(pinky,index):null
    put(hand,at(fore,hand),aim(fore,d,z?d.clone().negate().cross(z):null))
   })
   limb(side,s,p,['pelvis','thigh','shank','foot'],[23,25,27],['thigh','shin'],1,(shank,foot)=>{
    const q=part[shank].quaternion,from=p[29+s]??p[27+s],z=dir(from,p[31+s])
    let turn=q.clone()
    if(z){
     // Toes give the direction; the shank supplies the missing roll. From the ankle the toe line also drops.
     const y=V(0,1).applyQuaternion(q)
     if(Math.abs(y.dot(z))<.98){
      const x=y.cross(z).normalize()
      turn=basis(x,z.clone().cross(x),z)
      if(!p[29+s])turn.multiply(new T.Quaternion().setFromAxisAngle(V(1),-.42))
     }
    }
    put(foot,at(shank,foot),turn)
   })
  }
 }
}

export async function load(body,url='mannequin.glb'){
 const response=await fetch(url)
 if(!response.ok)throw Error('Mannequin model failed to load')
 return rig(parse(await response.arrayBuffer()),body)
}
