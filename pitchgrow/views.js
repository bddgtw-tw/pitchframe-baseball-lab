// Seven standard views, as in 3D modelling tools. "Front" faces the pitcher from home plate, whichever hand
// they throw with; for an imported clip it is the direction the phone filmed from.
import * as T from './three.js'
const Q=Math.PI/2
export const views=[
 {id:'iso',name:'等角',turn:[Math.atan(Math.SQRT1_2),Q/2]},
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
// Everything the camera must hold: every joint of every frame with room for the flesh around it, plus fixed corners.
export function subject(frames,corners=[]){
 const spheres=corners.map(p=>[p,0]),box=new T.Box3().setFromPoints(corners)
 for(const {points} of frames)points?.forEach((p,i)=>{
  if(!p)return
  const r=i<11?.2:i<23?.15:.09
  spheres.push([p,r])
  box.expandByPoint(p.clone().addScalar(r)).expandByPoint(p.clone().addScalar(-r))
 })
 return {spheres,centre:box.getCenter(new T.Vector3())}
}
// Half width and half height needed around the centre, seen at a body rotation.
export function reach({spheres,centre},x,y){
 const turn=new T.Euler(x,y,0),v=new T.Vector3(),out=[0,0]
 for(const [p,r] of spheres){
  v.copy(p).sub(centre).applyEuler(turn)
  out[0]=Math.max(out[0],Math.abs(v.x)+r)
  out[1]=Math.max(out[1],Math.abs(v.y)+r)
 }
 return out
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
export function createViews(nav,note,turn){
 let kind='clip',current
 const buttons=views.map(({id,name})=>{
  const b=document.createElement('button')
  b.id='view-'+id
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon[id]+'"/></svg><span>'+name+'</span>'
  b.onclick=()=>show(id)
  nav.append(b)
  return b
 })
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
  turn(...rotation(id,kind))
 }
 return {
  show,
  // Dragging leaves the standard views.
  free:()=>{if(current!==null)mark(null)},
  // Keep the chosen angle from pitch to pitch; start afresh when the kind of replay changes.
  use(next){
   if(next!==kind||current===undefined){kind=next;show(next==='pitch'?'right':'front')}
   else if(current)show(current)
  }
 }
}
