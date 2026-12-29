import * as T from './three.js'
const vector=(x,y,z)=>new T.Vector3(x,y,z)
const up=vector(0,1,0)
export function mannequin(body){
 const pieces=[]
 const white=0xdde6f0, navy=0x36465e, left=0x38b9fa, right=0xff9338
 function part(shape,color){
  const m=new T.Mesh(shape,new T.MeshStandardMaterial({color,roughness:.48,metalness:.12}))
  body.add(m)
  pieces.push(m)
  return m
 }
 function oval(color){
  const m=part(new T.SphereGeometry(1,24,18),color)
  return (p,x,y=x,z=x)=>{
   if(!p)return
   m.visible=true
   m.position.copy(p)
   m.scale.set(x,y,z)
  }
 }
 function link(color,r1,r2){
  const m=part(new T.CylinderGeometry(r2,r1,1,24),color)
  return (a,b)=>{
   if(!a||!b)return
   const axis=b.clone().sub(a)
   m.visible=true
   m.position.copy(a).lerp(b,.5)
   m.scale.y=axis.length()
   m.quaternion.setFromUnitVectors(up,axis.normalize())
  }
 }
 const limbs=[]
 for(const side of [0,1]){
  const tint=side?right:left
  for(const [i,j,start,end,color] of [[11,13,.061,.044,white],[13,15,.049,.029,tint],[15,19,.032,.038,navy],[23,25,.083,.057,navy],[25,27,.058,.033,white],[27,31,.047,.035,tint]]){
   const joint=oval(tint),segment=link(color,start,end),tip=oval(color)
   limbs.push(p=>{
    const a=p[i+side],b=p[j+side]
    if(!a)return
    joint(a,start*1.03)
    if(!b)return
    segment(a,b)
    tip(b,end)
   })
  }
 }
 const profile=[[0,-1],[.64,-.96],[.68,-.55],[.78,-.15],[.99,.38],[1,.65],[.91,.81],[.4,.98],[0,1]]
 const chest=part(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),36),white)
 const pelvis=part(new T.SphereGeometry(1,24,18),navy)
 const neck=link(navy,.05,.046),skull=oval(white),face=oval(navy)
 const mid=(a,b)=>a&&b?a.clone().lerp(b,.5):null
 return p=>{
  for(const m of pieces)m.visible=false
  for(const limb of limbs)limb(p)
  const top=mid(p[11],p[12]),bottom=mid(p[23],p[24])
  if(top&&bottom){
   const y=top.clone().sub(bottom)
   const length=y.length()
   y.normalize()
   for(const [m,i,t,width,height,depth] of [[chest,11,.595,.51,.48,.115],[pelvis,23,.065,.78,.26,.115]]){
    const x=p[i].clone().sub(p[i+1])
    const span=x.length()
    const z=x.cross(y).normalize()
    m.visible=true
    m.position.copy(bottom).lerp(top,t)
    m.scale.set(Math.max(.135,span*width),length*height,depth)
    m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z),y,z))
   }
  }
  const h=mid(p[7],p[8])
  if(h){
   neck(top,h)
   skull(h,.098,.128,.105)
   if(p[0])face(h.clone().add(p[0].clone().sub(h).setLength(.104)),.027)
  }
 }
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
