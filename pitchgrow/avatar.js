import * as T from './three.js'
const vector=(x,y,z)=>new T.Vector3(x,y,z)
const up=vector(0,1,0)
const white=0xe2ebf8,dark=0x475775
const midpoint=(a,b)=>a.clone().lerp(b,.5)
export function shape(parent,geometry,color){
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.7}))
 parent.add(mesh)
 return mesh
}
export function oval(parent,color,x,y,z,w,h,d){
 const part=shape(parent,new T.SphereGeometry(1,24,16),color)
 part.position.set(x,y,z)
 part.scale.set(w,h,d)
 return part
}
// Smooth radius curves, with Y running along each anatomical segment.
export function sculpt(parent,color,profile,depth=1){
 const curve=new T.SplineCurve(profile.map(([y,r])=>new T.Vector2(r,y)))
 const m=shape(parent,new T.LatheGeometry(curve.getPoints(40),24),color)
 m.scale.z=depth
 return m
}
function playerHead(){
 const group=new T.Group()
 const skull=sculpt(group,white,[[-.137,0],[-.126,.042],[-.074,.076],[-.008,.101],[.054,.099],[.101,.071],[.124,.034],[.129,0]],1.09)
 const positions=skull.geometry.attributes.position
 for(let i=0;i<positions.count;i++){
  const jaw=Math.max(0,-positions.getY(i)/.137)
  positions.setZ(i,positions.getZ(i)+jaw*.048)
 }
 skull.geometry.computeVertexNormals()
 return group
}
function hand(side){
 const palm=new T.Group()
 oval(palm,white,0,.053,0,.043,.054,.022)
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.021
  const length=[.055,.073,.083,.073][i]
  const finger=shape(palm,new T.CapsuleGeometry(.009,length-.018,5,10),white)
  finger.position.set(x*1.14,.087+length/2,0)
  finger.rotation.z=-x*4
 }
 const thumb=shape(palm,new T.CapsuleGeometry(.012,.047,5,10),white)
 thumb.position.set(side*.046,.065,.007)
 thumb.rotation.z=-side*.63
 return palm
}
function foot(){
 const group=new T.Group()
 oval(group,white,0,-.036,-.004,.046,.055,.062)
 oval(group,white,0,-.062,.078,.055,.032,.125)
 const arch=oval(group,white,0,-.036,.056,.044,.037,.085)
 arch.rotation.x=.34
 return group
}
export function align(mesh,a,b){
 const delta=b.clone().sub(a)
 mesh.position.copy(midpoint(a,b))
 mesh.scale.y=delta.length()
 mesh.quaternion.setFromUnitVectors(up,delta.normalize())
}
export function orient(mesh,across,vertical){
 const y=vertical.clone().normalize()
 const z=across.clone().cross(y).normalize()
 if(z.lengthSq()<.5)return
 mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z))
}
export function mannequin(body){
 const head=playerHead()
 const torso=new T.Group()
 body.add(head,torso)
 sculpt(torso,white,[[.34,0],[.37,.122],[.45,.133],[.72,.173],[.89,.19],[.99,.162],[1.055,.084],[1.06,0]],.68)
 sculpt(torso,dark,[[.04,0],[.08,.115],[.24,.111],[.4,.119],[.48,.11],[.49,0]],.81)
 const pelvis=sculpt(body,white,[[-.108,0],[-.092,.092],[-.04,.145],[.037,.157],[.084,.13],[.094,0]],.74)
 const neck=shape(body,new T.CylinderGeometry(.046,.058,1,18),dark)
 const segments=[]
 function limb(i,j,profile){
  const tube=sculpt(body,white,profile)
  segments.push(p=>align(tube,p[i],p[j]))
 }
 function joint(i,r,color){
  const m=oval(body,color,0,0,0,r,r,r)
  segments.push(p=>m.position.copy(p[i]))
 }
 for(const s of [0,1]){
  const accent=white
  joint(11+s,.052,accent)
  limb(11+s,13+s,[[-.43,0],[-.39,.048],[-.25,.061],[.04,.055],[.3,.043],[.415,.037],[.43,0]])
  joint(13+s,.041,accent)
  limb(13+s,15+s,[[-.43,0],[-.38,.039],[-.18,.047],[.19,.035],[.42,.026],[.43,0]])
  joint(15+s,.028,accent)
  joint(23+s,.067,accent)
  limb(23+s,25+s,[[-.44,0],[-.39,.067],[-.23,.083],[.04,.076],[.29,.056],[.416,.047],[.43,0]])
  joint(25+s,.05,accent)
  limb(25+s,27+s,[[-.44,0],[-.4,.046],[-.18,.062],[.15,.045],[.425,.031],[.44,0]])
  joint(27+s,.035,accent)
  const palm=hand(s?1:-1),shoe=foot()
  body.add(palm,shoe)
  segments.push(p=>{
   palm.position.copy(p[15+s])
   const direction=p[19+s].clone().sub(p[15+s]).normalize()
   const lateral=p[17+s]?p[19+s].clone().sub(p[17+s]).normalize().multiplyScalar(s?1:-1):vector(1,0,0)
   orient(palm,lateral,direction)
   shoe.position.copy(p[27+s])
   const forward=p[31+s].clone().sub(p[27+s]).normalize()
   const across=up.clone().cross(forward).normalize()
   const vertical=forward.clone().cross(across)
   vertical.applyAxisAngle(across,-.35)
   orient(shoe,across,vertical)
  })
 }
 return p=>{
  const shoulders=midpoint(p[11],p[12]),hips=midpoint(p[23],p[24])
  const spine=shoulders.clone().sub(hips)
  torso.position.copy(hips)
  torso.scale.y=spine.length()
  torso.scale.x=p[11].distanceTo(p[12])/.372
  pelvis.scale.x=p[23].distanceTo(p[24])/.224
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
 pair(19,[.72,.47,.13],[-.51,.84,.19])
 pair(23,[.11,0,-.05],[-.11,0,.05])
 pair(25,[.465,-.22,-.12],[-.4,-.26,.14])
 pair(27,[.56,-.61,-.1],[-.64,-.63,.14])
 pair(31,[.73,-.68,-.03],[-.75,-.70,.25])
 return p
}
