// The switches for everything drawn on and under the picture. The choice is kept for the next visit.
const KEY='pitchgrow-layers'
export const LAYERS=[['body','人體',true],['guide','輔助線',true],['dots','關節',false],['links','骨架',false],['angle','角度',true],['mass','重心',true],
 ['hand','手部軌跡',true],['fly','球路',true],['joint','關節軌跡',false],['speed','速度圖',false],['order','順序圖',false],['near','手部特寫',true]]
const CLIP=['body','dots','links'] // what an imported clip has
export function createLayers(box,opener,apply){
 const on=Object.fromEntries(LAYERS.map(([id,,start])=>[id,start]))
 try{
  const kept=JSON.parse(localStorage.getItem(KEY))
  for(const id in on)if(typeof kept?.[id]==='boolean')on[id]=kept[id]
 }catch{} // storage blocked: start from the usual set
 const keys=LAYERS.map(([id,name])=>{
  const b=document.createElement('button')
  b.id='layer-'+id
  b.innerHTML='<span>'+name+'</span><i aria-hidden="true"></i>'
  b.setAttribute('role','switch')
  b.onclick=()=>set(id,!on[id])
  box.append(b)
  return b
 })
 function show(){
  keys.forEach((b,i)=>b.setAttribute('aria-checked',String(on[LAYERS[i][0]])))
  apply(on)
 }
 function set(id,value){
  on[id]=value
  if(!CLIP.some(k=>on[k]))on[id==='body'?'links':'body']=true // someone must be there to look at
  try{localStorage.setItem(KEY,JSON.stringify(on))}catch{}
  show()
 }
 opener.onclick=()=>opener.setAttribute('aria-expanded',String(document.body.classList.toggle('layers')))
 return {on,set,show,recorded(yes){keys.forEach((b,i)=>b.hidden=!yes&&!CLIP.includes(LAYERS[i][0]))}}
}
