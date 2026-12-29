// Seven standard views, as in 3D modelling tools, each flat or through a real lens. "Front" faces the pitcher from home plate, whichever hand
// they throw with; for an imported clip it is the direction the phone filmed from.
import * as T from './three.js'
import {FOCAL} from './lens.js?v=20261229f'
const Q=Math.PI/2
export const views=[
 {id:'iso',name:'立體',turn:[Math.atan(Math.SQRT1_2),Q/2]},
 {id:'top',name:'上',turn:[Q,null]},
 {id:'front',name:'前',turn:[0,0]},
 {id:'right',name:'右',turn:[0,Q]},
 {id:'left',name:'左',turn:[0,-Q]},
 {id:'back',name:'後',turn:[0,2*Q]},
 {id:'bottom',name:'下',turn:[-Q,null]}
]
const notes={
 pitch:{iso:'右前方斜上方，看立體感',top:'從正上方往下看，右邊是本壘',front:'捕手方向，正對投手',right:'三壘側，正側面',left:'一壘側，正側面',back:'二壘方向，投手背後',bottom:'從正下方往上看，地面已隱藏'},
 clip:{iso:'斜上方，看立體感',top:'從正上方往下看',front:'手機拍攝的方向',right:'由拍攝方向轉到人的右側',left:'由拍攝方向轉到人的左側',back:'拍攝方向的背面',bottom:'從正下方往上看，地面已隱藏'}
}
// Body rotation [x, y] for a view. Pitches run along +x, clips face the camera.
export function rotation(id,kind){
 const [tilt,yaw]=views.find(v=>v.id===id).turn
 return [tilt,yaw===null?0:yaw+(kind==='pitch'?-Q:0)]
}
// What the camera follows and must hold. It travels with the pitcher along the ground at one size and one height, so
// the figure is large but the stride still shows against the mound. The path is averaged over time both ways (all
// frames are known), so it has no lag and no shake.
const GLIDE=.12 // seconds
export function subject(frames,low){
 const people=frames.map(({points,time=0})=>{
  if(!points)return null
  const spheres=[],box=new T.Box3()
  points.forEach((p,i)=>{
   if(!p)return
   const r=i<11?.2:i<23?.15:.09
   spheres.push([p,r])
   box.expandByPoint(p.clone().addScalar(r)).expandByPoint(p.clone().addScalar(-r))
  })
  return {time,spheres,box,middle:box.getCenter(new T.Vector3())}
 })
 const seen=people.filter(Boolean),whole=seen.reduce((b,p)=>b.union(p.box),new T.Box3())
 if(low!==undefined)whole.expandByPoint(new T.Vector3(whole.min.x,low,whole.min.z))
 seen.forEach((p,i)=>p.span=((seen[i+1]??p).time-(seen[i-1]??p).time)||1)
 const y=(whole.min.y+whole.max.y)/2
 const track=frames.map(({time=0})=>{
  const at=new T.Vector3()
  let sum=0
  for(const p of seen){
   // Frames are not evenly spaced: weight each by the time it covers.
   const w=Math.exp(-(((p.time-time)/GLIDE)**2)/2)*p.span
   at.addScaledVector(p.middle,w)
   sum+=w
  }
  at.divideScalar(sum)
  at.y=y
  return at
 })
 people.forEach((p,i)=>{if(p&&low!==undefined)p.spheres.push([new T.Vector3(track[i].x,low,track[i].z),0])})
 return {spheres:people.flatMap((p,i)=>p?p.spheres.map(([v,r])=>[v.clone().sub(track[i]),r]):[]),track}
}
// A small house, drawn from each side.
const icon={
 iso:'M3 10 8 4l9 3-5 6zM3 10v7l9 4v-8M12 13l5-6 4 5v6l-9 3M15 19v-4l3-1v4',
 top:'M4 5h16v14H4zM12 5v14M2 15h4v4H2z',
 front:'M4 21V10l8-7 8 7v11zM9 21v-7h6v7',
 right:'M3 9h18v12H3zM5 4h14l2 5H3zM14 13h4v4h-4z',
 left:'M3 9h18v12H3zM5 4h14l2 5H3zM6 13h4v8H6z',
 back:'M4 21V10l8-7 8 7v11z',
 bottom:'M4 5h16v14H4zM2 15h4v4H2'
}
// Two choices: the direction, and flat or through a lens. turn(angle, focal) gets no angle when only the lens or the
// subject changed; focal is 0 for flat.
export function createViews(nav,note,lenses,turn){
 let kind='clip',current,focal=0
 const make=(parent,id,html,click)=>{
  const b=document.createElement('button')
  b.id=id
  b.innerHTML=html
  b.onclick=click
  parent.append(b)
  return b
 }
 const buttons=views.map(({id,name})=>make(nav,'view-'+id,'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon[id]+'"/></svg><span>'+name+'</span>',()=>show(id)))
 const lens=make(lenses,'lens','<span>等角</span><span>透視</span>',()=>{focal=focal?0:FOCAL;press();turn(null,focal)})
 const press=()=>{
  lens.setAttribute('aria-label',focal?'透視，'+FOCAL+'mm 鏡頭，近的大、遠的小。按一下換成等角':'等角，沒有遠近變形。按一下換成透視')
  ;[...lens.children].forEach((e,i)=>e.classList.toggle('now',i===Number(!!focal)))
 }
 press()
 function mark(id){
  current=id
  buttons.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(views[i].id===id))
   b.setAttribute('aria-label',views[i].name+'視角，'+notes[kind][views[i].id])
  })
  note.textContent=id?views.find(v=>v.id===id).name+'：'+notes[kind][id]:'自訂角度'
 }
 function show(id){
  mark(id)
  turn(rotation(id,kind),focal)
 }
 return {
  show,
  // Dragging leaves the standard views.
  free:()=>{if(current!==null)mark(null)},
  // Keep the chosen angle from pitch to pitch; start afresh when the kind of replay changes.
  use(next){
   if(next!==kind||current===undefined){kind=next;show(next==='pitch'?'right':'front')}
   else if(current)show(current)
   else turn(null,focal)
  }
 }
}
