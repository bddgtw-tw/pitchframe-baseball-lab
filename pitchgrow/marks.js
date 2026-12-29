// The angles that matter at a key moment, drawn on the body part they belong to, at most two at a time. The arc always
// spans the number beside it: the recorded limb is one side, the other side is laid off from it by the published angle.
import * as T from './three.js'
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),RAD=Math.PI/180
const turn=(v,axis,deg)=>v.clone().applyAxisAngle(axis,deg*RAD)
// Bones that a label must not cover, with half their width in metres.
const BONES=[[11,12,.12],[23,24,.13],[11,23,.13],[12,24,.13],[11,13,.06],[13,15,.05],[15,19,.06],[12,14,.06],[14,16,.05],[16,20,.06],[23,25,.09],[25,27,.07],[27,31,.06],[24,26,.09],[26,28,.07],[28,32,.06],[0,7,.1],[0,8,.1]]
function sector(at,from,axis,deg,r,rods){
 const steps=Math.max(4,Math.ceil(Math.abs(deg)/6)),p=i=>turn(from,axis,deg*i/steps).multiplyScalar(r).add(at)
 for(let i=0;i<steps;i++)rods.push([p(i),p(i+1)])
 return turn(from,axis,deg/2).multiplyScalar(r).add(at)
}
// frames[events[step]] with this pitch's numbers -> what to draw.
export function measure(step,frames,pitch){
 const right=pitch.hand==='右',m=pitch.metrics,frame=frames[pitch.events[step]],p=frame.points
 const hip=p[right?23:24],knee=p[right?25:26],foot=p[right?27:28],out=[]
 const add=(text,rods,spot)=>out.push({text,rods,spot})
 if(step===0){ // how high the front thigh is lifted, from straight down; worked out from the joints
  const thigh=knee.clone().sub(hip).normalize(),down=V(0,-1,0),axis=down.clone().cross(thigh).normalize(),deg=down.angleTo(thigh)/RAD
  const rods=[[hip,hip.clone().addScaledVector(down,.42)],[hip,hip.clone().addScaledVector(thigh,.42)]]
  add('抬腿 '+Math.round(deg)+'°',rods,sector(hip,down,axis,deg,.26,rods))
 }else if(step===1){
  const y=foot.y-.06,a=V(foot.x-m.stride*pitch.cm/1e4,y,foot.z),b=V(foot.x,y,foot.z),tick=V(0,.09,0)
  add('步幅 '+Math.round(m.stride)+'% 身高',[[a,b],[a.clone().sub(tick),a.clone().add(tick)],[b.clone().sub(tick),b.clone().add(tick)]],a.clone().lerp(b,.5))
  // Hips against shoulders, seen from above: both lines level, through the middle of the trunk.
  const flat=q=>V(1,0,0).applyQuaternion(q).setY(0).normalize(),pelvis=flat(frame.facing.pelvis),chest=flat(frame.facing.chest)
  const way=Math.sign(pelvis.clone().cross(chest).y)||1,axis=V(0,1,0),at=p[11].clone().lerp(p[12],.5).lerp(p[23].clone().lerp(p[24],.5),1)
  const side=right?-1:1,front=pelvis.clone().multiplyScalar(side),rods=[],ribs=turn(front,axis,way*m.sep)
  for(const v of [pelvis,ribs])rods.push([at.clone().addScaledVector(v,-.36),at.clone().addScaledVector(v,.36)])
  const high=p[11].clone().lerp(p[12],.5) // the shoulder line once more where the shoulders are, for views from the side
  rods.push([high.clone().addScaledVector(ribs,-.3),high.clone().addScaledVector(ribs,.3)])
  add('髖肩分離 '+Math.round(m.sep)+'°',rods,sector(at,front,axis,way*m.sep,.32,rods))
 }else if(step===2){
  const shoulder=p[right?12:11],elbow=p[right?14:13],wrist=p[right?16:15],axis=elbow.clone().sub(shoulder).normalize()
  const level=v=>v.addScaledVector(axis,-v.dot(axis)).normalize(),arm=level(wrist.clone().sub(elbow)),up=level(V(0,1,0).applyQuaternion(frame.facing.chest))
  // Laid back is counted from the forearm pointing ahead, over the top.
  const ahead=level(V(0,0,1).applyQuaternion(frame.facing.chest)),way=Math.sign(ahead.clone().cross(up).dot(axis))||1,start=turn(arm,axis,-way*m.layback)
  const rods=[[elbow,elbow.clone().addScaledVector(start,.3)],[elbow,elbow.clone().addScaledVector(arm,.3)]]
  add('手臂後仰 '+Math.round(m.layback)+'°',rods,sector(elbow,start,axis,way*m.layback,.2,rods))
 }else if(step===3){
  const root=p[23].clone().lerp(p[24],.5),lean=p[11].clone().lerp(p[12],.5).sub(root).setZ(0).normalize(),up=V(0,1,0)
  const rods=[[root,root.clone().addScaledVector(up,.62)],[root,root.clone().addScaledVector(lean,.62)]]
  add('軀幹前傾 '+Math.round(m.trunk)+'°',rods,sector(root,up,V(0,0,-1),m.trunk,.45,rods))
  // The thigh now, and where it stood against the same shin when the foot landed.
  const shin=foot.clone().sub(knee).normalize(),thigh=hip.clone().sub(knee).normalize(),axis=thigh.clone().cross(shin).normalize(),then=turn(thigh,axis,m.knee)
  const more=[[knee,knee.clone().addScaledVector(thigh,.4)],[knee,knee.clone().addScaledVector(then,.4)]]
  add((m.knee<0?'前膝再彎 ':'前膝伸直 ')+Math.abs(Math.round(m.knee))+'°',more,sector(knee,then,axis,-m.knee,.33,more))
 }
 return out
}
export function createMarks(parent,stage){
 const group=new T.Group(),line=new T.InstancedMesh(new T.CylinderGeometry(.007,.007,1,6),new T.MeshBasicMaterial({color:0xffe066,depthTest:false,transparent:true,toneMapped:false}),160)
 parent.add(group)
 line.renderOrder=7 // over the body
 line.frustumCulled=false
 line.visible=false
 group.add(line)
 const board=document.createElementNS('http://www.w3.org/2000/svg','svg')
 board.id='marks'
 stage.append(board)
 const labels=[0,1].map(()=>{
  const text=document.createElement('span'),lead=document.createElementNS('http://www.w3.org/2000/svg','path')
  text.className='mark'
  text.hidden=true
  stage.append(text)
  board.append(lead)
  return {text,lead,spot:V()}
 })
 let points
 const at=new T.Matrix4(),q=new T.Quaternion(),Y=V(0,1,0)
 return {
  group,
  // step: 0 to 3, one of the measured moments; anything else clears.
  show(step,frames,pitch){
   const list=step>=0&&step<4?measure(step,frames,pitch):[],rods=list.flatMap(a=>a.rods)
   points=list.length&&frames[pitch.events[step]].points
   line.visible=!!rods.length
   line.count=rods.length
   rods.forEach(([a,b],i)=>{
    const d=b.clone().sub(a),long=Math.max(1e-6,d.length())
    line.setMatrixAt(i,at.compose(a.clone().lerp(b,.5),q.setFromUnitVectors(Y,d.divideScalar(long)),V(1,long,1)))
   })
   line.instanceMatrix.needsUpdate=true
   labels.forEach((l,i)=>{
    l.text.hidden=!list[i]
    if(!list[i])return l.lead.setAttribute('d','')
    l.text.textContent=list[i].text
    l.spot.copy(list[i].spot)
   })
  },
  // Put each label on free ground near its arc, never over the body, and tie it to the arc with a thin line.
  place(camera,w,h,taken){
   if(!line.visible||!group.visible)return
   const flat=v=>{const p=v.clone().applyMatrix4(parent.matrixWorld).project(camera);return [(p.x+1)/2*w,(1-p.y)/2*h]}
   const [ax,ay]=flat(points[23]),[bx,by]=flat(points[25]),metre=Math.max(60,Math.hypot(ax-bx,ay-by)/points[23].distanceTo(points[25]),h/2.6)
   const blobs=BONES.flatMap(([a,b,r])=>{const s=flat(points[a]),e=flat(points[b]);return [0,.25,.5,.75,1].map(t=>[s[0]+(e[0]-s[0])*t,s[1]+(e[1]-s[1])*t,r*metre])})
   const boxes=[...taken]
   for(const l of labels){
    if(l.text.hidden)continue
    const [x,y]=flat(l.spot),lw=l.text.offsetWidth/2+3,lh=l.text.offsetHeight/2+3
    let best,least=Infinity
    for(let far=24;far<=260;far+=16)for(let k=0;k<16;k++){
     const cx=Math.min(w-lw-4,Math.max(lw+4,x+Math.cos(k*Math.PI/8)*(far+lw*.6))),cy=Math.min(h-lh-4,Math.max(lh+4,y+Math.sin(k*Math.PI/8)*far))
     let cost=Math.hypot(cx-x,cy-y)
     for(const [px,py,r] of blobs){const d=Math.hypot(Math.max(0,Math.abs(px-cx)-lw),Math.max(0,Math.abs(py-cy)-lh));if(d<r)cost+=60+(r-d)*6}
     for(const [l0,t0,r0,b0] of boxes)if(cx+lw>l0&&cx-lw<r0&&cy+lh>t0&&cy-lh<b0)cost+=2000
     if(cost<least){least=cost;best=[cx,cy]}
    }
    const [cx,cy]=best
    boxes.push([cx-lw,cy-lh,cx+lw,cy+lh])
    l.text.style.transform='translate('+cx.toFixed(1)+'px,'+cy.toFixed(1)+'px) translate(-50%,-50%)'
    const ex=Math.max(cx-lw+3,Math.min(cx+lw-3,x)),ey=Math.max(cy-lh+3,Math.min(cy+lh-3,y))
    l.lead.setAttribute('d','M'+x.toFixed(1)+' '+y.toFixed(1)+'L'+ex.toFixed(1)+' '+ey.toFixed(1))
   }
  }
 }
}
