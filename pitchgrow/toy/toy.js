// An articulated drawing figure: rigid parts with their pivots on the measured joint centres and their measured facings.
import * as T from '../three.js'
import {fingers} from '../release.js?v=20261229r'
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),{clamp,lerp}=T.MathUtils
// The pitcher the parts were modelled on.
const REST={shoulder:.14,hip:.144,upper:.353,fore:.252,thigh:.457,shank:.477,bulk:Math.sqrt(85.73/1.854),head:.148,tall:1.854,sole:.087,foot:.283}
const between=(a,b)=>Q().setFromUnitVectors(a,b)
const basis=(x,y,z)=>Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
// Elbow and knee lines of every frame: [left elbow, right elbow, left knee, right knee]. Stored as steps from frame to frame.
export function readAxes({axis}){
 if(!axis)return null
 let sum
 return axis.map(row=>{
  sum=sum?sum.map((v,j)=>v.map((n,k)=>n+row[j][k])):row
  return sum.map(v=>V(...v).normalize())
 })
}
export async function loadToy(url=new URL('./toy.bin?v=20261229r',import.meta.url)){
 const answer=await fetch(url)
 if(!answer.ok)throw Error('figure '+answer.status)
 return unpack(await answer.arrayBuffer())
}
export function unpack(buffer){
 const long=new DataView(buffer).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,long))),from=4+long
 for(const p of Object.values(head)){
  const n=p.vertices,at=new Uint16Array(buffer,from+p.position,n*3),turn=new Int8Array(buffer,from+p.normal,n*3)
  p.v=Float32Array.from(at,(x,i)=>p.low[i%3]+x/65535*p.size[i%3])
  p.n=Float32Array.from(turn,x=>x/127)
  p.a=Float32Array.from(new Uint8Array(buffer,from+p.shade,n),x=>x/255)
  p.f=new Uint16Array(buffer,from+p.index,p.triangles*3)
 }
 return head
}
// Guide lines painted on the parts: where the long line runs (1 front and back, 2 front, 3 on top, 4 and 5 the left and
// right forearm, where it turns from the elbow to the palm) and the height of the ring.
const GUIDE={chest:[1,-.085],belly:[1,-.006],core:[1,9],pelvis:[1,.062],head:[1,.018],upperL:[2,-.21],foreL:[4,-.105],thighL:[2,-.265],shankL:[2,-.17],footL:[3,9],toeL:[3,9]}
// How far the palm has turned about the forearm, from facing the way the elbow bends. Runs from -270 to 90 degrees, past any wrist.
export function wristTurn(fore,hand,s){
 const palm=V(0,0,1).applyQuaternion(hand).applyQuaternion(fore.clone().invert()),a=Math.atan2(palm.x*(s?-1:1),palm.z)
 return a>Math.PI/2?a-2*Math.PI:a
}
export function toyFigure(parent,parts,material){
 const group=new T.Group();group.visible=false;parent.add(group)
 const made={}
 function geometry(name,mirror){
  const key=name+mirror;if(made[key])return made[key]
  const d=parts[name],v=d.v.slice(),n=d.n.slice(),f=d.f.slice(),[line,ring]=GUIDE[name]??[0,9]
  if(mirror){for(let i=0;i<v.length;i+=3){v[i]*=-1;n[i]*=-1}for(let i=0;i<f.length;i+=3){const t=f[i];f[i]=f[i+1];f[i+1]=t}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(v,3));g.setAttribute('normal',new T.BufferAttribute(n,3));g.setIndex(new T.BufferAttribute(f,1))
  g.setAttribute('shade',new T.BufferAttribute(d.a,1))
  g.setAttribute('guide',new T.BufferAttribute(Float32Array.from({length:v.length/3*2},(_,i)=>i%2?ring:line+(line===4&&mirror?1:0)),2))
  return made[key]=g
 }
 // Longer or shorter bones stretch only the middle of a part; its ends keep their shape round the joints.
 function fitted(name,mirror,add,a,b){
  const g=geometry(name,mirror).clone(),p=g.attributes.position=geometry(name,mirror).attributes.position.clone()
  for(let i=0;i<p.count;i++){const y=p.getY(i);p.setY(i,y+add*clamp((y-a)/(b-a),0,1)*-1)}
  return g
 }
 // The hand is one mesh in four finger poses; between two of them every point goes straight.
 function bend(g,mirror,since){
  const [from,to,t]=fingers(since),a=geometry(from+'L',mirror).attributes,b=geometry(to+'L',mirror).attributes
  for(const k of ['position','normal']){
   const x=a[k].array,y=b[k].array,out=g.attributes[k].array
   for(let i=0;i<out.length;i++)out[i]=x[i]+(y[i]-x[i])*t
   g.attributes[k].needsUpdate=true
  }
 }
 let paint,shown,lines
 function load(body,right,frames,axes){
  for(const m of [...group.children]){if(m.userData.own)m.geometry.dispose();group.remove(m)}
  const mesh=(g,own=false)=>{const m=new T.Mesh(g,material);m.castShadow=m.receiveShadow=true;m.userData.own=own;group.add(m);return m}
  const mean=f=>frames.reduce((s,x)=>s+f(x),0)/frames.length,span=(a,b)=>mean(f=>f.points[a].distanceTo(f.points[b]))
  const S=span(11,12)/2,H=span(23,24)/2,wide=clamp(Math.sqrt(body.mass/body.height)/REST.bulk,.88,1.14),tall=body.height/REST.tall
  const chest=mesh(geometry('chest')),belly=mesh(geometry('belly')),core=mesh(geometry('core')),pelvis=mesh(geometry('pelvis')),head=mesh(geometry('head')),neck=mesh(geometry('neck'))
  chest.scale.set(clamp(S/REST.shoulder,.85,1.25),1,wide);pelvis.scale.set(clamp(H/REST.hip,.75,1.2),1,wide)
  const cw=(chest.scale.x+pelvis.scale.x)/2
  head.scale.set(clamp(body.head/REST.head,.92,1.06),tall,tall)
  const plain=(g,shade)=>{const n=g.attributes.position.count;g.setAttribute('shade',new T.BufferAttribute(new Float32Array(n).fill(shade),1));g.setAttribute('guide',new T.BufferAttribute(new Float32Array(n*2),2));return g}
  const pegShape=plain(new T.CapsuleGeometry(.051,.1,8,28).translate(0,.05,0),.6)
  const ballShape=plain(new T.SphereGeometry(.054,32,20),.8)
  const sides=[0,1].map(s=>{
   const m=s===1,x=m?-1:1,U=span(11+s,13+s),F=span(13+s,15+s),L=span(23+s,25+s),K=span(25+s,27+s)
   const glove=s!==(right?1:0),limb=[wide,1,wide],o={glove,
    delt:mesh(geometry('deltL',m)),upper:mesh(fitted('upperL',m,U-REST.upper,-.17,-REST.upper+.09),true),elbow:mesh(geometry('elbowL',m)),fore:mesh(fitted('foreL',m,F-REST.fore,-.09,-REST.fore+.05),true),wrist:mesh(geometry('wristL',m)),
    hip:mesh(geometry('hipL',m)),thigh:mesh(fitted('thighL',m,L-REST.thigh,-.21,-REST.thigh+.1),true),knee:mesh(geometry('kneeL',m)),shank:mesh(fitted('shankL',m,K-REST.shank,-.1,-REST.shank+.08),true),ankle:mesh(geometry('ankleL',m)),foot:mesh(geometry('footL',m)),toe:mesh(geometry('toeL',m)),
    hand:glove?mesh(geometry('gloveL',m)):mesh(geometry('handL',m).clone(),true)}
   if(!glove){for(const k of ['position','normal'])o.hand.geometry.attributes[k]=o.hand.geometry.attributes[k].clone();o.hand.frustumCulled=false}
   for(const k of ['elbow','wrist','knee','ankle'])o[k].scale.setScalar(wide)
   for(const k of ['delt','hip'])o[k].scale.set(...limb)
   for(const k of ['upper','fore','thigh','shank'])o[k].scale.set(...limb)
   const sole=s?body.soleR:body.soleL
   for(const k of ['foot','toe'])o[k].scale.set(1.06*wide,sole/REST.sole,clamp(body.shoe+.07,.27,.33)/REST.foot)
   const dir=V(x*Math.sin(.6),-Math.cos(.6)),leg=V(x*.06,-1).normalize(),own=d=>{const y=d.clone().negate(),z=V(0,0,1).addScaledVector(y,-y.z).normalize();return basis(y.clone().cross(z),y,z)}
   o.peg=mesh(pegShape);o.ball=mesh(ballShape);return {o,s,m,dir,leg,arm0:own(dir),leg0:own(leg)}
  })
  shown={chest,belly,core,pelvis,head,neck,sides:sides.map(x=>x.o)}
  lines=new Map(frames.map((f,i)=>[f.points,axes?.[i]]));const UP=V(0,1,0)
  const set=(m,p,q)=>{m.position.copy(p);m.quaternion.copy(q)}
  const stand=(top,end,line)=>{const y=top.clone().sub(end).normalize(),x=line.clone().addScaledVector(y,-line.dot(y)).normalize();return basis(x,y,x.clone().cross(y))}
  const mid=(a,b,t=.5)=>a.clone().slerp(b,t)
  paint=(p,q,since)=>{
   const sh=p[11].clone().lerp(p[12],.5),low=p[23].clone().lerp(p[24],.5),line=lines.get(p)
   const at=(o,turn,x,y,z)=>V(x,y,z).applyQuaternion(turn).add(o)
   const c=at(sh,q.chest,0,body.collar[1]-.022,body.collar[2]*.5-.0095)
   set(chest,c,q.chest);set(pelvis,low,q.pelvis)
   const a=at(low,q.pelvis,0,.09,0),b=at(c,q.chest,0,-.19,0),long=a.distanceTo(b)/.274,lean=(m,t,turn)=>{
    // on a curve that leaves the pelvis and enters the chest square
    const ta=V(0,1).applyQuaternion(q.pelvis).multiplyScalar(.274*long),tb=V(0,1).applyQuaternion(q.chest).multiplyScalar(.274*long),t2=t*t,t3=t2*t
    m.position.copy(a).multiplyScalar(2*t3-3*t2+1).addScaledVector(ta,t3-2*t2+t).addScaledVector(b,3*t2-2*t3).addScaledVector(tb,t3-t2)
    m.quaternion.copy(mid(q.pelvis,q.chest,turn));m.scale.set(cw,clamp(long,.75,1.35),wide)
   }
   lean(belly,.655,.84);lean(core,.09,.3)
   {const up=belly.position.clone().sub(core.position).normalize();core.quaternion.premultiply(Q().slerp(between(UP.clone().applyQuaternion(core.quaternion),up),.85));belly.quaternion.premultiply(Q().slerp(between(UP.clone().applyQuaternion(belly.quaternion),up),.3))}
   const ears=p[7].clone().lerp(p[8],.5);set(head,ears,q.head)
   const n0=at(c,q.chest,0,.04,-.012),n1=at(ears,q.head,0,-.055,-.014),d=n1.clone().sub(n0),turn=mid(q.chest,q.head)
   set(neck,n0,turn.clone().premultiply(between(UP.clone().applyQuaternion(turn),d.clone().normalize())));neck.scale.set(1,d.length()/.117,1)
   for(const {o,s,m,dir,leg,arm0,leg0} of sides){
    const P=j=>p[j+s],e=line?.[s]??V(1),k=line?.[2+s]??V(1)
    const upper=stand(P(11),P(13),e),fore=stand(P(13),P(15),e),thigh=stand(P(23),P(25),k),shank=stand(P(25),P(27),k)
    const swing=(base,from,rest,to)=>between(from.clone().applyQuaternion(base),to).multiply(base).multiply(rest)
    set(o.delt,P(11),swing(q.chest,dir,arm0,P(13).clone().sub(P(11)).normalize()));set(o.upper,P(11),upper)
    set(o.ball,at(c,q.chest,(s?-1:1)*(REST.shoulder-.058)*chest.scale.x,-.006,-.002),q.chest);const from=at(c,q.chest,(s?-1:1)*.05,0,-.004);set(o.peg,from,between(UP,P(11).clone().sub(from).normalize()));o.peg.scale.set(1,1,1);o.peg.scale.y=from.distanceTo(P(11))/.1
    set(o.elbow,P(13),mid(upper,fore));set(o.fore,P(13),fore)
    const hand=s?q.handR:q.handL
    material.userData.twist.value.setComponent(s,wristTurn(fore,hand,s));set(o.wrist,P(15),fore);set(o.hand,P(15),hand)
    if(!o.glove)bend(o.hand.geometry,m,since)
    set(o.hip,P(23),swing(q.pelvis,leg,leg0,P(25).clone().sub(P(23)).normalize()));set(o.thigh,P(23),thigh)
    set(o.knee,P(25),mid(thigh,shank));set(o.shank,P(25),shank);set(o.ankle,P(27),shank)
    const foot=s?q.footR:q.footL;set(o.foot,P(27),foot);set(o.toe,P(27),foot)
   }
  }
 }
 // Give in-between points the elbow and knee lines between those of two recorded frames.
 const blend=(points,a,b,t)=>{const x=lines?.get(a),y=lines?.get(b);lines?.set(points,x&&y?x.map((v,i)=>v.clone().lerp(y[i],t).normalize()):x)}
 return {group,load,blend,get parts(){return shown},guides(on){material.userData.guides.value=Number(on)},update:(p,q,since=Infinity)=>paint(p,q,since)}
}
