// Test bench for the comparison pictures: draws one recorded frame, live in WebGL, with either figure.
import * as T from '../three.js'
import {measuredFigure,readFrames} from '../measured.js?v=20261229e'
import {createBall} from '../ball.js?v=20261229e'
import {createFloor} from '../floor.js?v=20261229e'
import {moundCorners} from '../mound.js?v=20261229e'
import {rotation,subject} from '../views.js?v=20261229e'
import {createLens} from '../lens.js?v=20261229e'
import {skeleton} from '../skeleton.js?v=20261229e'
import {GRIP as OLD} from '../measured.js?v=20261229e'
import {loadAthlete,athleteFigure,readAxes,GRIP} from './athlete.js'
import {looks,studio} from './look.js'
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setPixelRatio(devicePixelRatio)
const asset=await loadAthlete()
const index=await (await fetch('../obp/index.json')).json()
const cache={},measuredGrip=OLD.clone()
async function pitch(id){return cache[id]??=await (await fetch('../obp/'+id+'.json')).json()}
window.pitches=index.pitches
window.shot=async({id,frame,who='new',look='duo',view='right',focal=0,w=390,h=360,zoom=0,close=1,at=null,bones=false,bare=false,ghost=1,yaw=0})=>{
 const data=await pitch(id),item=index.pitches.find(p=>p.id===id),right=item.hand==='右'
 const frames=readFrames(data),f=frames[frame];for(const x of frames)x.mound=data.mound
 const scene=new T.Scene(),body=new T.Group();scene.add(body)
 OLD.copy(who==='new'?GRIP:measuredGrip)
 const ball=createBall(body);ball.load(frames,item.events[3],right,data.plate,item.speed)
 const released=ball.released(f)
 let fig,stage
 if(who==='old'){
  scene.add(new T.HemisphereLight(0xffffff,0x648392,2));const sun=new T.DirectionalLight(0xffffff,2);sun.position.set(3,4,5);scene.add(sun)
  fig=measuredFigure(body);fig.load(data.body,right)
  renderer.shadowMap.enabled=false;renderer.toneMapping=T.NoToneMapping
 }else{
  fig=athleteFigure(body,asset,looks[look](ghost));fig.load(data.body,right,frames,readAxes(data));stage=studio(scene,body,renderer,look)
 }
 fig.group.visible=true
 fig.update(f.points,f.facing,released)
 ball.group.visible=true;if(who==='new')ball.group.traverse(o=>{if(o.material?.side===T.BackSide)o.visible=false});ball.update(f)
 const floor=createFloor(body);floor(f.points,-1,data.mound)
 floor.group.visible=!bare
 const over=skeleton(body);over.update(f.points);over.dots.visible=over.links.visible=bones
 body.rotation.set(...rotation(view,'pitch'),0);body.rotation.y+=yaw
 stage?.(floor.group,f,data.mound)
 const lens=createLens(),shown=at?subject([{points:[]}],[]):subject(frames,moundCorners(data.mound))
 if(at){const mid=()=>{const b=new T.Box3().setFromPoints(f.points.filter(Boolean));return b.getCenter(new T.Vector3())};const c=at===-1?mid():typeof at==='number'?f.points[at]:new T.Vector3(...at);shown.centre=c.clone();shown.spheres=[[c.clone(),zoom||.4]]}
 lens.fit(shown,body.rotation,focal);if(!at&&zoom)lens.zoom(zoom);if(close!==1)lens.zoom(close);lens.layout(w,h)
 body.position.copy(shown.centre).applyEuler(body.rotation).negate()
 renderer.setSize(w,h)
 renderer.render(scene,lens.camera)
 return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
}
window.ready=true
