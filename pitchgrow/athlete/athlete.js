// One continuous human body driven by motion capture. Mesh and weights: Anny / MakeHuman (CC0), see scripts/athlete.
// Every limb runs from one measured joint centre to the next, takes the measured facings, and spreads its twist
// along its length. Nothing here moves a joint: only girth, fingers and the soft parts in between are estimated.
import * as T from '../three.js'
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),of=a=>V(...a)
const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep
const Q=()=>new T.Quaternion(),UP=V(0,1,0)
const between=(a,b)=>Q().setFromUnitVectors(a,b)
const flat=(v,axis)=>v.clone().addScaledVector(axis,-v.dot(axis)).normalize()
const angle=(a,b,axis)=>Math.atan2(a.clone().cross(b).dot(axis),a.dot(b))
const about=(axis,a)=>Q().setFromAxisAngle(axis,a)
const frame=(x,y)=>{const u=flat(x,y);return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(u,y,u.clone().cross(y)))}
const basis=m=>Q().setFromRotationMatrix(new T.Matrix4().makeBasis(...[0,1,2].map(i=>V(m[0][i],m[1][i],m[2][i]))))
export const BALL=.0366
export const GRIP=V(0,.128,.05) // ball centre from the wrist, in the hand's frame (estimated)

// The axes of a demo file, one row per frame. Files that store changes from row to row are told apart by `coded`.
export function readAxes({axis},coded=false){
 if(!axis)return null
 let sum
 return axis.map(row=>{
  sum=coded&&sum?sum.map((v,j)=>v.map((n,k)=>n+row[j][k])):row
  return sum.map(v=>V(...v).normalize())
 })
}
export async function loadAthlete(url=new URL('./athlete.json',import.meta.url)){
 const rig=await (await fetch(url)).json()
 return unpack(rig,await (await fetch(new URL('./athlete.bin',url))).arrayBuffer())
}
export function unpack(rig,buffer){
 const n=rig.vertices,g=new T.BufferGeometry()
 let at=0
 const take=(Type,size,count=n)=>{const a=new Type(buffer,at,size*count);at+=a.byteLength;return a}
 const packed=take(Uint16Array,4),position=new Float32Array(n*3)
 for(let i=0;i<n;i++)for(let k=0;k<3;k++)position[i*3+k]=rig.low[k]+rig.size[k]*packed[i*4+k]/65535
 g.setAttribute('position',new T.BufferAttribute(position,3))
 g.setAttribute('normal',new T.BufferAttribute(take(Int8Array,4),4,true))
 g.setAttribute('skinIndex',new T.BufferAttribute(take(Uint8Array,4),4))
 g.setAttribute('skinWeight',new T.BufferAttribute(take(Uint8Array,4),4,true))
 g.setAttribute('shade',new T.BufferAttribute(take(Uint8Array,4),4,true))
 g.setIndex(new T.BufferAttribute(take(Uint16Array,3,rig.triangles),1))
 g.boundingSphere=new T.Sphere(V(),50)
 return {rig,geometry:g}
}

// One skinned vertex, as the graphics card computes it.
export function skin(g,matrices,i){
 const a=g.attributes,out=V(),p=V().fromBufferAttribute(a.position,i)
 for(let k=0;k<4;k++){const w=a.skinWeight.array[i*4+k]/255;if(w)out.addScaledVector(p.clone().applyMatrix4(matrices[a.skinIndex.array[i*4+k]]),w)}
 return out
}
// Vertices in a thin slice through each joint, square to the limb.
function joinRings(g,rig,rest){
 if(g.userData.rings)return g.userData.rings
 const family={elbow:/^(upper|elbow|fore)/,wrist:/^(fore|wrist|hand)/,knee:/^(thigh|knee|shank)/,ankle:/^(shank|ankle|foot)/}
 const near={elbow:['shoulder','wrist'],wrist:['elbow','hand'],knee:['hip','ankle'],ankle:['knee']},rings={}
 for(const name in family)rings[name]=rest.map((r,s)=>{
  const at=r.p[name],[a,b]=near[name],line=at.clone().sub(r.p[a]).normalize(),ids=[]
  if(b)line.add(r.p[b].clone().sub(at).normalize()).normalize()
  for(let i=0;i<rig.vertices;i++){
   if(Math.abs(V().fromBufferAttribute(g.attributes.position,i).sub(at).dot(line))>.012)continue
   let w=0
   for(let k=0;k<4;k++){const bone=rig.bones[g.attributes.skinIndex.array[i*4+k]];if(bone.endsWith(r.S)&&family[name].test(bone))w+=g.attributes.skinWeight.array[i*4+k]/255}
   if(w>.9)ids.push(i)
  }
  return {ids,s}
 })
 return g.userData.rings=rings
}

// The matrices of one pitcher. solve(points, facing) fills `matrices` for one frame.
export function createRig({rig,geometry},body,right){
 const id=Object.fromEntries(rig.bones.map((n,i)=>[n,i])),matrices=rig.bones.map(()=>new T.Matrix4())
 const rest=['L','R'].map(S=>{
  const {j,R,fingers}=rig.side[S],p=Object.fromEntries(Object.entries(j).map(([k,v])=>[k,of(v)]))
  const dir=(a,b)=>p[b].clone().sub(p[a]).normalize(),len=(a,b)=>p[b].distanceTo(p[a])
  return {p,S,elbow:of(R.elbow),knee:of(R.knee),hand:basis(R.hand),foot:basis(R.foot),
   upper:dir('shoulder','elbow'),fore:dir('elbow','wrist'),thigh:dir('hip','knee'),shank:dir('knee','ankle'),
   long:{upper:len('shoulder','elbow'),fore:len('elbow','wrist'),thigh:len('hip','knee'),shank:len('knee','ankle')},
   fingers:Object.values(fingers).map(f=>f.map(of))}
 })
 // Girth follows mass and height; at the joints it follows the measured widths.
 const tall=body.height/rig.height,bulk=Math.sqrt(body.mass/(rig.litres*1.02)/tall)
 const wide=(name,lo,hi)=>clamp(body[name]/rig.width[name],lo,hi)
 let elbow=wide('elbow',.66,1.1),wrist=wide('wrist',.9,1.25),knee=wide('knee',.85,1.18),ankle=wide('ankle',.9,1.28),girth
 function fill(){
  girth={upper:[bulk,bulk,(bulk+elbow)/2,elbow],fore:[elbow,(bulk+elbow)/2,(bulk+wrist)/2,wrist],
   thigh:[bulk,bulk,(bulk+knee)/2,knee],shank:[knee,bulk,(bulk+ankle)/2,ankle*.95]}
 }
 fill()
 const palm=lerp(tall,wrist,.4)
 const handedness=right?1:0
 const M=new T.Matrix4(),N=new T.Matrix4()
 // Move the bone's rest point `from` to `to`, turning by q, after scaling along the axes of `own`.
 function put(name,to,q,from,own,sx=1,sy=sx,sz=sx){
  const m=matrices[id[name]].makeRotationFromQuaternion(q)
  if(own){
   M.makeRotationFromQuaternion(own);N.copy(M).transpose()
   m.multiply(M).multiply(new T.Matrix4().makeScale(sx,sy,sz)).multiply(N)
  }else m.scale(V(sx,sy,sz))
  m.multiply(N.makeTranslation(-from.x,-from.y,-from.z))
  m.elements[12]+=to.x;m.elements[13]+=to.y;m.elements[14]+=to.z
 }
 const half=(a,b)=>a.clone().slerp(b,.5)
 const none=Q()
 // Turn of a limb with no twist of its own, and the hinge the joint centres show.
 const swing=(turn,from,to)=>between(from.clone().applyQuaternion(turn),to).multiply(turn)
 function limbs(p,q,s){
  const r=rest[s],d=(a,b)=>p[b+s].clone().sub(p[a+s]).normalize()
  const upper=d(11,13),fore=d(13,15),thigh=d(23,25),shank=d(25,27)
  const arm=swing(q.chest,r.upper,upper),leg=swing(q.pelvis,r.thigh,thigh)
  const one=(base,axis,from,next,rest)=>{
   const n=axis.clone().cross(next),bend=Math.asin(clamp(n.length(),0,1))
   return {twist:bend>1e-3?angle(flat(rest.clone().applyQuaternion(base),axis),flat(n,axis),axis):0,bend}
  }
  const foot=s?q.footR:q.footL
  return {upper,fore,thigh,shank,arm,leg,elbow:one(arm,upper,r.upper,fore,r.elbow),knee:one(leg,thigh,r.thigh,shank,r.knee),
   toe:angle(flat(r.knee.clone().applyQuaternion(leg),thigh),flat(V(1).applyQuaternion(foot),thigh),thigh)}
 }
 // `axes` are the measured lines through each elbow and knee, one [elbowL, elbowR, kneeL, kneeR] per frame. They give
 // the twist of upper arm and thigh directly. Without them it is read off the plane the limb folds in.
 // A nearly straight limb does not show its hinge, so there the twist is carried over from the frames around it.
 let twists=new Map()
 function study(frames,axes){
  twists=new Map()
  if(axes){
   frames.forEach((f,i)=>twists.set(f.points,[0,1].map(s=>{
    const now=limbs(f.points,f.facing,s),r=rest[s],twist=(base,own,axis,line)=>angle(flat(own.clone().applyQuaternion(base),axis),flat(line,axis),axis)
    return {elbow:twist(now.arm,r.elbow,now.upper,axes[i][s].clone().negate()),knee:twist(now.leg,r.knee,now.thigh,axes[i][2+s])}
   })))
   return
  }
  const all=frames.map(f=>[0,1].map(s=>limbs(f.points,f.facing,s)))
  frames.forEach((f,i)=>twists.set(f.points,[0,1].map(s=>Object.fromEntries(['elbow','knee'].map(k=>{
   const now=all[i][s][k],sure=smooth(now.bend,.14,.5)
   let x=0,y=0
   if(sure<1)for(let j=0;j<frames.length;j++){
    const dt=(frames[j].time-f.time)/.05
    if(Math.abs(dt)>5)continue
    const o=all[j][s][k],w=Math.exp(-dt*dt/2)*smooth(o.bend,.1,.5)
    x+=w*Math.cos(o.twist);y+=w*Math.sin(o.twist)
    if(k==='knee'){const v=.04*Math.exp(-dt*dt/2);x+=v*Math.cos(all[j][s].toe);y+=v*Math.sin(all[j][s].toe)}
    else x+=1e-4
   }
   const l=Math.hypot(x,y)||1
   return [k,Math.atan2(sure*Math.sin(now.twist)+(1-sure)*y/l,sure*Math.cos(now.twist)+(1-sure)*x/l)]
  })))))
 }
 const report={}
 function chain(name,s,start,from,length,base,axis,own,twist,first=0){
  const r=rest[s],k=length/r.long[name],turns=[0,1/3,2/3,1].map(t=>about(axis,twist*(first+(1-first)*t)).multiply(base))
  turns.forEach((turn,i)=>put(name+i+r.S,start,turn,from,own,girth[name][i],k,girth[name][i]))
  return turns
 }
 const own=rest.map(r=>({upper:frame(r.elbow,r.upper),fore:frame(r.elbow,r.fore),thigh:frame(r.knee,r.thigh),shank:frame(r.knee,r.shank)}))
 const hipmid=of(rig.hipmid),mid=of(rig.shoulders),collar=of(rig.collar)
 const hipsRest=rest[0].p.hip.distanceTo(rest[1].p.hip)
 const waist=rig.waist.map(of),neck=rig.neck.map(of),band=of(rig.headband)
 const skull=[(body.head+.022)/rig.headwidth,tall,tall]
 const chestSize=V(lerp(bulk,tall,.5),1,clamp(body.chest/rig.depth,.9,1.2))
 // Finger bends [knuckle, middle, tip, spread], thumb [across, middle, tip, roll]. The grip was solved so that thumb,
 // index, middle and ring finger touch the ball; the data has no fingers.
 const grip=[[0.45,0,0,-0.15],[.4,.7,.49,-.12],[.1,.8,.56,.12],[.3,1,.7,-.12],[.8,.8,.5,-.05]],loose=[[.1,.1,.05,.05],[.1,.14,.1,.02],[.14,.18,.12,0],[.18,.22,.15,0],[.22,.26,.18,0]]
 let ratio=null
 function curve(a,b,ta,tb,t){ // cubic from a to b
  const u=t*t,v=u*t
  return a.clone().multiplyScalar(2*v-3*u+1).addScaledVector(ta,v-2*u+t).addScaledVector(b,3*u-2*v).addScaledVector(tb,v-u)
 }
 function bridge(names,ts,rests,a,b,qa,qb,sa,sb){
  const along=rests[1].clone().sub(rests[0]),l=a.distanceTo(b)/along.length()
  const ta=along.clone().applyQuaternion(qa).multiplyScalar(l),tb=along.clone().applyQuaternion(qb).multiplyScalar(l)
  names.forEach((name,i)=>{
   const t=ts[i],s=sa.clone().lerp(sb,t)
   put(name,curve(a,b,ta,tb,t),qa.clone().slerp(qb,t),rests[0].clone().lerp(rests[1],t),null,s.x,lerp(1,l,.9),s.z)
  })
 }
 function solve(p,q,released=true){
  const sh=p[11].clone().lerp(p[12],.5),low=p[23].clone().lerp(p[24],.5)
  ratio??=clamp(sh.distanceTo(low)/mid.distanceTo(hipmid),.85,1.25)
  const pelvis=V(lerp(p[23].distanceTo(p[24])/hipsRest,bulk,.5),ratio,bulk)
  put('pelvis',low,q.pelvis,hipmid,null,pelvis.x,pelvis.y,pelvis.z)
  // The chest hangs from the measured neck-base point (C7 and collar markers), not from the shrugging shoulders.
  const size=chestSize.clone().setY(ratio),base=V(...body.collar).applyQuaternion(q.chest).add(sh)
  put('chest',base,q.chest,collar,null,size.x,size.y,size.z)
  const through=(name,v)=>v.clone().applyMatrix4(matrices[id[name]])
  bridge(['waist1','waist2','waist3'],[.25,.5,.75],waist,through('pelvis',waist[0]),through('chest',waist[1]),q.pelvis,q.chest,V(lerp(pelvis.x,size.x,.3),1,bulk),size)
  const ears=p[7].clone().lerp(p[8],.5)
  put('head',ears,q.head,band,null,...skull)
  bridge(['neck1','neck2'],[.35,.75],neck,through('chest',neck[0]),through('head',neck[1]),q.chest,q.head,V(bulk,1,bulk),V(bulk,1,bulk))
  const known=twists.get(p)
  for(const s of [0,1]){
   const r=rest[s],S=r.S,o=own[s],now=limbs(p,q,s)
   const twist={...(known?.[s]??{elbow:now.elbow.twist,knee:now.knee.twist})}
   // Layback turns the upper arm up to about 190 degrees outward from rest, but never as far inward.
   if((s?1:-1)*twist.elbow<-2.44)twist.elbow+=(s?2:-2)*Math.PI
   const at=i=>p[i+s]
   // arm
   const inner=V(Math.sign(r.p.shoulder.x)*.03,1.5,.02),socket=through('chest',inner)
   const reach=at(11).clone().sub(socket),bar=r.p.shoulder.clone().sub(inner)
   const girdle=between(bar.clone().normalize().applyQuaternion(q.chest),reach.clone().normalize()).multiply(q.chest)
   const tilt=frame(V(0,1,0),bar.clone().normalize())
   put('clavicle'+S,at(11),girdle,r.p.shoulder,tilt,bulk,reach.length()/bar.length(),bulk)
   const upper=chain('upper',s,at(11),r.p.shoulder,at(11).distanceTo(at(13)),now.arm,now.upper,o.upper,twist.elbow,.3)
   put('shoulder'+S,at(11),half(girdle,upper[0]),r.p.shoulder,null,bulk)
   const hinge=flat(r.elbow.clone().applyQuaternion(upper[3]),now.fore)
   const foreBase=frame(hinge,now.fore).multiply(o.fore.clone().invert())
   const hand=(s?q.handR:q.handL).clone(),handTurn=hand.clone().multiply(r.hand.clone().invert())
   const thumb=V(1).applyQuaternion(r.hand),turned=angle(flat(flat(thumb,r.fore).applyQuaternion(foreBase),now.fore),flat(V(1).applyQuaternion(hand),now.fore),now.fore)
   const fore=chain('fore',s,at(13),r.p.elbow,at(13).distanceTo(at(15)),foreBase,now.fore,o.fore,turned)
   put('elbow'+S,at(13),half(upper[3],fore[0]),r.p.elbow,null,elbow)
   put('hand'+S,at(15),handTurn,r.p.wrist,null,palm)
   put('wrist'+S,at(15),half(fore[3],handTurn),r.p.wrist,null,wrist)
   // fingers curl about the hand's thumb axis; the thumb folds toward the palm
   const holding=!released&&s===handedness,bends=holding?grip:loose,side=V(1).applyQuaternion(r.hand),face=V(0,0,1).applyQuaternion(r.hand),length=V(0,1).applyQuaternion(r.hand)
   const m=s?1:-1 // the left hand mirrors the right
   r.fingers.forEach((joints,f)=>{
    let q0=none.clone(),place=joints[0].clone()
    const [a,b,c,open]=bends[f]
    if(f)q0=about(face,m*open);else q0=about(length,m*open).multiply(about(face,m*a))
    const fold=f?[a,b,c]:[0,b,c]
    for(let k=0;k<3;k++){
     q0=q0.clone().multiply(about(side,fold[k]))
     const to=place.clone().sub(r.p.wrist).multiplyScalar(palm).applyQuaternion(handTurn).add(at(15))
     put('finger'+(f+1)+(k+1)+S,to,handTurn.clone().multiply(q0),joints[k],null,palm)
     place.add(joints[k+1].clone().sub(joints[k]).applyQuaternion(q0))
    }
   })
   // leg
   const thigh=chain('thigh',s,at(23),r.p.hip,at(23).distanceTo(at(25)),now.leg,now.thigh,o.thigh,twist.knee)
   put('hip'+S,at(23),half(q.pelvis,thigh[0]),r.p.hip,null,lerp(pelvis.x,bulk,.5),1,bulk)
   const kneeAxis=flat(r.knee.clone().applyQuaternion(thigh[3]),now.shank)
   const shankBase=frame(kneeAxis,now.shank).multiply(o.shank.clone().invert())
   const footTurn=(s?q.footR:q.footL).clone().multiply(r.foot.clone().invert())
   const footSide=V(1).applyQuaternion(r.foot)
   const yaw=angle(flat(flat(footSide,r.shank).applyQuaternion(shankBase),now.shank),flat(footSide.clone().applyQuaternion(footTurn),now.shank),now.shank)
   const shank=chain('shank',s,at(25),r.p.knee,at(25).distanceTo(at(27)),shankBase,now.shank,o.shank,yaw)
   put('knee'+S,at(25),half(thigh[3],shank[0]),r.p.knee,null,knee)
   const sole=(s?body.soleR:body.soleL)/r.p.ankle.y,longFoot=clamp(body.shoe+.07,.27,.33)/rig.foot
   put('foot'+S,at(27),footTurn,r.p.ankle,r.foot,Math.min(ankle,1.35),sole,longFoot)
   put('ankle'+S,at(27),half(shank[3],footTurn),r.p.ankle,null,ankle)
   report[S]={elbow:twist.elbow,knee:twist.knee,fore:turned,shank:yaw}
  }
  return matrices
 }
 // The skin at a joint is shared by several bones, so its real width is measured on the mesh and the girth corrected
 // until it matches the pitcher's.
 const rings=joinRings(geometry,rig,rest)
 function width(name){
  let sum=0
  for(const {ids,s} of rings[name]){
   const r=rest[s],line=(name==='elbow'?r.elbow:name==='knee'?r.knee:V(1).applyQuaternion(name==='wrist'?r.hand:r.foot)).clone().transformDirection(matrices[id[name+r.S]])
   let low=Infinity,high=-Infinity
   for(const i of ids){const v=skin(geometry,matrices,i).dot(line);low=Math.min(low,v);high=Math.max(high,v)}
   sum+=(high-low)/2
  }
  return sum
 }
 function tailor(frames){
  const some=[0,.2,.4,.6,.8].map(t=>frames[Math.floor(t*frames.length)]),mean={}
  for(let i=0;i<5;i++){
   for(const name in rings)mean[name]=0
   for(const f of some){solve(f.points,f.facing);for(const name in rings)mean[name]+=width(name)/some.length}
   elbow=clamp(elbow*body.elbow/mean.elbow,.5,1.5)
   wrist=clamp(wrist*body.wrist/mean.wrist,.7,1.5)
   knee=clamp(knee*body.knee/mean.knee,.7,1.5)
   ankle=clamp(ankle*body.ankle/mean.ankle,.7,1.7)
   fill()
  }
 }
 return {solve,study,tailor,matrices,report,rest,id,bulk,get girth(){return girth}}
}

export function athleteFigure(parent,asset,material){
 const group=new T.Group()
 group.visible=false
 parent.add(group)
 const count=asset.rig.bones.length,bones=Array.from({length:count},()=>new T.Bone())
 const skeleton=new T.Skeleton(bones,bones.map(()=>new T.Matrix4()))
 skeleton.update=()=>{} // matrices are written directly
 const mesh=new T.SkinnedMesh(asset.geometry,material)
 mesh.bindMode='detached'
 mesh.frustumCulled=false
 mesh.bind(skeleton,new T.Matrix4())
 mesh.castShadow=mesh.receiveShadow=true
 group.add(mesh)
 let rig
 return {group,mesh,get rig(){return rig},
  load(body,right,frames=[],axes=null){rig=createRig(asset,body,right);rig.study(frames,axes);if(frames.length)rig.tailor(frames)},
  update(points,facing,released){
   rig.solve(points,facing,released).forEach((m,i)=>m.toArray(skeleton.boneMatrices,i*16))
   if(!skeleton.boneTexture)skeleton.computeBoneTexture()
   skeleton.boneTexture.needsUpdate=true
  }}
}
