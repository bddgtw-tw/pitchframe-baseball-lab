// The camera: flat (orthographic) or a real lens, for any direction.
import * as T from './three.js'
// Full-frame equivalent, 36 x 24 mm held landscape. Perspective depends only on how far the camera stands, so the
// distance is the one at which this lens on a full-frame camera just holds the whole motion. The screen then crops
// to its own shape, which keeps the perspective the same on a tall phone and a wide desktop.
export const FOCAL=50
const SENSOR=[36,24],NEAR=.05
const pad=(w,h)=>({x:Math.max(10,w*.08),top:Math.max(10,h*.06),bottom:Math.max(26,h*.07)}) // the caption sits at the bottom
export function createLens(){
 const flat=new T.OrthographicCamera(-1,1,1,-1,.01,20),deep=new T.PerspectiveCamera()
 flat.position.z=5
 let camera=flat,zoom=1,box=[-1.02,1.02,-1.02,1.02] // left, right, bottom, top in metres where the subject stands
 function fit({spheres,centre},rotation,focal,keepZoom=false){
  camera=focal?deep:flat
  if(!keepZoom)zoom=1
  const seen=spheres.map(([p,r])=>[p.clone().sub(centre).applyEuler(rotation),r])
  if(!focal){
   const w=Math.max(...seen.map(([v,r])=>Math.abs(v.x)+r))
   const h=Math.max(.8,...seen.map(([v,r])=>Math.abs(v.y)+r)) // a person seen from above should not fill the picture
   box=[-w,w,-h,h]
   return
  }
  const [kx,ky]=SENSOR.map(side=>side/2/focal)
  const away=deep.position.z=Math.max(...seen.map(([v,r])=>v.z+r+Math.max((Math.abs(v.x)+r)/kx,(Math.abs(v.y)+r)/ky)))
  box=[Infinity,-Infinity,Infinity,-Infinity]
  for(const [v,r] of seen){
   const s=away/(away-v.z-r)
   box=[Math.min(box[0],(v.x-r)*s),Math.max(box[1],(v.x+r)*s),Math.min(box[2],(v.y-r)*s),Math.max(box[3],(v.y+r)*s)]
  }
 }
 function layout(w,h){
  const [l,r,b,t]=box,PAD=pad(w,h)
  const unit=Math.max((r-l)/(w-2*PAD.x),(t-b)/(h-PAD.top-PAD.bottom))/zoom // metres per pixel
  const left=(l+r-w*unit)/2,top=(b+t+(h+PAD.top-PAD.bottom)*unit)/2,right=left+w*unit,bottom=top-h*unit
  if(camera===flat){
   Object.assign(flat,{left,right,top,bottom})
   flat.updateProjectionMatrix()
  }else{
   const k=NEAR/deep.position.z
   deep.projectionMatrix.makePerspective(left*k,right*k,top*k,bottom*k,NEAR,60)
   deep.projectionMatrixInverse.copy(deep.projectionMatrix).invert()
  }
 }
 return {
  fit,layout,
  zoom(factor){zoom=T.MathUtils.clamp(zoom*factor,.5,4)},
  get camera(){return camera}
 }
}
