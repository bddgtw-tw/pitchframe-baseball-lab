import * as T from './three.js'
import {shape,oval,sculpt,align} from './avatar.js?v=20261229g'
// Body for the motion-capture demos. Joints sit on Driveline's joint centres and every rigid part takes its
// measured facing, so nothing about the pose is guessed. Joint widths come from the pitcher's own markers.
// Muscle girth is not measured: it follows body mass and height.
const white=0xe2ebf8,dark=0x475775
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const clamp=T.MathUtils.clamp
export const BALL=.0366 // regulation radius, metres
// Ball centre in the throwing hand's frame, from the wrist: past the knuckles, on the palm side.
export const GRIP=V(0,.125,.047)

function finger(parent,x,lengths,bends,r,spread=0){
 let node=new T.Group()
 node.position.set(x,.083,.002)
 node.rotation.z=spread
 parent.add(node)
 lengths.forEach((length,i)=>{
  node.rotation.x+=bends[i]
  const bone=shape(node,new T.CapsuleGeometry(r,length,4,10),white)
  bone.position.y=length/2
  const next=new T.Group()
  next.position.y=length
  node.add(next)
  node=next
 })
}
// x runs to the thumb on the right hand and away from it on the left; z is the palm side on both.
function hand(right,grip){
 const g=new T.Group(),s=right?1:-1
 oval(g,white,0,.05,0,.042,.052,.018)
 const curl=[[.2,.55,.55],[.2,.55,.55],[.85,1.15,.7],[1,1.2,.7]]
 const rest=[[.12,.2,.15],[.15,.25,.2],[.2,.3,.2],[.25,.35,.25]]
 const size=[[.036,.024,.018],[.04,.027,.018],[.037,.025,.018],[.029,.019,.016]]
 const at=grip?[.017,-.01,-.029,-.042]:[.03,.01,-.011,-.031]
 size.forEach((l,i)=>finger(g,s*at[i],l,(grip?curl:rest)[i],i===3?.0075:.0088))
 const thumb=new T.Group()
 thumb.position.set(s*.032,.03,.008)
 thumb.rotation.set(grip?.75:.25,0,grip?-s*.12:-s*.6)
 g.add(thumb)
 const a=shape(thumb,new T.CapsuleGeometry(.0115,.036,4,10),white);a.position.y=.02
 const b=shape(thumb,new T.CapsuleGeometry(.01,.026,4,10),white);b.position.set(0,.054,.003);b.rotation.x=.25
 return g
}
function foot(length,sole){
 const g=new T.Group(),l=length/2
 oval(g,white,0,-sole*.45,-.012,.037,sole*.55,.05)
 const upper=oval(g,white,0,-sole+.04,l-.075,.045,.034,l*.97)
 upper.rotation.x=.05
 const instep=oval(g,white,0,-sole*.5,.05,.036,.034,.085)
 instep.rotation.x=.42
 const plate=shape(g,new T.CapsuleGeometry(.041,length-.082,6,20),dark)
 plate.rotation.x=Math.PI/2
 plate.scale.z=.22
 plate.position.set(0,-sole+.0075,l-.075)
 return g
}
function head(body){
 const g=new T.Group()
 const tall=body.height*.13
 // The headband markers ride about 40% down from the crown.
 const skull=sculpt(g,white,[[-.6,0],[-.575,.16],[-.48,.265],[-.3,.365],[-.05,.425],[.13,.43],[.28,.365],[.37,.21],[.4,0]].map(([y,r])=>[y*tall,r*tall]),1)
 const p=skull.geometry.attributes.position
 for(let i=0;i<p.count;i++){
  const y=p.getY(i)/tall,z=p.getZ(i)
  const jaw=clamp((-y-.05)/.5,0,1)
  p.setX(i,p.getX(i)*(body.head+.022)/(.86*tall))
  p.setZ(i,z*(1.02-.18*jaw)+jaw*.036)
 }
 skull.geometry.computeVertexNormals()
 return g
}

function build(group,body,right){
 const bulk=Math.sqrt(body.mass/body.height/46)
 const updates=[]
 const add=o=>{group.add(o);return o}
 const limb=(a,b,rows,depth=1)=>{
  const m=sculpt(group,white,rows,depth)
  updates.push(p=>align(m,p[a],p[b]))
 }
 const ball=(i,r)=>{
  const m=oval(group,white,0,0,0,r,r,r)
  updates.push(p=>m.position.copy(p[i]))
 }
 const skull=add(head(body)),chest=add(new T.Group()),pelvis=add(new T.Group())
 const wide=.158*bulk,deep=clamp(body.chest/2,.1,.15)
 // Chest hangs from the shoulder line; y=0 is level with the shoulder joints.
 sculpt(chest,white,[[-.31,0],[-.3,.76],[-.24,.88],[-.13,1],[-.04,1.02],[.02,.86],[.055,.52],[.08,.3],[.085,0]].map(([y,r])=>[y,r*wide]),deep/wide)
 const waist=sculpt(group,dark,[[-.5,0],[-.49,.113],[-.2,.114],[.1,.112],[.49,.108],[.5,0]].map(([y,r])=>[y,r*bulk]),.76)
 const neck=shape(group,new T.CylinderGeometry(.053*Math.sqrt(bulk),.062*Math.sqrt(bulk),1,20),dark)
 const hips=[]
 const basin=sculpt(pelvis,white,[[-.105,0],[-.095,.5],[-.05,.88],[.01,1],[.06,.96],[.1,.8],[.108,0]].map(([y,r])=>[y,r]),1)
 updates.push(p=>{
  const half=clamp(p[23].distanceTo(p[24])/2+.052*bulk,.15,.215)
  basin.scale.set(half,1,.118*bulk)
 })
 const arm=.047*bulk,fore=.043*bulk,thigh=.083*bulk,calf=.057*bulk
 const elbow=clamp(body.elbow/2,.03,.041),wrist=clamp(body.wrist/2,.026,.033),knee=clamp(body.knee/2,.045,.06),ankle=clamp(body.ankle/2,.037,.046)
 for(const s of [0,1]){
  ball(11+s,.06*bulk)
  limb(11+s,13+s,[[-.5,0],[-.49,arm],[-.25,arm*1.1],[.05,arm*1.02],[.35,elbow*.98],[.49,elbow*.95],[.5,0]])
  ball(13+s,elbow)
  limb(13+s,15+s,[[-.5,0],[-.49,elbow*.93],[-.27,fore],[0,fore*.9],[.38,wrist*.88],[.49,wrist*.85],[.5,0]])
  ball(15+s,wrist*.88)
  ball(23+s,thigh*.98)
  limb(23+s,25+s,[[-.5,0],[-.49,thigh*.96],[-.25,thigh],[.08,thigh*.86],[.38,knee*.98],[.49,knee*.95],[.5,0]])
  ball(25+s,knee)
  limb(25+s,27+s,[[-.5,0],[-.49,knee*.92],[-.24,calf*1.03],[.05,calf*.85],[.38,ankle*.84],[.49,ankle*.85],[.5,0]])
  ball(27+s,ankle*.9)
 }
 const throwing=right?1:0
 const hands=[0,1].map(s=>add(hand(!!s,false)))
 const gripping=add(hand(right,true))
 const feet=[body.soleL,body.soleR].map(sole=>add(foot(clamp(body.shoe+.07,.27,.33),sole)))
 const collar=V(...body.collar)
 return (p,q,released)=>{
  const shoulders=p[11].clone().lerp(p[12],.5),low=p[23].clone().lerp(p[24],.5)
  chest.position.copy(shoulders);chest.quaternion.copy(q.chest)
  pelvis.position.copy(low);pelvis.quaternion.copy(q.pelvis)
  const a=V(0,.06).applyQuaternion(q.pelvis).add(low),b=V(0,-.26).applyQuaternion(q.chest).add(shoulders)
  const line=b.clone().sub(a)
  waist.position.copy(a).lerp(b,.5)
  waist.quaternion.copy(q.pelvis).slerp(q.chest,.5)
  waist.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(V(0,1).applyQuaternion(waist.quaternion),line.clone().normalize()))
  waist.scale.y=line.length()+.03
  const ears=p[7].clone().lerp(p[8],.5)
  skull.position.copy(ears);skull.quaternion.copy(q.head)
  const base=collar.clone().applyQuaternion(q.chest).add(shoulders).add(V(0,-.05).applyQuaternion(q.chest))
  align(neck,base,V(0,-.085,-.012).applyQuaternion(q.head).add(ears))
  for(const update of updates)update(p)
  for(const s of [0,1]){
   const turn=s?q.handR:q.handL
   for(const h of s===throwing?[hands[s],gripping]:[hands[s]]){h.position.copy(p[15+s]);h.quaternion.copy(turn)}
   feet[s].position.copy(p[27+s]);feet[s].quaternion.copy(s?q.footR:q.footL)
  }
  gripping.visible=!released
  hands[throwing].visible=released
 }
}

export function measuredFigure(parent){
 const group=new T.Group()
 group.visible=false
 parent.add(group)
 let paint
 return {
  group,
  load(body,right){
   group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   group.clear()
   paint=build(group,body,right)
  },
  update:(points,turn,released)=>paint(points,turn,released)
 }
}
// One recorded frame: joint centres in metres and part facings.
export function readFrames({ticks,keys,xyz,parts,turn},rate=360){
 // Each row holds the change since the row before.
 const run=rows=>{let sum;return rows.map(row=>sum=sum?sum.map((v,j)=>v.map((n,k)=>n+row[j][k])):row)}
 xyz=run(xyz)
 turn=run(turn)
 return ticks.map((tick,i)=>{
  const points=[],facing={}
  keys.forEach((key,j)=>points[key]=V(...xyz[i][j]).multiplyScalar(.001))
  parts.forEach((name,j)=>facing[name]=new T.Quaternion(...turn[i][j]).normalize())
  return {points,facing,time:tick/rate}
 })
}
