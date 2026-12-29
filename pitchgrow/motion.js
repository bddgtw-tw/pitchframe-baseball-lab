// How the body travels: the centre of mass and any one joint as a path in 3D, and two small charts under the picture.
// Centre of mass and speeds come from Driveline (see scripts/obp/motion.py); joints are the measured ones.
import * as T from './three.js'
import {heightAt} from './mound.js?v=20261229s'
export const AHEAD='#c9a2ff',RISE='#4fe0d0'
const JOINT='#ff8fcf'
const names={0:'頭',11:'左肩',12:'右肩',13:'左肘',14:'右肘',15:'左腕',16:'右腕',23:'左髖',24:'右髖',25:'左膝',26:'右膝',27:'左踝',28:'右踝',31:'左腳尖',32:'右腳尖'}
const paint=(color,more)=>new T.MeshBasicMaterial({color,toneMapped:false,...more})
// A line of rods whose first part can be drawn alone.
function rope(parent,color,r,more){
 const m=new T.InstancedMesh(new T.CylinderGeometry(r,r,1,6),paint(color,more),400),at=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0)
 m.frustumCulled=false
 m.count=0
 parent.add(m)
 return {mesh:m,set(points){
  points.slice(1).forEach((b,i)=>{
   const a=points[i],d=b.clone().sub(a),long=Math.max(1e-6,d.length())
   m.setMatrixAt(i,at.compose(a.clone().lerp(b,.5),q.setFromUnitVectors(up,d.divideScalar(long)),new T.Vector3(1,long*1.08,1)))
  })
  m.instanceMatrix.needsUpdate=true
 }}
}
export function createMotion(parent,stage){
 const mass=new T.Group(),joint=new T.Group()
 parent.add(mass,joint)
 const front={depthTest:false,transparent:true}
 // Centre of mass: its path, the same path laid on the ground, and how high it is now.
 const faint=rope(mass,0xffffff,.005,{...front,opacity:.35}),done=rope(mass,0xffffff,.009,front),ground=rope(mass,AHEAD,.009),drop=rope(mass,RISE,.007,front)
 for(const [r,o] of [[faint,3],[drop,4],[done,5]])r.mesh.renderOrder=o
 const curtain=new T.Mesh(new T.BufferGeometry(),paint(AHEAD,{transparent:true,opacity:.13,side:T.DoubleSide,depthWrite:false}))
 curtain.frustumCulled=false
 const spot=new T.Group()
 // The usual sign for a centre of mass: a disc in quarters, here a ball in quarters.
 for(let i=0;i<4;i++){
  const m=new T.Mesh(new T.SphereGeometry(.042,12,16,i*Math.PI/2,Math.PI/2),paint(i%2?0x14202b:0xffffff,front))
  m.renderOrder=6
  spot.add(m)
 }
 spot.children.forEach(m=>m.rotation.x=Math.PI/2)
 mass.add(curtain,spot)
 const trace=rope(joint,JOINT,.008,front),bead=new T.Mesh(new T.SphereGeometry(.032,16,12),paint(JOINT,front))
 trace.mesh.renderOrder=5
 bead.renderOrder=6
 joint.add(bead)
 const tag=document.createElement('span'),chip=document.createElement('span')
 tag.id='tag'
 chip.id='shift'
 stage.append(tag,chip)
 let frames=null,data=null,from=0,mound,chosen=14
 function follow(){
  trace.set(frames.slice(from).map(f=>f.points[chosen]))
  tag.textContent=names[chosen]
 }
 return {
  mass,joint,
  // Looked at from close by, the body, the hand and the ball hide the paths that lie behind them.
  close(yes){for(const m of [faint,done,drop,trace])m.mesh.material.depthTest=yes},
  load(next,motion,pitch,ramp){
   frames=next
   data=motion
   mound=ramp
   from=pitch.events[0]
   chosen=pitch.hand==='右'?14:13
   follow()
   if(!data)return
   const path=data.mass.slice(from).map(p=>new T.Vector3(...p).multiplyScalar(.001)),low=path.map(p=>new T.Vector3(p.x,heightAt(mound,p.x)+.008,p.z))
   faint.set(path)
   done.set(path)
   ground.set(low)
   faint.mesh.count=path.length-1
   curtain.geometry.setFromPoints(path.slice(1).flatMap((b,i)=>[path[i],low[i],b,b,low[i],low[i+1]]))
   curtain.geometry.computeBoundingSphere()
  },
  clear(){frames=data=null;mass.visible=joint.visible=tag.hidden=chip.hidden=false;tag.hidden=chip.hidden=true},
  show(on){
   mass.visible=on.mass&&!!data
   joint.visible=on.joint&&!!frames
   tag.hidden=!joint.visible
   chip.hidden=!mass.visible
  },
  // still: standing on a key moment, the only place where numbers are shown
  update(index,still,part=0){
   if(!frames)return
   const past=Math.max(0,index-from)
   trace.mesh.count=past
   bead.position.copy(frames[index].points[chosen])
   const next=part?index+1:index
   bead.position.lerp(frames[next].points[chosen],part)
   if(!data)return
   const now=new T.Vector3(...data.mass[index]).lerp(new T.Vector3(...data.mass[next]),part).multiplyScalar(.001),start=data.mass[from]
   done.mesh.count=ground.mesh.count=past
   curtain.geometry.setDrawRange(0,past*6)
   spot.position.copy(now)
   drop.set([now,new T.Vector3(now.x,heightAt(mound,now.x)+.008,now.z)])
   drop.mesh.count=1
   chip.classList.toggle('off',!still)
   const [x,y]=[0,1].map(k=>past?Math.round((data.mass[index][k]-start[k])/10):0)
   chip.innerHTML='重心 <b style="color:'+AHEAD+'">前 '+x+'</b> <b style="color:'+RISE+'">'+(y>0?'上 ':'下 ')+Math.abs(y)+'</b> cm'
  },
  // The joint under a tap, in pixels from the picture's corner. A second tap on the same joint lets it go.
  pick(x,y,index,camera,w,h){
   if(!frames)return null
   let best=null,near=34
   for(const key in names){
    const p=frames[index].points[key].clone().applyMatrix4(parent.matrixWorld).project(camera),d=Math.hypot((p.x+1)/2*w-x,(1-p.y)/2*h-y)
    if(d<near){near=d;best=+key}
   }
   if(best===null)return null
   const same=best===chosen&&joint.visible
   chosen=best
   follow()
   return !same
  },
  place(camera,w,h){
   if(tag.hidden)return
   const p=bead.position.clone().applyMatrix4(parent.matrixWorld).project(camera)
   tag.style.transform='translate('+((p.x+1)/2*w).toFixed(1)+'px,'+((1-p.y)/2*h).toFixed(1)+'px) translate(-50%,-190%)'
  }
 }
}
// ---- charts
const NS='http://www.w3.org/2000/svg',PARTS=[['骨盆轉','#7db7ff'],['軀幹轉','#8be38f'],['肘伸直','#ffd166'],['肩內旋','#ff8a7a']] // pelvis and trunk about their long axis, elbow extension, shoulder internal rotation
const draw=(points)=>'M'+points.map(([x,y])=>x.toFixed(1)+' '+y.toFixed(1)).join('L')
// jump(frame) moves the replay.
export function createCharts(box,jump){
 let frames,data,events,on={},travel=false,width=0
 const make=(id,label)=>{
  const wrap=document.createElement('div'),svg=document.createElementNS(NS,'svg')
  wrap.id=id
  wrap.className='chart'
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label',label)
  wrap.append(svg)
  box.append(wrap)
  const go=e=>{
   const r=svg.getBoundingClientRect(),t=wrap.span[0]+(e.clientX-r.left)/r.width*(wrap.span[1]-wrap.span[0])
   let i=0
   while(i<frames.length-1&&frames[i+1].time<=t)i++
   jump(i)
  }
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);go(e)}
  svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))go(e)}
  return {wrap,svg}
 }
 const speed=make('speedchart','重心速度，往本壘與上下'),order=make('orderchart','最快轉速順序：骨盆旋轉、軀幹旋轉、手肘伸直、肩內旋，每條線各自以自己的最快速度為頂點，只比先後不比大小')
 const swap=document.createElement('button')
 swap.id='swap'
 swap.onclick=()=>{travel=!travel;render()}
 speed.wrap.append(swap)
 const H=96,TOP=22,LOW=H-6
 let play=[]
 function frame({wrap,svg},span,lines,title){
  const w=Math.max(120,wrap.clientWidth),X=t=>(t-span[0])/(span[1]-span[0])*w
  wrap.span=span
  svg.setAttribute('viewBox','0 0 '+w+' '+H)
  svg.innerHTML=events.map((e,i)=>'<path class="event" data-step="'+i+'" d="M'+X(frames[e].time).toFixed(1)+' '+TOP+'V'+LOW+'"/>').join('')
   +lines.map(l=>(l.zero!==undefined?'<path class="zero" d="M0 '+l.zero+'H'+w+'"/>':'')+'<path d="'+draw(l.points.map(([t,y])=>[X(t),y]))+'" stroke="'+l.color+'"/>'+(l.peak?'<circle cx="'+X(l.peak[0]).toFixed(1)+'" cy="'+l.peak[1].toFixed(1)+'" r="3.5" fill="'+l.color+'"/>':'')).join('')
   +'<path class="now"/>'+title
  play.push({svg,X,w})
 }
 function render(){
  play=[]
  box.hidden=!data||!(on.speed||on.order)
  speed.wrap.hidden=!on.speed
  order.wrap.hidden=!on.order
  document.body.classList.toggle('charts',!box.hidden)
  if(box.hidden)return
  swap.textContent=travel?'位移':'速度'
  swap.setAttribute('aria-label',(travel?'現在畫位移':'現在畫速度')+'，按一下切換')
  const time=i=>frames[i].time,lift=events[0],release=events[3]
  if(on.speed){
   const value=travel?[0,1].map(k=>data.mass.map(p=>(p[k]-data.mass[lift][k])/10)):[0,1].map(k=>data.pace.map(p=>p[k]/100))
   const first=Math.max(0,frames.findIndex(f=>f.time>=time(lift)-.15)),shown=value.map(v=>v.slice(first)),max=Math.max(...shown.flat()),min=Math.min(...shown.flat())
   const Y=v=>LOW-(v-min)/(max-min)*(LOW-TOP)
   frame(speed,[time(first),frames.at(-1).time],shown.map((v,k)=>({color:[AHEAD,RISE][k],zero:k?undefined:+Y(0).toFixed(1),points:v.map((n,i)=>[time(first+i),Y(n)])})),'<text x="4" y="14" class="values"></text>')
   play.at(-1).write=i=>'<tspan fill="'+AHEAD+'">前後 '+value[0][i].toFixed(travel?0:1)+'</tspan>  <tspan fill="'+RISE+'">上下 '+value[1][i].toFixed(travel?0:1)+'</tspan> '+(travel?'cm':'m/s')
  }
  if(on.order){
   // Each line reaches from zero to its own fastest moment: the order matters here, not the size.
   const a=Math.max(0,frames.findIndex(f=>f.time>=time(events[1])-.12)),b=Math.min(frames.length-1,frames.findIndex(f=>f.time>=time(release)+.06)>>>0)
   const lines=PARTS.map(([,color],k)=>{
    const v=data.spin.slice(a,b+1).map(p=>p[k]),top=Math.max(...v),i=v.indexOf(top),Y=n=>LOW-Math.max(0,n)/top*(LOW-TOP-4)
    return {color,points:v.map((n,j)=>[time(a+j),Y(n)]),peak:[time(a+i),Y(top)]}
   })
   const w=Math.max(120,order.wrap.clientWidth),step=Math.min(48,(w-6)/4)
   frame(order,[time(a),time(b)],lines,PARTS.map(([name,color],k)=>'<text x="'+(4+k*step)+'" y="14" style="fill:'+color+'">'+name+'</text>').join(''))
  }
  place(last)
 }
 let last=0
 function place(index,part=0){
  last=index
  for(const {svg,X,w,write} of play){
   const at=frames[index].time,x=X(at+part*((frames[index+1]?.time??at)-at))
   svg.querySelector('.now').setAttribute('d',x<0||x>w?'':'M'+x.toFixed(1)+' '+(TOP-4)+'V'+(LOW+4))
   const text=svg.querySelector('.values')
   if(text)text.innerHTML=write(index)
   svg.querySelectorAll('.event').forEach((e,i)=>e.classList.toggle('here',events[i]===index))
  }
 }
 new ResizeObserver(()=>{if(box.clientWidth!==width){width=box.clientWidth;if(data)render()}}).observe(box)
 return {
  load(f,d,pitch){frames=f;data=d;events=pitch.events;last=events[0];render()},
  clear(){data=null;render()},
  show(next){on=next;render()},
  place(i,part){if(data)place(i,part)}
 }
}
