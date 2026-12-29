import {retarget,proportions,fitBody} from './rig.js?v=20261229c'
import * as T from './three.js'
import {HIDDEN,PoseTrack,person,tween} from './pose-filter.js?v=20261229b'
import {readFrameTimes,planFrames} from './frame-times.js?v=20261229b'
import {openFrames} from './frame-reader.js?v=20261229b'
import {createDetector} from './pose-source.js?v=20261229b'
let sample=null
const $=id=>document.getElementById(id)
window.asset=name=>new URL(name,location.href).href
const video=document.querySelector('video')
let canvas=document.querySelector('canvas')
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
camera.position.z=5
const body=new T.Group()
scene.add(body,new T.HemisphereLight(0xffffff,0x648392,2))
const sun=new T.DirectionalLight(0xffffff,2)
sun.position.set(3,4,5)
scene.add(sun)
import {mannequin,demo,standing} from './avatar.js?v=20261229c'
import {skeleton} from './skeleton.js?v=20261229c'
const figure=new T.Group()
body.add(figure)
const wooden=new T.Group()
figure.add(wooden)
const paint=mannequin(wooden)
import {measuredFigure,readFrames} from './measured.js?v=20261229c'
import {createBall} from './ball.js?v=20261229c'
import {lesson,stepAt} from './lesson.js?v=20261229c'
const measured=measuredFigure(figure),ball=createBall(body)
let teach
const overlay=skeleton(body)
const layers=[figure,overlay.dots,overlay.links]
const controls=[...document.querySelectorAll('#layers button')]
function applyLayers(){
 layers.forEach((layer,i)=>layer.visible=controls[i].getAttribute('aria-pressed')==='true')
 $('legend').hidden=!overlay.dots.visible
 draw()
}
controls.forEach((button,i)=>button.onclick=()=>{
 button.setAttribute('aria-pressed',String(!layers[i].visible))
 if(controls.every(b=>b.getAttribute('aria-pressed')==='false')){
  const defaults=i===0?[1,2]:[0]
  defaults.forEach(j=>controls[j].setAttribute('aria-pressed','true'))
 }
 applyLayers()
})
import {moundCorners} from './mound.js?v=20261229c'
import {createViews,subject,reach} from './views.js?v=20261229c'
import {createFloor} from './floor.js?v=20261229c'
const updateFloor=createFloor(body)
let renderer
applyLayers()
function draw(){
 updateFloor.group.visible=body.rotation.x>-.01 // the ground must not hide a view from below
 if(!renderer||!canvas.clientWidth)return
 body.position.copy(shown.centre).applyEuler(body.rotation).negate() // turn about the middle of the motion
 renderer.render(scene,camera)
}
// The view is fitted to the whole motion, not to the current frame, so nothing leaves the picture while it plays.
const PAD={x:10,top:10,bottom:26} // the caption sits at the bottom
let shown=subject([{points:retarget(demo())}]),need=[1.02,1.02]
function resize(){
 if(!renderer||!canvas.clientWidth)return
 const w=canvas.clientWidth,h=canvas.clientHeight
 const unit=Math.max(need[0]*2/(w-2*PAD.x),need[1]*2/(h-PAD.top-PAD.bottom)) // metres per pixel
 camera.right=w*unit/2
 camera.left=-camera.right
 camera.top=h*unit/2+(PAD.top-PAD.bottom)*unit/2
 camera.bottom=camera.top-h*unit
 camera.updateProjectionMatrix()
 renderer.setSize(w,h,false)
 draw()
}
const watcher=new ResizeObserver(resize)
function zoom(factor){
 camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.5,4)
 resize()
}
$('zoom').onclick=()=>zoom(1.2)
$('out').onclick=()=>zoom(1/1.2)
const angles=createViews($('views'),$('viewnote'),(x,y)=>{
 body.rotation.set(x,y,0)
 need=reach(shown,x,y)
 need[1]=Math.max(need[1],.8) // a person seen from above should not fill the picture
 camera.zoom=1
 resize()
})
// 單指旋轉，雙指縮放
const pointers=new Map()
function release(e){pointers.delete(e.pointerId)}
function move(e){
 const last=pointers.get(e.pointerId)
 if(!last)return
 const now={x:e.clientX,y:e.clientY}
 if(pointers.size===1){
  body.rotation.y+=(now.x-last.x)*.014
  body.rotation.x=T.MathUtils.clamp(body.rotation.x+(now.y-last.y)*.012,-1.55,1.55)
  angles.free()
  draw()
 }else if(pointers.size===2){
  const other=[...pointers].find(([id])=>id!==e.pointerId)[1]
  zoom(Math.hypot(now.x-other.x,now.y-other.y)/Math.max(1,Math.hypot(last.x-other.x,last.y-other.y)))
 }
 pointers.set(e.pointerId,now)
}
let lost=0
function bind(){
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})}
 canvas.onpointermove=move
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  $('hint').textContent='3D 畫面中斷，正在恢復…'
  // 瀏覽器通常會自行恢復；兩秒內沒有恢復就換一塊新畫布
  clearTimeout(lost)
  lost=setTimeout(rebuild,2000)
 })
 canvas.addEventListener('webglcontextrestored',()=>{
  clearTimeout(lost)
  setTimeout(()=>{resize();refresh()})
 })
 watcher.observe(canvas)
}
bind()
function rebuild(){
 watcher.disconnect()
 pointers.clear()
 renderer?.dispose()
 renderer=null
 const fresh=canvas.cloneNode()
 canvas.replaceWith(fresh)
 canvas=fresh
 bind()
 try{setup();refresh()}
 catch{$('hint').textContent='此裝置的 3D 暫時無法使用，請重新整理頁面。'}
}
function pose(points,frame){
 body.visible=!!points
 $('hint').textContent=points?'':'這一格無法辨識單人姿勢'
 if(!points)return draw()
 const recorded=!!frame?.facing
 wooden.visible=!recorded
 measured.group.visible=ball.group.visible=recorded
 if(recorded){
  measured.update(points,frame.facing,ball.released(frame))
  ball.update(frame)
 }else paint(points)
 overlay.update(points)
 const floorY=sample?-1:$('demo').hidden?-.94:Math.min(points[27].y,points[28].y)-.094
 updateFloor(points,floorY,recorded?frame.mound:null)
 draw()
}
function setup(){
 renderer??=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 resize()
}
let pitching=true
try{
 setup()
 body.rotation.set(.27,-.12,0)
 pose(retarget(demo()))
 $('demo').onclick=()=>{
  pitching=!pitching
  pose(retarget(pitching?demo():standing()))
  $('demo').textContent=pitching?'切換至站姿':'切換至投球姿勢'
 }
}catch{
 $('status').textContent='請開啟 WebGL 或使用雙片比較。'
}
let profile=proportions
let track=new PoseTrack(),frames=track.frames,index=0,playing=false,clock=0,job,detector
const timeline=$('time')
function showTime(){
 document.querySelector('output').textContent=frames[index].time.toFixed(2)+' / '+frames.at(-1).time.toFixed(2)+' 秒'
}
function select(i){
 index=Math.max(0,Math.min(frames.length-1,i))
 timeline.value=index
 showTime()
}
const CORE=[11,12,13,14,15,16,23,24,25,26,27,28]
const vectors=points=>Array.from({length:33},(_,i)=>new T.Vector3().fromArray(points,i*3))
const shaped=frame=>frame.points&&retarget(vectors(frame.points),null,profile)
// 濾波後的姿勢套到人偶比例，並標示推估或低可信度
function show(frame,moving=false){
 if(sample){ // 動捕示範是實測關節與方向，直接使用
  pose(frame.points,frame)
  showLesson()
  return
 }
 if(!frame.points)return pose(null)
 pose(shaped(frame))
 const unsure=CORE.some(j=>frame.state[j]===HIDDEN)
 $('hint').textContent=moving?(unsure?'補間 · 部分關節可信度低':'補間推估'):frame.estimated?'補格推估 · 請對照原片':unsure?'部分關節可信度低，請對照原片':''
}
function refresh(){frames[index]?show(frames[index]):pose(retarget(pitching?demo():standing()))}
// 連續拖曳時只保留最後一次跳轉，避免手機排隊解碼
let wanted=null
function seekSource(t){
 if(video.readyState<1||video.hidden)return
 wanted=t
 if(video.seeking)return
 video.currentTime=wanted
 wanted=null
}
video.addEventListener('seeked',()=>{if(wanted!==null&&!playing)seekSource(wanted)})
function display(i){
 if(!frames.length)return
 select(i)
 refresh()
 seekSource(frames[index].target)
}
function pause(){
 playing=false
 $('play').textContent='播放'
 cancelAnimationFrame(clock)
 video.pause()
}
function showLesson(){
 const now=stepAt(sample.events,index)
 if($('lesson').dataset.step===sample.id+now)return
 $('lesson').dataset.step=sample.id+now
 $('events').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',String(i===now)))
 teach(sample,now)
}
let interacted=false
function step(i){interacted=true;pause();display(i)}
timeline.oninput=()=>step(+timeline.value)
let holdTimer
function stopHold(){clearTimeout(holdTimer)}
window.addEventListener('blur',stopHold)
document.addEventListener('visibilitychange',stopHold)
document.addEventListener('pointerdown',stopHold,true)
for(const [button,delta] of [[$('prev'),-1],[$('next'),1]]){
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!frames.length)return
  button.setPointerCapture(e.pointerId)
  const clip=frames
  function advance(delay){
   if(clip!==frames||button.disabled)return
   step(index+delta)
   if(index+delta>=0&&index+delta<frames.length)
    holdTimer=setTimeout(()=>advance(100),delay)
  }
  advance(350)
 }
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=stopHold
 button.oncontextmenu=e=>e.preventDefault()
 // Pointer input already stepped on press. Keep keyboard and assistive clicks.
 button.onclick=e=>{if(e.detail===0)step(index+delta)}
}
$('source').onclick=()=>{
 video.hidden=!video.hidden
 $('source').textContent=video.hidden?'顯示原片':'隱藏原片'
 if(playing)return play()
 display(index)
}
$('speed').onchange=()=>{if(playing)play()}
// 播放：原片可見時以原片時間為準，骨架跟著原片走；原片隱藏或無法播放時改用計時器
function play(){
 pause()
 if(frames.length<2)return
 if(index===frames.length-1&&!building)display(0)
 playing=true
 $('play').textContent='暫停'
 const speed=Number($('speed').value)
 let time=frames[index].time,last=performance.now(),follow=false,moved=last,seen=-1
 if(!video.hidden&&video.readyState>=1){
  wanted=null
  if(Math.abs(video.currentTime-frames[index].target)>.02)video.currentTime=frames[index].target
  try{video.playbackRate=speed;follow=true;video.play().catch(()=>{follow=false})}catch{follow=false}
 }
 // 能取得「螢幕上這一格原片」的時間時，以它為準，骨架與原片才會落在同一格
 let anchor=null
 const watch=(at,info)=>{
  anchor={media:info.mediaTime,at:info.expectedDisplayTime||at}
  if(playing&&follow&&run===serial)video.requestVideoFrameCallback(watch)
 }
 const run=++serial
 if(follow)video.requestVideoFrameCallback?.(watch)
 let held=false
 function tick(now){
  if(!playing)return
  const end=frames.at(-1).time
  if(follow){
   const t=video.currentTime
   if(t!==seen){
    seen=t
    moved=now
    time=anchor?Math.min(t,anchor.media+Math.min(.05,Math.max(0,now-anchor.at)*.001)*speed):t
   }
   else if(video.ended)time=Math.max(time,end)
   else if(!held&&now-moved>1500/Math.min(1,speed*4)){follow=false;video.pause()}
  }else if(!held)time+=(now-last)*.001*speed
  last=now
  // 播放追上建模進度時稍候，不當成播完
  if(building&&time>=end-(held?.5:0)){
   if(!held&&follow)video.pause()
   held=true
   time=Math.min(time,end)
  }else if(held){
   held=false
   moved=now
   if(follow)video.play().catch(()=>{follow=false})
  }
  let i=index
  if(frames[i].time>time)i=0
  while(frames[i+1]?.time<=time)i++
  if(i!==index)select(i)
  if(i===frames.length-1&&!building){
   if(!sample){refresh();return pause()}
   select(0) // 動捕示範循環播放
   time=frames[0].time
  }
  if(sample){
   refresh()
   clock=requestAnimationFrame(tick)
   return
  }
  const between=tween(frames[i],frames[i+1],time,track.lengths.get(frames[i].part))
  show(between,between!==frames[i])
  if(!follow&&!video.hidden&&!video.seeking)seekSource(frames[i].target)
  clock=requestAnimationFrame(tick)
 }
 clock=requestAnimationFrame(tick)
}
$('play').onclick=()=>{interacted=true;playing?step(index):play()}
let building=false,serial=0
class Stopped extends Error{}
const visible=signal=>new Promise((resolve,reject)=>{
 const check=()=>{
  if(!signal.aborted&&document.hidden)return
  document.removeEventListener('visibilitychange',check)
  signal.removeEventListener('abort',check)
  signal.aborted?reject(new Stopped()):resolve()
 }
 document.addEventListener('visibilitychange',check)
 signal.addEventListener('abort',check)
 check()
})
function wait(v,event,signal,limit=15000){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(fail,limit)
  function finish(){
   clearTimeout(timer)
   v.removeEventListener(event,success)
   v.removeEventListener('error',fail)
   signal.removeEventListener('abort',stop)
  }
  function success(){finish();resolve()}
  function stop(){finish();reject(new Stopped())}
  function fail(){finish();reject(Error('讀取影片失敗，請改用 H.264 MP4。'))}
  if(signal.aborted)return stop()
  v.addEventListener(event,success)
  v.addEventListener('error',fail)
  signal.addEventListener('abort',stop)
 })
}
// 打開選片視窗時就開始載入模型，選好影片時多半已就緒
function warm(){
 detector??=createDetector({fallback:()=>initialize()})
 detector.ready.catch(()=>{detector=null})
 return detector
}
$('file').addEventListener('click',warm)
if(!navigator.connection?.saveData)(window.requestIdleCallback||setTimeout)(warm)
const shot=document.createElement('canvas'),brush=shot.getContext('2d',{alpha:false})
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 job?.abort()
 const mine=job=new AbortController()
 const {signal}=mine
 pause()
 track=new PoseTrack()
 frames=track.frames
 index=0
 sample=null
 picker.value=''
 $('events').hidden=$('lesson').hidden=$('slope').hidden=true
 profile=proportions
 $('fit').textContent=''
 interacted=false
 building=true
 timeline.max=0
 $('progress').value=0
 $('panel').hidden=true
 $('status').textContent='正在讀取影片與本機模型…'
 const reader=document.createElement('video')
 reader.muted=reader.playsInline=true
 reader.preload='auto'
 URL.revokeObjectURL(video.src)
 video.src=reader.src=URL.createObjectURL(file)
 video.hidden=false
 $('source').textContent='隱藏原片'
 const model=warm()
 let source
 try{
  const [info]=await Promise.all([readFrameTimes(file),wait(reader,'loadeddata',signal)])
  if(!Number.isFinite(reader.duration)||!reader.duration)throw Error('無法取得片長，請重新匯出影片。')
  if(!reader.videoWidth)throw Error('這台裝置無法解碼這段影片，請改用 H.264 MP4。')
  try{setup()}catch{throw Error('此裝置無法顯示 3D。')}
  const {list}=planFrames(info?.times,reader.duration)
  const scale=Math.min(1,960/Math.max(reader.videoWidth,reader.videoHeight))
  shot.width=Math.round(reader.videoWidth*scale)
  shot.height=Math.round(reader.videoHeight*scale)
  try{await model.reset()}catch{throw Error('模型載入失敗，請確認連線並重試。')}
  source=await openFrames({track:info?.track&&{...info.track,file},list,async seek(target){
   if(Math.abs(reader.currentTime-target)>1e-4){
    const ready=wait(reader,'seeked',signal,8000)
    reader.currentTime=target
    await ready
   }
   return reader
  }})
  let found=0,failed=0
  for(let i=0;i<list.length;i++){
   if(document.hidden)await visible(signal)
   if(signal.aborted)return
   const {time,target}=list[i]
   let people=[]
   try{
    await source.draw(i,brush,shot.width,shot.height)
    const {world,image}=await model.detect(shot,time*1000)
    people=world.map((w,n)=>person(w,image[n],shot.width/shot.height))
    failed=0
   }catch(error){
    if(signal.aborted)return
    // 進入背景造成的逾時重做；單格失敗略過，連續失敗才停止
    if(document.hidden){i--;continue}
    if(reader.error||++failed>=5)throw reader.error?Error('讀取影片失敗，請改用 H.264 MP4。'):error
   }
   if(signal.aborted)return
   const frame=track.add(time,people)
   frame.target=target
   const changed=track.refineTail()
   timeline.max=i
   if(!found){
    found=frames.findIndex(f=>f.points)+1
    if(found){
     $('panel').hidden=false
     $('transport').hidden=false
     $('source').hidden=false
     $('demo').hidden=true
     shown=subject([{points:shaped(frames[found-1])}])
     angles.use('clip')
     resize()
     display(found-1)
    }
   }else if(!playing&&index>=changed)refresh()
   $('progress').value=(i+1)/list.length
   $('status').textContent='建模中 '+(i+1)+' / '+list.length+(found?' · 預設比例預覽':'')
   if(found)showTime()
  }
  track.finish()
  const fit=fitBody(frames.map(f=>({raw:f.raw&&f.points?vectors(f.points):null,visibility:f.raw?.vis})))
  profile=fit.profile
  $('fit').textContent=found?fit.summary:''
  building=false
  if(found){shown=subject(frames.map(f=>({points:shaped(f)})));angles.use('clip')}
  if(found&&!playing)refresh()
  const s=track.summary()
  $('status').textContent=found?'已完成 · '+s.measured+' / '+s.total+' 格可辨識'+(s.estimated?'，另有 '+s.estimated+' 格推估':'')+(s.segments>1?'，中途換人或中斷 '+(s.segments-1)+' 次':'')+'。':'未辨識到單人姿勢。請換一段光線充足、全身入鏡的影片。'
  if(found&&!interacted&&!playing)$('play').click()
 }catch(error){
  if(!signal.aborted)$('status').textContent=error.message+' 可改用雙片比較。'
 }finally{
  if(job===mine)building=false
  source?.close()
  reader.removeAttribute('src')
  reader.load()
 }
}

const picker=$('pitch')
let samples=[],ranked=0
async function loadPitch(){
 job?.abort()
 job=new AbortController()
 const {signal}=job
 pause()
 building=false
 const selected=samples.find(item=>item.id===picker.value)
 if(!selected)return
 $('status').textContent='載入 Driveline 動捕資料…'
 try{
  const response=await fetch('./obp/'+selected.id+'.json?v=20261229c',{signal})
  const data=await response.json()
  if(signal.aborted)return
  setup()
  sample=selected
  frames=readFrames(data)
  for(const frame of frames)frame.mound=data.mound
  measured.load(data.body,sample.hand==='右')
  ball.load(frames,sample.events[3],sample.hand==='右',data.plate,sample.speed)
  $('panel').hidden=false
  $('transport').hidden=false
  $('source').hidden=video.hidden=true
  $('demo').hidden=true
  $('events').hidden=$('lesson').hidden=false
  $('progress').value=0
  $('fit').textContent=''
  $('status').textContent=sample.hand+'投 · '+sample.age+' 歲 · '+sample.speed+' mph · 量測排名 '+sample.rank+' / '+ranked+' · '+sample.id
  $('slope').hidden=false
  $('slope').textContent='投手丘坡度約 '+data.mound.slope.toFixed(1)+'°（實測）· 棒球位置為推估'
  timeline.max=frames.length-1
  shown=subject(frames,moundCorners(data.mound))
  angles.use('pitch')
  resize()
  display(0)
  $('play').click()
 }catch(error){
  if(!signal.aborted)$('status').textContent='示範載入失敗，請重新選球或匯入影片。'
 }
}
async function initSamples(){
 try{
  const list=await (await fetch('./obp/index.json?v=20261229c')).json()
  samples=list.pitches
  ranked=list.ranked
  teach=lesson($('lesson'),list.norms)
  new Set(samples.map(item=>item.group)).forEach(name=>{
   const group=document.createElement('optgroup')
   group.label=name
   for(const item of samples.filter(item=>item.group===name)){
    group.append(new Option(name+' · '+item.hand+'投 '+item.speed+' mph · 臂角 '+item.angle+'°',item.id))
   }
   picker.append(group)
  })
  picker.onchange=loadPitch
  if(!job){picker.value=samples[0].id;loadPitch()}
 }catch{
  if(!job)$('status').textContent='無法讀取示範清單，仍可匯入影片。'
 }
}
$('events').querySelectorAll('button').forEach((button,i)=>{
 button.onclick=()=>step(sample.events[i])
})
initSamples()
