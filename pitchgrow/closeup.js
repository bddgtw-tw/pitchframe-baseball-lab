// A small window that follows the throwing hand, always seen from the pitcher's arm side whatever the main view is.
// Wrist and palm are measured; fingers, grip and spin are the example of release.js.
import * as T from './three.js'
const HALF=.19 // metres from the middle to the edge
export function createCloseup(stage,body,play){
 const camera=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,.01,.9),box=document.createElement('button'),title=document.createElement('b'),note=document.createElement('small')
 body.add(camera) // travels and turns with the pitcher
 box.id='closeup';box.hidden=true;box.setAttribute('aria-label','慢看放球的手');note.textContent='手指示意';box.append(title,note);box.onclick=play
 stage.append(box)
 let on=true,pitch,release,from,hand
 return {
  show(yes){on=yes},
  load(frames,sample){pitch=sample;from=frames[sample.events[1]].time;const f=frames[sample.events[3]];release=f.time;hand=f.points[sample.hand==='右'?16:15].clone().sub(f.points[23].clone().lerp(f.points[24],.5))},
  clear(){pitch=null;box.hidden=true},
  // The window as [left, top, right, bottom] in the picture, or nothing while it is off.
  place(time,still){
   box.hidden=!(on&&pitch&&time>=from-1e-6)
   if(box.hidden)return null
   box.classList.toggle('right',hand.clone().applyEuler(body.rotation).x<0) // never on top of the ball leaving the hand
   box.classList.toggle('small',Math.abs(new T.Vector3(1,0,0).applyEuler(body.rotation).x)<.5) // seen along the throw the pitcher stands in the middle
   const t=time-release
   title.textContent=Math.abs(t)<.001?still?`放球 ${Math.round(pitch.speed*1.609344)} km/h`:'放球':t<-.06?'投球手':t<-.03?'手腕後仰':t<0?'手腕前扣':t<.1?'手掌外翻':'收尾'
   return [box.offsetLeft,box.offsetTop,box.offsetLeft+box.offsetWidth,box.offsetTop+box.offsetHeight]
  },
  render(renderer,scene,points,rect,height,hidden){
   const s=pitch.hand==='右'?1:0,wrist=points[15+s],along=wrist.clone().sub(points[13+s]).normalize()
   const away=.2+Math.max(0,(points[13+s].z-wrist.z)*(s?1:-1)) // in front of the elbow too, but behind a leg that would hide the hand
   camera.far=away+.7
   const x=rect[0],y=rect[1]+title.offsetHeight,w=rect[2]-x,h=rect[3]-y
   camera.top=HALF*h/w;camera.bottom=-camera.top;camera.updateProjectionMatrix()
   camera.position.copy(wrist).addScaledVector(along,.045).add(new T.Vector3(0,0,s?away:-away))
   camera.rotation.set(0,s?0:Math.PI,0);camera.updateMatrixWorld(true)
   const seen=hidden.map(o=>o.visible),size=renderer.getSize(new T.Vector2())
   hidden.forEach(o=>o.visible=false)
   renderer.shadowMap.autoUpdate=false
   renderer.setScissorTest(true);renderer.setScissor(x,height-y-h,w,h);renderer.setViewport(x,height-y-h,w,h)
   renderer.setClearColor(0x26344d,1);renderer.clear();renderer.render(scene,camera)
   renderer.setClearColor(0,0);renderer.setScissorTest(false);renderer.setViewport(0,0,size.x,size.y)
   renderer.shadowMap.autoUpdate=true
   hidden.forEach((o,i)=>o.visible=seen[i])
  }
 }
}
