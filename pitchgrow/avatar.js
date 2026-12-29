import * as T from './three.js'
const vector=(x,y,z)=>new T.Vector3(x,y,z)
const up=vector(0,1,0)
const wood=0xe3bd8b,light=0xf5dbb3,dark=0x704d39
const midpoint=(a,b)=>a.clone().lerp(b,.5)
function shape(parent,geometry,color){
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.7}))
 parent.add(mesh)
 return mesh
}
function oval(parent,color,x,y,z,w,h,d){
 const part=shape(parent,new T.SphereGeometry(1,24,16),color)
 part.position.set(x,y,z)
 part.scale.set(w,h,d)
 return part
}
function playerHead(){
 const group=new T.Group()
 oval(group,light,0,0,0,.106,.14,.111)
 oval(group,wood,0,-.02,.108,.018,.023,.022)
 return group
}
function align(mesh,a,b){
 const delta=b.clone().sub(a)
 mesh.position.copy(midpoint(a,b))
 mesh.scale.y=delta.length()
 mesh.quaternion.setFromUnitVectors(up,delta.normalize())
}
function orient(mesh,across,vertical){
 const y=vertical.clone().normalize()
 const z=across.clone().cross(y).normalize()
 if(z.lengthSq()<.5)return
 mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z))
}
export function mannequin(body){
 const head=playerHead()
 const torso=new T.Group()
 body.add(head,torso)
 const profile=[[0,.22],[.092,.25],[.135,.43],[.169,.69],[.177,.87],[.152,1],[.064,1.08],[0,1.08]]
 shape(torso,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32),light).scale.z=.72
 oval(torso,dark,0,.74,.124,.008,.185,.006)
 oval(torso,wood,0,.17,0,.098,.156,.084)
 const pelvis=oval(body,wood,0,0,0,.173,.104,.112)
 const neck=shape(body,new T.CylinderGeometry(.048,.062,1,18),dark)
 const segments=[]
 function limb(i,j,r1,r2,color,from=0,to=1){
  const tube=shape(body,new T.CylinderGeometry(r2,r1,1,20),color)
  segments.push(p=>align(tube,p[i].clone().lerp(p[j],from),p[i].clone().lerp(p[j],to)))
 }
 function joint(i,r,color){
  const m=oval(body,color,0,0,0,r,r,r)
  segments.push(p=>m.position.copy(p[i]))
 }
 for(const s of [0,1]){
  const accent=s?0xff9338:0x38b9fa
  joint(11+s,.064,accent)
  limb(11+s,13+s,.058,.04,wood,.09,.93)
  joint(13+s,.046,accent)
  limb(13+s,15+s,.047,.029,light,.09,.94)
  joint(15+s,.035,accent)
  limb(15+s,19+s,.03,.036,wood,.16)
  joint(19+s,.037,wood)
  joint(23+s,.079,accent)
  limb(23+s,25+s,.078,.056,light,.08,.93)
  joint(25+s,.059,accent)
  limb(25+s,27+s,.058,.033,wood,.08,.94)
  joint(27+s,.042,accent)
  limb(27+s,31+s,.046,.037,light)
  joint(31+s,.037,light)
 }
 return p=>{
  const shoulders=midpoint(p[11],p[12]),hips=midpoint(p[23],p[24])
  const spine=shoulders.clone().sub(hips)
  torso.position.copy(hips)
  torso.scale.y=spine.length()
  torso.scale.x=p[11].distanceTo(p[12])/.372
  pelvis.scale.x=.173*p[23].distanceTo(p[24])/.224
  orient(torso,p[11].clone().sub(p[12]),spine)
  pelvis.position.copy(hips)
  orient(pelvis,p[23].clone().sub(p[24]),spine)
  const ears=midpoint(p[7],p[8])
  head.position.copy(ears)
  align(neck,shoulders,ears)
  const across=p[7].clone().sub(p[8])
  if(p[0])orient(head,across,p[0].clone().sub(ears).cross(across))
  else head.quaternion.copy(torso.quaternion)
  for(const update of segments)update(p)
 }
}
export function standing(){
 const p=[]
 p[0]=vector(0,.7,.1)
 for(const s of [0,1]){
  const sign=s?-1:1
  for(const [i,x,y,z] of [[7,.08,.7,0],[11,.18,.49,0],[13,.32,.23,0],[15,.43,0,.04],[19,.47,-.09,.06],[23,.11,0,0],[25,.14,-.4,.01],[27,.17,-.8,0],[31,.2,-.86,.15]]){
   p[i+s]=vector(sign*x,y,z)
  }
 }
 return p
}
export function demo(){
 const p=[]
 function pair(i,a,b){p[i]=vector(...a);p[i+1]=vector(...b)}
 p[0]=vector(.16,.69,.085)
 pair(7,[.1,.71,-.055],[0,.71,.065])
 pair(11,[.225,.486,-.06],[-.142,.52,.08])
 pair(13,[.45,.43,.06],[-.415,.48,.15])
 pair(15,[.63,.51,.14],[-.49,.73,.18])
 pair(19,[.71,.55,.16],[-.47,.82,.19])
 pair(23,[.11,0,-.05],[-.11,0,.05])
 pair(25,[.465,-.18,-.12],[-.29,-.39,.14])
 pair(27,[.56,-.61,-.1],[-.656,-.68,.14])
 pair(31,[.73,-.69,-.03],[-.51,-.73,.21])
 return p
}
